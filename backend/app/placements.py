from datetime import timedelta
from fastapi import APIRouter, Depends, Header, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session
from .db import get_db
from .models import (
    User,
    Listing,
    Application,
    Demo,
    Assignment,
    Commission,
    Policy,
    LedgerEntry,
    now,
)
from .schemas import DemoInput, OfferInput, Action
from .security import current_user, roles, region, OPS, utc, public_user, staff_scope
from .services import (
    get_record,
    assignment_access,
    listing_public,
    money,
    paisa,
    commission_amount,
    audit,
    notify,
    idempotent,
    remember,
    assignment_conflict,
)
from .config import settings

router = APIRouter(tags=["Demos & placements"])


def demo_public(db, row):
    app = db.get(Application, row.application_id)
    listing = db.get(Listing, app.listing_id)
    return {
        "id": row.id,
        "listing": listing_public(listing),
        "tutor": public_user(db.get(User, row.tutor_id)),
        "starts_at": row.starts_at,
        "duration": row.duration,
        "status": row.status,
        "notes": row.notes,
        "tutor_response": row.tutor_response,
        "parent_response": row.parent_response,
    }


@router.get("/demos")
def demos(user: User = Depends(current_user), db: Session = Depends(get_db)):
    query = (
        select(Demo)
        .join(Application, Application.id == Demo.application_id)
        .join(Listing, Listing.id == Application.listing_id)
    )
    if user.role == "tutor":
        query = query.where(Demo.tutor_id == user.id)
    elif user.role == "parent":
        query = query.where(Demo.parent_id == user.id)
    else:
        roles(user, OPS)
        query = staff_scope(query, Listing, user)
    return {
        "items": [
            demo_public(db, x)
            for x in db.scalars(query.order_by(Demo.starts_at).limit(200))
        ]
    }


@router.post("/demos", status_code=201)
def create_demo(
    data: DemoInput, user: User = Depends(current_user), db: Session = Depends(get_db)
):
    roles(user, OPS)
    app = get_record(db, Application, data.application_id, True)
    listing = get_record(db, Listing, app.listing_id)
    region(user, listing.city)
    if app.status not in {"shortlisted", "demo"}:
        raise HTTPException(409, "Shortlist the applicant before scheduling a demo")
    if data.starts_at.tzinfo is None or utc(data.starts_at) < now():
        raise HTTPException(422, "Choose a future time including timezone")
    # Lock tutor row so competing scheduler transactions serialize.
    tutor = get_record(db, User, app.tutor_id, True)
    if tutor.approval != "approved" or tutor.suspended:
        raise HTTPException(409, "Tutor is not eligible")
    for existing in db.scalars(
        select(Demo).where(Demo.tutor_id == app.tutor_id, Demo.status == "scheduled")
    ):
        if utc(data.starts_at) < utc(existing.starts_at) + timedelta(
            minutes=existing.duration
        ) and utc(data.starts_at) + timedelta(minutes=data.duration) > utc(
            existing.starts_at
        ):
            raise HTTPException(409, "This tutor has an overlapping demo")
    row = Demo(tutor_id=app.tutor_id, parent_id=listing.parent_id, **data.model_dump())
    db.add(row)
    db.flush()
    app.status = "demo"
    audit(db, user, "demo.scheduled", row, city=listing.city)
    for recipient in [row.tutor_id, row.parent_id]:
        notify(
            db,
            recipient,
            "Demo scheduled",
            f"Review your proposed demo for {listing.title}.",
            "/portal/demos",
        )
    db.commit()
    return demo_public(db, row)


