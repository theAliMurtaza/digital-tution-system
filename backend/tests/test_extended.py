from datetime import timedelta
from uuid import uuid4
from sqlalchemy import select
from app.models import Assignment, Application, Commission, LedgerEntry, Adjustment, now
from app.services import rank_tutor, schedule_window
from .conftest import login_as
from .test_workflows import make_listing, key


def placement(db, parent, tutor, actor, status="active"):
    listing = make_listing(db, parent, "filled")
    application = Application(
        listing_id=listing.id, tutor_id=tutor.id, status="accepted"
    )
    db.add(application)
    db.flush()
    assignment = Assignment(
        listing_id=listing.id,
        application_id=application.id,
        tutor_id=tutor.id,
        parent_id=parent.id,
        status=status,
        fee_paisa=2500000,
        rate_bps=5000,
        start_date=now() - timedelta(days=1),
        occupied_slot=listing.id,
        tutor_accepted=True,
        parent_confirmed=True,
        contact_authorized=True,
    )
    db.add(assignment)
    db.flush()
    commission = Commission(
        assignment_id=assignment.id,
        amount_paisa=1250000,
        balance_paisa=1250000,
        due_at=now() + timedelta(days=7),
    )
    db.add(commission)
    db.flush()
    db.add(
        LedgerEntry(
            commission_id=commission.id,
            amount_paisa=1250000,
            kind="charge",
            actor_id=actor.id,
        )
    )
    db.commit()
    return assignment, commission


def test_adjustment_requires_independent_approval(client, db, factory):
    parent, _ = factory("parent")
    tutor, _ = factory()
    finance, ft = factory("finance")
    admin, at = factory("admin")
    assignment, commission = placement(db, parent, tutor, admin)
    login_as(client, ft)
    r = client.post(
        f"/api/v1/commissions/{commission.id}/adjustments",
        headers=key(),
        json={
            "kind": "waiver",
            "amount": "2500",
            "reason": "Documented early departure policy exception",
        },
    )
    assert r.status_code == 201, r.text
    adjustment = r.json()["id"]
    assert (
        client.post(
            f"/api/v1/adjustments/{adjustment}/approve", headers=key()
        ).status_code
        == 403
    )
    login_as(client, at)
    assert (
        client.post(
            f"/api/v1/adjustments/{adjustment}/approve", headers=key()
        ).status_code
        == 200
    )
    assert (
        client.post(
            f"/api/v1/adjustments/{adjustment}/approve", headers=key()
        ).status_code
        == 200
    )
    db.refresh(commission)
    assert commission.balance_paisa == 1000000
    entries = list(
        db.scalars(
            select(LedgerEntry).where(LedgerEntry.commission_id == commission.id)
        )
    )
    assert len(entries) == 2 and sum(e.amount_paisa for e in entries) == 1000000


def test_replacement_preserves_commission_and_revokes_contact(client, db, factory):
    parent, pt = factory("parent")
    tutor, tt = factory()
    admin, _ = factory("admin")
    assignment, commission = placement(db, parent, tutor, admin)
    login_as(client, pt)
    r = client.post(
        "/api/v1/tickets",
        json={
            "category": "Replacement",
            "subject": "Request another tutor",
            "description": "Please arrange a replacement and explain the policy.",
            "assignment_id": assignment.id,
        },
    )
    assert r.status_code == 201, r.text
    db.refresh(assignment)
    db.refresh(commission)
    assert (
        assignment.status == "replacement_requested"
        and assignment.contact_authorized is False
    )
    assert commission.amount_paisa == 1250000 and commission.balance_paisa == 1250000
    login_as(client, tt)
    assert "contact" not in client.get("/api/v1/assignments").json()["items"][0]


