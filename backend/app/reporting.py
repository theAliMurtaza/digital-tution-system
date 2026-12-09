"""Region-scoped cohort reports. Balances are current, never historical estimates."""

from collections import Counter
from datetime import date, datetime, time, timedelta, timezone
from typing import Literal
from pydantic import BaseModel
from fastapi import HTTPException
from sqlalchemy import select
from .models import (
    Listing,
    Application,
    Assignment,
    Commission,
    Payment,
    LedgerEntry,
    AuditEvent,
    User,
    now,
)
from .security import OPS, FINANCE, roles, region, staff_scope, utc
from .services import money


class ReportFilters(BaseModel):
    city: str = ""
    area: str = ""
    subject: str = ""
    status: str = ""
    coordinator: str = ""
    date_from: date | None = None
    date_to: date | None = None
    date_basis: Literal["request_created", "commission_created"] = "request_created"


def build_report(filters, user, db):
    roles(user, OPS | FINANCE)
    if filters.city:
        region(user, filters.city)
    if filters.date_from and filters.date_to and filters.date_from > filters.date_to:
        raise HTTPException(422, "Start date must be on or before end date")
    pakistan = timezone(timedelta(hours=5))
    start = (
        datetime.combine(filters.date_from, time.min, pakistan)
        if filters.date_from
        else None
    )
    end = (
        datetime.combine(filters.date_to + timedelta(days=1), time.min, pakistan)
        if filters.date_to
        else None
    )

    def in_period(value):
        return (not start or utc(value) >= start) and (not end or utc(value) < end)

    query = staff_scope(select(Listing), Listing, user)
    if filters.city:
        query = query.where(Listing.city == filters.city)
    if filters.area:
        query = query.where(Listing.area.ilike("%" + filters.area + "%"))
    if filters.status:
        query = query.where(Listing.status == filters.status)
    rows = list(db.scalars(query))
    if filters.subject:
        rows = [
            row
            for row in rows
            if any(
                filters.subject.casefold() in subject.casefold()
                for subject in row.subjects
            )
        ]
    owners = {}
    for event in db.scalars(
        select(AuditEvent)
        .where(
            AuditEvent.entity_id.in_([row.id for row in rows]),
            AuditEvent.action == "listing.open",
        )
        .order_by(AuditEvent.created_at)
    ):
        actor = db.get(User, event.actor_id)
        owners[event.entity_id] = actor.name if actor else "Former staff"
    if filters.coordinator:
        rows = [
            row
            for row in rows
            if filters.coordinator.casefold()
            in owners.get(row.id, "Unassigned").casefold()
        ]
    if filters.date_basis == "request_created":
        rows = [row for row in rows if in_period(row.created_at)]
    ids = [row.id for row in rows]
    assignments = list(
        db.scalars(select(Assignment).where(Assignment.listing_id.in_(ids)))
    )
    commissions = list(
        db.scalars(
            select(Commission).where(
                Commission.assignment_id.in_([a.id for a in assignments])
            )
        )
    )
    if filters.date_basis == "commission_created":
        commissions = [c for c in commissions if in_period(c.created_at)]
        assignments = [
            a for a in assignments if a.id in {c.assignment_id for c in commissions}
        ]
        rows = [row for row in rows if row.id in {a.listing_id for a in assignments}]
        ids = [row.id for row in rows]
    commission_ids = [c.id for c in commissions]
    payments = list(
        db.scalars(
            select(Payment).where(
                Payment.commission_id.in_(commission_ids), Payment.status == "verified"
            )
        )
    )
    entries = list(
        db.scalars(
            select(LedgerEntry).where(LedgerEntry.commission_id.in_(commission_ids))
        )
    )
    applications = list(
        db.scalars(select(Application).where(Application.listing_id.in_(ids)))
    )

    def group(values):
        return [
            {"label": key, "count": count}
            for key, count in sorted(Counter(values).items())
        ]

    return {
        "generated_at": now().isoformat(),
        "filters": filters.model_dump(mode="json"),
        "date_note": "Dates select a request or commission cohort using Pakistan calendar days. Payments and adjustments are lifetime totals for that cohort; outstanding and overdue are current balances.",
        "listings": len(rows),
        "open_listings": sum(row.status == "open" for row in rows),
        "review_requests": sum(row.status == "review" for row in rows),
        "applications": len(applications),
        "active_assignments": sum(a.status == "active" for a in assignments),
        "billed": money(sum(c.amount_paisa for c in commissions)),
        "collected": money(sum(p.amount_paisa for p in payments)),
        "outstanding": money(sum(c.balance_paisa for c in commissions)),
        "overdue": money(
            sum(
                c.balance_paisa
                for c in commissions
                if c.balance_paisa > 0
                and utc(c.due_at) < now()
                and c.status != "disputed"
            )
        ),
        "adjustments": money(
            sum(e.amount_paisa for e in entries if e.kind not in {"charge", "payment"})
        ),
        "refunded": money(sum(e.amount_paisa for e in entries if e.kind == "refund")),
        "waived": money(-sum(e.amount_paisa for e in entries if e.kind == "waiver")),
        "by_city": [
            {"city": g["label"], "requests": g["count"]}
            for g in group(row.city for row in rows)
        ],
        "groups": {
            "Request status": group(row.status for row in rows),
            "Application status": group(a.status for a in applications),
            "Area": group(row.area for row in rows),
            "Subject": group(subject for row in rows for subject in set(row.subjects)),
            "Request date": group(
                utc(row.created_at).astimezone(pakistan).date().isoformat()
                for row in rows
            ),
            "Publishing coordinator": group(
                owners.get(row.id, "Unassigned") for row in rows
            ),
        },
    }
