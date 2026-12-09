import csv
import io
import secrets
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response
from sqlalchemy import select, func
from sqlalchemy.orm import Session
from .db import get_db
from .models import (
    User,
    Listing,
    Application,
    Assignment,
    Commission,
    Payment,
    Ticket,
    Notification,
    AuditEvent,
    Document,
    Catalog,
    Policy,
    OutboxEvent,
    Adjustment,
    Consent,
)
from .schemas import TicketInput, Action, ExtractInput, StaffInput, PolicyInput
from .security import (
    current_user,
    roles,
    region,
    OPS,
    STAFF,
    VERIFY,
    FINANCE,
    staff_scope,
    public_user,
    hasher,
)
from .services import (
    get_record,
    audit,
    notify,
    assignment_access,
    extract_message,
    money,
)
from .auth import issue_challenge
from .reporting import ReportFilters, build_report

router = APIRouter(tags=["Agency & support"])


@router.get("/notifications")
def notifications(user: User = Depends(current_user), db: Session = Depends(get_db)):
    return {
        "items": [
            dict(
                id=x.id,
                title=x.title,
                body=x.body,
                href=x.href,
                read=x.read,
                created_at=x.created_at,
            )
            for x in db.scalars(
                select(Notification)
                .where(Notification.user_id == user.id)
                .order_by(Notification.created_at.desc())
                .limit(100)
            )
        ]
    }


@router.post("/notifications/{key}/read")
def read_notification(
    key: str, user: User = Depends(current_user), db: Session = Depends(get_db)
):
    row = get_record(db, Notification, key)
    if row.user_id != user.id:
        raise HTTPException(403, "This notification belongs to another account")
    row.read = True
    db.commit()
    return {"read": True}


@router.get("/tickets")
def tickets(user: User = Depends(current_user), db: Session = Depends(get_db)):
    query = select(Ticket)
    if user.role in STAFF:
        roles(user, OPS)
        query = staff_scope(query, Ticket, user)
        if user.role == "coordinator":
            query = query.where(Ticket.category != "Safety")
    else:
        query = query.where(Ticket.user_id == user.id)
    return {
        "items": [
            dict(
                id=x.id,
                subject=x.subject,
                description=x.description,
                category=x.category,
                priority=x.priority,
                status=x.status,
                resolution=x.resolution,
                assignment_id=x.assignment_id,
                created_at=x.created_at,
                assigned_to=x.assigned_to,
            )
            for x in db.scalars(query.order_by(Ticket.created_at.desc()).limit(200))
        ]
    }


@router.post("/tickets", status_code=201)
def create_ticket(
    data: TicketInput, user: User = Depends(current_user), db: Session = Depends(get_db)
):
    city = user.city
    if data.assignment_id:
        assignment = get_record(db, Assignment, data.assignment_id, True)
        listing = assignment_access(db, user, assignment, True)
        city = listing.city
        if data.category == "Replacement":
            if assignment.status not in {"active", "confirmed"}:
                raise HTTPException(
                    409, "Replacement requires an active or confirmed assignment"
                )
            assignment.status = "replacement_requested"
            assignment.contact_authorized = False
        if data.category == "Payment dispute":
            commission = db.scalar(
                select(Commission).where(Commission.assignment_id == assignment.id)
            )
            if commission:
                commission.status = "disputed"
        if data.category == "Safety":
            assignment.contact_authorized = False
    row = Ticket(
        user_id=user.id,
        city=city,
        priority="urgent" if data.category == "Safety" else "normal",
        **data.model_dump(),
    )
    db.add(row)
    db.flush()
    audit(db, user, "ticket.created", row)
    recipients = db.scalars(
        select(User).where(
            User.role.in_(
                ["admin", "manager"] if data.category == "Safety" else list(OPS)
            ),
            User.suspended == False,
        )
    )
    for staff in recipients:
        if staff.role == "admin" or city in staff.regions:
            notify(
                db,
                staff.id,
                "Urgent safety case"
                if data.category == "Safety"
                else "New support case",
                row.subject,
                "/portal/support",
            )
    db.commit()
    return {"id": row.id, "status": row.status}