def test_verified_feedback_and_followup_ownership(client, db, factory):
    parent, pt = factory("parent")
    other, ot = factory("parent")
    tutor, tt = factory()
    admin, at = factory("admin")
    assignment, _ = placement(db, parent, tutor, admin)
    login_as(client, ot)
    assert (
        client.post(
            f"/api/v1/assignments/{assignment.id}/feedback",
            json={"rating": 5, "comments": "Private"},
        ).status_code
        == 403
    )
    login_as(client, pt)
    r = client.post(
        f"/api/v1/assignments/{assignment.id}/feedback",
        json={"rating": 5, "comments": "PRIVATE guardian comment"},
    )
    assert r.status_code == 201
    login_as(client, tt)
    assert client.get("/api/v1/feedback").json()["items"] == []
    login_as(client, at)
    assert (
        client.post(
            "/api/v1/feedback/" + r.json()["id"] + "/review",
            json={
                "action": "approved",
                "reason": "Verified placement and reviewed text",
            },
        ).status_code
        == 200
    )
    task = client.post(
        "/api/v1/followups",
        json={
            "assignment_id": assignment.id,
            "title": "First-week check-in",
            "due_at": (now() + timedelta(days=1)).isoformat(),
        },
    )
    assert task.status_code == 201
    assert (
        client.post(
            "/api/v1/followups/" + task.json()["id"] + "/status",
            json={"action": "failed_contact", "reason": "No answer; try tomorrow"},
        ).status_code
        == 200
    )
    login_as(client, tt)
    feedback = client.get("/api/v1/feedback").json()["items"][0]
    assert feedback["rating"] == 5 and feedback["comments"] == ""


def test_matching_excludes_partial_subject_and_schedule_conflicts(db, factory):
    parent, _ = factory("parent")
    tutor, _ = factory()
    admin, _ = factory("admin")
    listing = make_listing(db, parent)
    tutor.profile = {
        **tutor.profile,
        "curricula": ["O-Level"],
        "schedule": "4 PM - 8 PM",
        "mode": "Home tuition",
    }
    db.commit()
    assert rank_tutor(tutor, listing, db)["eligible"]
    tutor.profile = {**tutor.profile, "subjects": ["Chemistry"]}
    db.commit()
    assert not rank_tutor(tutor, listing, db)["eligible"]
    tutor.profile = {**tutor.profile, "subjects": ["Physics"]}
    db.commit()
    placement(db, parent, tutor, admin)
    assert not rank_tutor(tutor, listing, db)["eligible"]
    assert schedule_window("5:00 PM – 6:30 PM") == (1020, 1110)
    assert schedule_window("Evening") is None


def test_recommendations_filter_before_pagination_and_keep_addresses_private(
    client, db, factory
):
    parent, pt = factory("parent")
    tutor, tt = factory()
    tutor.profile = {
        **tutor.profile,
        "curricula": ["O-Level"],
        "schedule": "4 PM - 8 PM",
        "mode": "Home tuition",
    }
    eligible = make_listing(db, parent)
    higher_fee = make_listing(db, parent)
    higher_fee.fee_paisa = 3500000
    wrong_subject = make_listing(db, parent)
    wrong_subject.subjects = ["Biology"]
    already_applied = make_listing(db, parent)
    db.add(Application(listing_id=already_applied.id, tutor_id=tutor.id))
    db.commit()
    login_as(client, tt)
    response = client.get("/api/v1/recommendations?limit=1&sort=fee")
    assert response.status_code == 200, response.text
    assert response.json()["total"] == 2
    assert response.json()["items"][0]["id"] == higher_fee.id
    assert response.json()["items"][0]["match"]["eligible"] is True
    assert "private_address" not in response.json()["items"][0]
    page2 = client.get("/api/v1/recommendations?limit=1&page=2&sort=fee").json()
    assert page2["items"][0]["id"] == eligible.id
    assert client.get("/api/v1/recommendations?sort=newest").status_code == 200
    login_as(client, pt)
    assert client.get("/api/v1/recommendations").status_code == 403