@router.post("/demos/{key}/respond")
def respond_demo(
    key: str,
    data: Action,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    row = get_record(db, Demo, key, True)
    app = get_record(db, Application, row.application_id)
    listing = get_record(db, Listing, app.listing_id)
    if row.status != "scheduled":
        raise HTTPException(409, "This demo is already closed")
    if user.role in {"tutor", "parent"}:
        expected = row.tutor_id if user.role == "tutor" else row.parent_id
        if expected != user.id:
            raise HTTPException(403, "This demo belongs to another account")
        if data.action not in {"accepted", "declined", "reschedule_requested"}:
            raise HTTPException(422, "Invalid response")
        setattr(row, user.role + "_response", data.action)
    else:
        roles(user, OPS)
        region(user, listing.city)
        if data.action not in {"completed", "cancelled"}:
            raise HTTPException(422, "Invalid demo outcome")
        row.status = data.action
    if (
        data.action in {"declined", "reschedule_requested", "cancelled"}
        and not data.reason
    ):
        raise HTTPException(422, "Please provide a reason")
    row.notes = data.reason or row.notes
    audit(db, user, "demo." + data.action, row, data.reason, listing.city)
    db.commit()
    return demo_public(db, row)


def assignment_public(db, row, user):
    listing = get_record(db, Listing, row.listing_id)
    result = {
        "id": row.id,
        "listing": listing_public(listing),
        "tutor": public_user(db.get(User, row.tutor_id)),
        "status": row.status,
        "fee": money(row.fee_paisa),
        "rate": row.rate_bps / 100,
        "commission": money(commission_amount(row.fee_paisa, row.rate_bps)),
        "policy_version": row.policy_version,
        "start_date": row.start_date,
        "tutor_accepted": row.tutor_accepted,
        "parent_confirmed": row.parent_confirmed,
        "contact_authorized": row.contact_authorized,
    }
    if row.contact_authorized and row.status in {"confirmed", "active"}:
        if user.role == "tutor":
            parent = db.get(User, row.parent_id)
            result["contact"] = {
                "name": parent.name,
                "phone": parent.phone,
                "address": listing.private_address,
            }
        elif user.role == "parent":
            tutor = db.get(User, row.tutor_id)
            result["contact"] = {"name": tutor.name, "phone": tutor.phone}
    return result


@router.get("/assignments")
def assignments(user: User = Depends(current_user), db: Session = Depends(get_db)):
    query = select(Assignment).join(Listing, Listing.id == Assignment.listing_id)
    if user.role == "tutor":
        query = query.where(Assignment.tutor_id == user.id)
    elif user.role == "parent":
        query = query.where(Assignment.parent_id == user.id)
    else:
        roles(user, OPS)
        query = staff_scope(query, Listing, user)
    rows = list(db.scalars(query.order_by(Assignment.created_at.desc()).limit(200)))
    for row in rows:
        if row.contact_authorized and user.role in {"tutor", "parent"}:
            audit(
                db,
                user,
                "contact.viewed",
                row,
                "Authorized placement contact",
                db.get(Listing, row.listing_id).city,
            )
    db.commit()
    return {"items": [assignment_public(db, x, user) for x in rows]}


@router.post("/offers", status_code=201)
def offer(
    data: OfferInput,
    idempotency_key: str | None = Header(default=None),
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    roles(user, OPS)
    existing, fp = idempotent(db, user, idempotency_key, "offer", data.model_dump())
    if existing:
        return assignment_public(
            db, get_record(db, Assignment, existing.result_id), user
        )
    app = get_record(db, Application, data.application_id, True)
    listing = get_record(db, Listing, app.listing_id, True)
    region(user, listing.city)
    if app.status not in {"shortlisted", "demo"} or listing.status != "open":
        raise HTTPException(409, "The applicant or listing is not ready for an offer")
    if data.start_date.tzinfo is None:
        raise HTTPException(422, "Start date must include timezone")
    tutor = get_record(db, User, app.tutor_id, True)
    if tutor.approval != "approved" or tutor.suspended:
        raise HTTPException(409, "Tutor is not approved")
    if assignment_conflict(db, tutor.id, listing.days, listing.schedule, listing.id):
        raise HTTPException(409, "This schedule overlaps an existing tutor commitment")
    if db.scalar(select(Assignment).where(Assignment.occupied_slot == listing.id)):
        raise HTTPException(409, "This slot already has a placement or pending offer")
    policy = db.scalar(select(Policy).where(Policy.active == True))
    row = Assignment(
        listing_id=listing.id,
        application_id=app.id,
        tutor_id=app.tutor_id,
        parent_id=listing.parent_id,
        fee_paisa=paisa(data.fee),
        start_date=data.start_date,
        occupied_slot=listing.id,
        rate_bps=policy.rate_bps if policy else settings.commission_rate_bps,
        policy_version=policy.version if policy else "2026-12-v1",
    )
    db.add(row)
    db.flush()
    app.status = "offered"
    remember(db, user, idempotency_key, "offer", fp, row)
    audit(db, user, "offer.created", row, city=listing.city)
    for recipient in [row.tutor_id, row.parent_id]:
        notify(
            db,
            recipient,
            "Placement confirmation needed",
            f"Review {listing.title}, the agreed fee and commission terms.",
            "/portal/assignments",
        )
    db.commit()
    return assignment_public(db, row, user)


@router.post("/offers/{key}/accept")
def accept(key: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    return respond_assignment(key, Action(action="accept"), user, db)


@router.post("/assignments/{key}/respond")
def respond_assignment(
    key: str,
    data: Action,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    row = get_record(db, Assignment, key, True)
    listing = assignment_access(db, user, row)
    roles(user, {"tutor", "parent"})
    if row.status != "pending_confirmation":
        raise HTTPException(409, "Offer is no longer awaiting confirmation")
    if data.action == "accept":
        setattr(
            row, "tutor_accepted" if user.role == "tutor" else "parent_confirmed", True
        )
    elif data.action == "decline":
        if not data.reason:
            raise HTTPException(422, "Please provide a reason")
        row.status = "cancelled"
        row.occupied_slot = None
        get_record(db, Application, row.application_id).status = "rejected"
    else:
        raise HTTPException(422, "Invalid response")
    audit(db, user, "offer." + data.action, row, data.reason, listing.city)
    db.commit()
    return assignment_public(db, row, user)


@router.post("/assignments/{key}/confirm")
def confirm(
    key: str,
    idempotency_key: str | None = Header(default=None),
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    roles(user, OPS)
    existing, fp = idempotent(db, user, idempotency_key, "confirm:" + key, {})
    row = get_record(db, Assignment, key, True)
    listing = assignment_access(db, user, row)
    if existing or row.status == "confirmed":
        return assignment_public(db, row, user)
    if (
        row.status != "pending_confirmation"
        or not row.tutor_accepted
        or not row.parent_confirmed
    ):
        raise HTTPException(
            409, "Tutor acceptance and parent confirmation are both required"
        )
    row.status = "confirmed"
    listing.status = "filled"
    get_record(db, Application, row.application_id).status = "accepted"
    remember(db, user, idempotency_key, "confirm:" + key, fp, row)
    audit(db, user, "assignment.confirmed", row, city=listing.city)
    for recipient in [row.tutor_id, row.parent_id]:
        notify(
            db,
            recipient,
            "Placement confirmed",
            f"{listing.title} is confirmed. Commission becomes due only after the start is confirmed.",
            "/portal/assignments",
        )
    db.commit()
    return assignment_public(db, row, user)


@router.post("/assignments/{key}/status")
def change_assignment(
    key: str,
    data: Action,
    idempotency_key: str | None = Header(default=None),
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    roles(user, OPS)
    existing, fp = idempotent(
        db, user, idempotency_key, "assignment:" + key, data.model_dump()
    )
    row = get_record(db, Assignment, key, True)
    listing = assignment_access(db, user, row)
    if existing:
        return assignment_public(db, row, user)
    if data.action == "authorize_contact":
        if row.status not in {"confirmed", "active"} or len(data.reason) < 10:
            raise HTTPException(
                422, "A confirmed placement and documented consent/purpose are required"
            )
        row.contact_authorized = True
    elif data.action == "active":
        if row.status != "confirmed":
            raise HTTPException(409, "Only confirmed placements may start")
        if len(data.reason) < 3:
            raise HTTPException(422, "Record how the start was confirmed")
        if utc(row.start_date).date() > now().date():
            raise HTTPException(409, "The agreed start date has not arrived")
        row.status = "active"
        policy = db.scalar(select(Policy).where(Policy.version == row.policy_version))
        amount = commission_amount(row.fee_paisa, row.rate_bps)
        obligation = Commission(
            assignment_id=row.id,
            amount_paisa=amount,
            balance_paisa=amount,
            due_at=now()
            + timedelta(
                days=policy.due_days if policy else settings.commission_due_days
            ),
            status="due" if amount else "paid",
        )
        db.add(obligation)
        db.flush()
        db.add(
            LedgerEntry(
                commission_id=obligation.id,
                amount_paisa=amount,
                kind="charge",
                actor_id=user.id,
                reason="Confirmed tuition start",
            )
        )
        notify(
            db,
            row.tutor_id,
            "Commission created",
            f"One-time commission: PKR {money(amount)}.",
            "/portal/commissions",
        )
    elif data.action in {"completed", "cancelled"}:
        if (
            row.status
            not in {
                "confirmed",
                "active",
                "replacement_requested",
                "pending_confirmation",
            }
            or len(data.reason) < 3
        ):
            raise HTTPException(409, "Provide a reason for a valid closure")
        row.status = data.action
        row.occupied_slot = None
        row.contact_authorized = False
    elif data.action == "reopen_replacement":
        if row.status != "replacement_requested" or len(data.reason) < 10:
            raise HTTPException(
                409, "A replacement case and financial-policy reason are required"
            )
        row.status = "cancelled"
        row.occupied_slot = None
        row.contact_authorized = False
        listing.status = "open"
    else:
        raise HTTPException(422, "Invalid assignment action")
    remember(db, user, idempotency_key, "assignment:" + key, fp, row)
    audit(db, user, "assignment." + data.action, row, data.reason, listing.city)
    db.commit()
    return assignment_public(db, row, user)