@router.post("/tickets/{key}/status")
def update_ticket(
    key: str,
    data: Action,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    roles(user, OPS)
    row = get_record(db, Ticket, key, True)
    region(user, row.city)
    if row.category == "Safety":
        roles(user, {"manager", "admin"})
    if data.action not in {"open", "in_progress", "resolved"}:
        raise HTTPException(422, "Invalid case status")
    if data.action == "resolved" and len(data.reason) < 5:
        raise HTTPException(422, "A resolution is required")
    row.status = data.action
    row.resolution = data.reason
    row.assigned_to = user.id
    audit(db, user, "ticket." + data.action, row, data.reason)
    notify(
        db,
        row.user_id,
        "Support case updated",
        row.subject + ": " + data.action,
        "/portal/support",
    )
    db.commit()
    return {"id": row.id, "status": row.status}


@router.get("/admin/users")
def users(
    role: str = "",
    q: str = "",
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    roles(user, OPS | VERIFY)
    query = select(User)
    if user.role != "admin":
        query = query.where(
            User.city.in_(user.regions), User.role.in_(["parent", "tutor"])
        )
    if user.role == "verification":
        query = query.where(User.role == "tutor")
    if role:
        query = query.where(User.role == role)
    if q:
        query = query.where(User.name.ilike("%" + q + "%"))
    rows = list(db.scalars(query.order_by(User.created_at.desc()).limit(200)))
    audit(db, user, "directory.viewed", user, "Scoped directory query")
    db.commit()
    return {
        "items": [
            dict(
                public_user(x, user.role in OPS and x.role == "parent"),
                approval=x.approval,
                suspended=x.suspended,
                regions=x.regions,
            )
            for x in rows
        ]
    }


@router.post("/admin/users/{key}/status")
def user_status(
    key: str,
    data: Action,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    row = get_record(db, User, key, True)
    region(user, row.city)
    if row.role in STAFF:
        roles(user, {"admin"})
    if data.action in {"approved", "rejected"}:
        roles(user, VERIFY)
        if row.role != "tutor":
            raise HTTPException(422, "Only tutors have credential approval")
        if data.action == "approved":
            kinds = set(
                db.scalars(
                    select(Document.kind).where(
                        Document.owner_id == key,
                        Document.status == "approved",
                        Document.scan_status.in_(["clean", "development_unscanned"]),
                    )
                )
            )
            if not {"identity", "qualification"}.issubset(kinds):
                raise HTTPException(
                    409, "Approved identity and qualification evidence are required"
                )
        row.approval = data.action
    elif data.action in {"suspended", "reactivated"}:
        roles(user, {"admin", "manager"})
        if key == user.id:
            raise HTTPException(409, "You cannot suspend your own account")
        row.suspended = data.action == "suspended"
    else:
        raise HTTPException(422, "Unsupported account action")
    if len(data.reason) < 3:
        raise HTTPException(422, "A reason is required")
    audit(db, user, "user." + data.action, row, data.reason)
    notify(
        db,
        row.id,
        "Account status updated",
        data.action + ": " + data.reason,
        "/portal/profile",
    )
    db.commit()
    return public_user(row)


@router.post("/admin/staff", status_code=201)
def invite_staff(
    data: StaffInput, user: User = Depends(current_user), db: Session = Depends(get_db)
):
    roles(user, {"admin"})
    if db.scalar(select(User).where(User.email == str(data.email).lower())):
        raise HTTPException(409, "This email already has an account")
    row = User(
        name=data.name,
        email=str(data.email).lower(),
        role=data.role,
        regions=data.regions,
        city=data.regions[0],
        password_hash=hasher.hash(secrets.token_urlsafe(32)),
        approval="approved",
    )
    db.add(row)
    db.flush()
    result = issue_challenge(db, row, "invitation")
    audit(db, user, "staff.invited", row)
    db.commit()
    return dict(result, id=row.id)


@router.get("/admin/audit")
def audit_log(user: User = Depends(current_user), db: Session = Depends(get_db)):
    roles(user, {"admin", "manager"})
    query = staff_scope(select(AuditEvent), AuditEvent, user)
    return {
        "items": [
            dict(
                id=x.id,
                actor_id=x.actor_id,
                action=x.action,
                entity_id=x.entity_id,
                city=x.city,
                reason=x.reason,
                created_at=x.created_at,
            )
            for x in db.scalars(query.order_by(AuditEvent.created_at.desc()).limit(200))
        ]
    }


@router.post("/admin/extract")
def extract(
    data: ExtractInput,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    roles(user, OPS)
    result = extract_message(data.message)
    fields = result["fields"]
    if fields["area"]:
        query = staff_scope(select(Listing), Listing, user).where(
            Listing.area == fields["area"], Listing.status.in_(["review", "open"])
        )
        result["possible_duplicates"] = [
            {"id": x.id, "title": x.title, "area": x.area}
            for x in db.scalars(query.limit(5))
        ]
    else:
        result["possible_duplicates"] = []
    # Raw pasted messages are intentionally not copied into logs.
    audit(
        db,
        user,
        "intake.extracted",
        user,
        "Deterministic extraction; human review required",
    )
    db.commit()
    return result


@router.get("/catalog")
def catalog(db: Session = Depends(get_db)):
    result = {}
    for row in db.scalars(select(Catalog).where(Catalog.active == True)):
        result.setdefault(row.kind, []).append(row.value)
    return result


@router.post("/admin/catalog")
def create_catalog(
    data: dict, user: User = Depends(current_user), db: Session = Depends(get_db)
):
    roles(user, {"admin"})
    if (
        data.get("kind")
        not in {"cities", "areas", "subjects", "curricula", "grades", "modes"}
        or not isinstance(data.get("value"), str)
        or not 1 < len(data["value"]) <= 100
    ):
        raise HTTPException(422, "Valid catalog type and value required")
    row = Catalog(kind=data["kind"], value=data["value"].strip())
    db.add(row)
    db.flush()
    audit(db, user, "catalog.created", row)
    db.commit()
    return {"id": row.id}


@router.get("/admin/policy")
def policy(user: User = Depends(current_user), db: Session = Depends(get_db)):
    roles(user, FINANCE)
    row = db.scalar(select(Policy).where(Policy.active == True))
    return (
        dict(
            version=row.version,
            rate_bps=row.rate_bps,
            due_days=row.due_days,
            payment_instructions=row.payment_instructions,
        )
        if row
        else {}
    )


@router.post("/admin/policy")
def set_policy(
    data: PolicyInput, user: User = Depends(current_user), db: Session = Depends(get_db)
):
    roles(user, {"admin"})
    db.query(Policy).filter(Policy.active == True).update({"active": False})
    row = Policy(**data.model_dump())
    db.add(row)
    db.flush()
    audit(db, user, "policy.created", row, "Applies only to future agreements")
    db.commit()
    return {"id": row.id}


@router.get("/admin/reports")
def reports(
    filters: ReportFilters = Depends(),
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    return build_report(filters, user, db)


@router.get("/admin/reports/export")
def export(
    filters: ReportFilters = Depends(),
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    result = build_report(filters, user, db)
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(["metric", "value"])

    def safe(value):
        value = str(value if value is not None else "")
        return (
            "'" + value
            if value.lstrip().startswith(("=", "+", "-", "@"))
            or value.startswith(("\t", "\r", "\n"))
            else value
        )

    for key, value in result.items():
        if not isinstance(value, (list, dict)):
            writer.writerow([safe(key), safe(value)])
    for key, value in result["filters"].items():
        writer.writerow(["filter." + key, safe(value)])
    for group, rows in result["groups"].items():
        for row in rows:
            writer.writerow([safe(group + ": " + row["label"]), row["count"]])
    audit(db, user, "reports.exported", user, "Filters: " + filters.model_dump_json())
    db.commit()
    return Response(
        buffer.getvalue(),
        media_type="text/csv",
        headers={
            "Content-Disposition": 'attachment; filename="tutorconnect-report.csv"'
        },
    )


@router.get("/admin/deliveries")
def deliveries(user: User = Depends(current_user), db: Session = Depends(get_db)):
    roles(user, {"admin"})
    return {
        "items": [
            dict(
                id=x.id,
                kind=x.kind,
                status=x.status,
                attempts=x.attempts,
                last_error=x.last_error,
                created_at=x.created_at,
            )
            for x in db.scalars(
                select(OutboxEvent).order_by(OutboxEvent.created_at.desc()).limit(100)
            )
        ]
    }
