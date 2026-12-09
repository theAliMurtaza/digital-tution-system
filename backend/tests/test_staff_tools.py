import csv
import io
from datetime import timedelta
from sqlalchemy import select
from app.models import Application, AuditEvent, LedgerEntry, now
from .conftest import login_as
from .test_workflows import make_listing
from .test_extended import placement


def test_bulk_review_is_atomic_scoped_and_individually_audited(client, db, factory):
    parent, _ = factory("parent")
    tutor, tt = factory()
    coordinator, ct = factory("coordinator")
    local = make_listing(db, parent)
    remote = make_listing(db, parent, city="Islamabad")
    first = Application(listing_id=local.id, tutor_id=tutor.id)
    second = Application(listing_id=remote.id, tutor_id=tutor.id)
    db.add_all([first, second])
    db.commit()
    payload = {
        "ids": [first.id, second.id],
        "action": "shortlisted",
        "reason": "Reviewed teaching credentials",
        "confirmed": True,
    }
    login_as(client, ct)
    assert client.post("/api/v1/applications/bulk", json=payload).status_code == 403
    db.refresh(first)
    assert first.status == "submitted"
    payload["ids"] = [first.id]
    unconfirmed = {**payload, "confirmed": False}
    assert client.post("/api/v1/applications/bulk", json=unconfirmed).status_code == 422
    result = client.post("/api/v1/applications/bulk", json=payload)
    assert result.status_code == 200, result.text
    assert result.json()["updated"] == 1
    assert client.post("/api/v1/applications/bulk", json=payload).status_code == 409
    events = list(
        db.scalars(
            select(AuditEvent).where(
                AuditEvent.entity_id == first.id,
                AuditEvent.action == "application.shortlisted",
            )
        )
    )
    assert len(events) == 1 and events[0].actor_id == coordinator.id
    login_as(client, tt)
    assert client.post("/api/v1/applications/bulk", json=payload).status_code == 403


def test_reports_filter_cohorts_and_export_filter_metadata(client, db, factory):
    parent, _ = factory("parent")
    tutor, _ = factory()
    coordinator, ct = factory("coordinator")
    assignment, commission = placement(db, parent, tutor, coordinator)
    commission.balance_paisa -= 250000
    commission.due_at = now() - timedelta(days=1)
    db.add(
        LedgerEntry(
            commission_id=commission.id,
            amount_paisa=-250000,
            kind="waiver",
            actor_id=coordinator.id,
        )
    )
    db.add(
        AuditEvent(
            actor_id=coordinator.id,
            action="listing.open",
            entity_id=assignment.listing_id,
            city="Lahore",
        )
    )
    db.commit()
    login_as(client, ct)
    response = client.get(
        "/api/v1/admin/reports",
        params={
            "city": "Lahore",
            "area": "DHA",
            "subject": "Physics",
            "coordinator": coordinator.name,
            "status": "filled",
        },
    )
    assert response.status_code == 200, response.text
    report = response.json()
    assert report["listings"] == 1
    assert report["billed"] == "12500.00"
    assert report["outstanding"] == report["overdue"] == "10000.00"
    assert report["adjustments"] == "-2500.00"
    assert report["waived"] == "2500.00"
    assert report["groups"]["Publishing coordinator"][0]["label"] == coordinator.name
    assert client.get("/api/v1/admin/reports?city=Islamabad").status_code == 403
    assert (
        client.get("/api/v1/admin/reports?date_from=2035-01-01").json()["listings"] == 0
    )
    assert (
        client.get(
            "/api/v1/admin/reports?date_basis=commission_created&date_from=2035-01-01"
        ).json()["billed"]
        == "0.00"
    )
    assert (
        client.get(
            "/api/v1/admin/reports?date_from=2035-01-01&date_to=2034-01-01"
        ).status_code
        == 422
    )
    exported = client.get(
        "/api/v1/admin/reports/export", params={"subject": "=HYPERLINK(123)"}
    )
    assert exported.status_code == 200, exported.text
    records = dict(csv.reader(io.StringIO(exported.text)))
    assert records["filter.subject"] == "'=HYPERLINK(123)"
    assert records["generated_at"]
