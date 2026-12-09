from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy import select, func, or_
from sqlalchemy.orm import Session
from .db import get_db
from .models import User, Listing, Application, SavedListing, Student, Assignment
from .schemas import RequestInput, Note, Action, StudentInput, BulkApplicationAction
from .security import (
    current_user,
    roles,
    region,
    OPS,
    VERIFY,
    staff_scope,
    public_user,
    rate_limit,
)
from .services import (
    get_record,
    listing_public,
    listing_access,
    paisa,
    audit,
    notify,
    rank_tutor,
)

router = APIRouter(tags=["Marketplace & requests"])


@router.get("/recommendations")
def recommendations(
    q: str = "",
    city: str = "",
    curriculum: str = "",
    sort: str = "match",
    page: int = Query(1, ge=1),
    limit: int = Query(12, ge=1, le=100),
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    roles(user, {"tutor"})
    applied = select(Application.listing_id).where(Application.tutor_id == user.id)
    query = select(Listing).where(Listing.status == "open", Listing.id.not_in(applied))
    if city:
        query = query.where(Listing.city == city)
    if curriculum:
        query = query.where(Listing.curriculum == curriculum)
    if q:
        query = query.where(
            or_(Listing.title.ilike("%" + q + "%"), Listing.area.ilike("%" + q + "%"))
        )
    items = []
    for row in db.scalars(query):
        match = rank_tutor(user, row, db)
        if match["eligible"]:
            items.append(dict(listing_public(row), match=match))
    if sort == "fee":
        items.sort(key=lambda item: float(item["fee"]), reverse=True)
    elif sort == "newest":
        items.sort(key=lambda item: item["created_at"], reverse=True)
    else:
        items.sort(key=lambda item: item["match"]["score"], reverse=True)
    return {
        "items": items[(page - 1) * limit : page * limit],
        "total": len(items),
        "page": page,
        "limit": limit,
    }


@router.get("/listings")
def listings(
    q: str = "",
    city: str = "",
    subject: str = "",
    curriculum: str = "",
    sort: str = "newest",
    page: int = Query(1, ge=1),
    limit: int = Query(12, ge=1, le=100),
    db: Session = Depends(get_db),
):
    query = select(Listing).where(Listing.status == "open")
    if q:
        query = query.where(
            or_(Listing.title.ilike("%" + q + "%"), Listing.area.ilike("%" + q + "%"))
        )
    if city:
        query = query.where(Listing.city == city)
    if subject:
        query = query.where(Listing.title.ilike("%" + subject + "%"))
    if curriculum:
        query = query.where(Listing.curriculum == curriculum)
    total = db.scalar(select(func.count()).select_from(query.subquery()))
    query = query.order_by(
        Listing.fee_paisa.desc() if sort == "fee" else Listing.created_at.desc()
    )
    return {
        "items": [
            listing_public(x)
            for x in db.scalars(query.offset((page - 1) * limit).limit(limit))
        ],
        "total": total,
        "page": page,
        "limit": limit,
    }


@router.get("/listings/{key}")
def listing(key: str, db: Session = Depends(get_db)):
    row = get_record(db, Listing, key)
    if row.status != "open":
        raise HTTPException(404, "This opportunity is no longer available")
    return listing_public(row)


@router.get("/tutors")
def tutors(
    q: str = "",
    city: str = "",
    page: int = Query(1, ge=1),
    db: Session = Depends(get_db),
):
    query = select(User).where(
        User.role == "tutor",
        User.approval == "approved",
        User.verified == True,
        User.suspended == False,
    )
    if city:
        query = query.where(User.city == city)
    if q:
        query = query.where(User.name.ilike("%" + q + "%"))
    return {
        "items": [
            public_user(x) for x in db.scalars(query.offset((page - 1) * 12).limit(12))
        ]
    }


@router.get("/students")
def students(user: User = Depends(current_user), db: Session = Depends(get_db)):
    roles(user, {"parent"})
    return {
        "items": [
            {
                "id": x.id,
                "name": x.name,
                "grade": x.grade,
                "curriculum": x.curriculum,
                "needs": x.needs,
            }
            for x in db.scalars(select(Student).where(Student.parent_id == user.id))
        ]
    }


@router.post("/students", status_code=201)
def create_student(
    data: StudentInput,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    roles(user, {"parent"})
    row = Student(parent_id=user.id, **data.model_dump())
    db.add(row)
    db.flush()
    audit(db, user, "student.created", row)
    db.commit()
    return {"id": row.id}


@router.patch("/students/{key}")
def edit_student(
    key: str,
    data: StudentInput,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    row = get_record(db, Student, key)
    if row.parent_id != user.id:
        raise HTTPException(403, "This student belongs to another guardian")
    for k, v in data.model_dump().items():
        setattr(row, k, v)
    audit(db, user, "student.updated", row)
    db.commit()
    return {"id": row.id}


@router.post("/requests", status_code=201)
def create_request(
    data: RequestInput,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    roles(user, OPS | {"parent"})
    parent_id = user.id if user.role == "parent" else data.parent_id
    if not parent_id or get_record(db, User, parent_id).role != "parent":
        raise HTTPException(422, "Select a registered guardian")
    region(user, data.city)
    values = data.model_dump(exclude={"fee", "parent_id", "consent"})
    row = Listing(
        parent_id=parent_id, fee_paisa=paisa(data.fee), status="review", **values
    )
    db.add(row)
    db.flush()
    audit(db, user, "request.created", row, "Guardian consent recorded; " + data.source)
    notify(
        db,
        parent_id,
        "Request received",
        f"{row.title} is awaiting agency review.",
        "/portal/requests",
    )
    db.commit()
    return listing_public(row)


@router.get("/requests")
def requests(user: User = Depends(current_user), db: Session = Depends(get_db)):
    roles(user, OPS | {"parent"})
    query = select(Listing)
    query = (
        query.where(Listing.parent_id == user.id)
        if user.role == "parent"
        else staff_scope(query, Listing, user)
    )
    return {
        "items": [
            dict(
                listing_public(x),
                private_address=x.private_address,
                parent_id=x.parent_id,
                notes=x.notes,
                source=x.source,
            )
            for x in db.scalars(query.order_by(Listing.created_at.desc()).limit(200))
        ]
    }


@router.patch("/requests/{key}")
def edit_request(
    key: str,
    data: RequestInput,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    row = get_record(db, Listing, key, True)
    listing_access(user, row)
    if row.status == "filled" or db.scalar(
        select(Assignment).where(
            Assignment.listing_id == row.id, Assignment.occupied_slot != None
        )
    ):
        raise HTTPException(
            409, "Request is placed; submit a schedule or replacement case"
        )
    region(user, data.city)
    for k, v in data.model_dump(exclude={"parent_id", "fee", "consent"}).items():
        setattr(row, k, v)
    row.fee_paisa = paisa(data.fee)
    row.status = "review"
    for app in db.scalars(select(Application).where(Application.listing_id == key)):
        notify(
            db,
            app.tutor_id,
            "Tuition details changed",
            "The request is under review. Please review updated terms before accepting.",
            "/portal/applications",
        )
    audit(db, user, "request.updated", row)
    db.commit()
    return listing_public(row)


@router.post("/admin/requests/{key}/publish")
def publish(
    key: str, user: User = Depends(current_user), db: Session = Depends(get_db)
):
    return change_listing(key, Action(action="open"), user, db)


@router.post("/requests/{key}/status")
def change_listing(
    key: str,
    data: Action,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    row = get_record(db, Listing, key, True)
    roles(user, OPS)
    region(user, row.city)
    transitions = {
        "review": {"open", "draft", "cancelled"},
        "draft": {"review", "open", "cancelled"},
        "open": {"paused", "expired", "cancelled"},
        "paused": {"open", "cancelled"},
        "expired": {"open", "cancelled"},
    }
    if data.action not in transitions.get(row.status, set()):
        raise HTTPException(409, "Invalid listing state transition")
    if data.action in {"cancelled", "draft"} and len(data.reason.strip()) < 3:
        raise HTTPException(422, "A reason is required")
    row.status = data.action
    audit(db, user, "listing." + data.action, row, data.reason)
    notify(
        db,
        row.parent_id,
        "Request updated",
        f"{row.title}: {row.status}",
        "/portal/requests",
    )
    for application in db.scalars(
        select(Application).where(Application.listing_id == row.id)
    ):
        notify(
            db,
            application.tutor_id,
            "Listing updated",
            f"{row.title}: {row.status}",
            "/portal/applications",
        )
    db.commit()
    return listing_public(row)


@router.post("/listings/{key}/applications", status_code=201)
def apply(
    key: str,
    data: Note,
    request: Request,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    rate_limit(request, "applications", 30, 3600)
    roles(user, {"tutor"})
    if user.approval != "approved" or not user.verified:
        raise HTTPException(
            403, "Complete identity and qualification verification before applying"
        )
    row = get_record(db, Listing, key, True)
    if row.status != "open":
        raise HTTPException(409, "This opportunity is no longer open")
    if db.scalar(
        select(Application).where(
            Application.listing_id == key, Application.tutor_id == user.id
        )
    ):
        raise HTTPException(409, "You have already applied to this tuition")
    app = Application(listing_id=key, tutor_id=user.id, note=data.note)
    db.add(app)
    db.flush()
    audit(db, user, "application.submitted", app, city=row.city)
    notify(
        db,
        user.id,
        "Application submitted",
        f"Your application for {row.title} is with the agency.",
        "/portal/applications",
    )
    db.commit()
    return {"id": app.id, "status": app.status}


@router.get("/applications")
@router.get("/me/applications")
def applications(user: User = Depends(current_user), db: Session = Depends(get_db)):
    query = select(Application).join(Listing, Listing.id == Application.listing_id)
    if user.role == "tutor":
        query = query.where(Application.tutor_id == user.id)
    elif user.role == "parent":
        query = query.where(
            Listing.parent_id == user.id,
            Application.status.in_(["shortlisted", "demo", "offered", "accepted"]),
        )
    else:
        roles(user, OPS)
        query = staff_scope(query, Listing, user)
    items = []
    for a in db.scalars(query.order_by(Application.created_at.desc()).limit(200)):
        tutor = db.get(User, a.tutor_id)
        if user.role == "parent" and (tutor.approval != "approved" or tutor.suspended):
            continue
        items.append(
            {
                "id": a.id,
                "status": a.status,
                "note": a.note,
                "feedback": a.feedback,
                "created_at": a.created_at,
                "listing": listing_public(db.get(Listing, a.listing_id)),
                "tutor": public_user(tutor),
            }
        )
    return {"items": items}


def apply_application_action(db, user, row, listing, data):
    row.status = data.action
    row.feedback = data.reason
    audit(db, user, "application." + data.action, row, data.reason, listing.city)
    notify(
        db,
        row.tutor_id,
        "Application updated",
        f"{listing.title}: {row.status}",
        "/portal/applications",
    )


@router.post("/applications/bulk")
def bulk_applications(
    data: BulkApplicationAction,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    roles(user, OPS)
    rows = []
    for key in sorted(set(data.ids)):
        row = get_record(db, Application, key, True)
        listing = get_record(db, Listing, row.listing_id)
        region(user, listing.city)
        allowed = {
            "submitted": {"shortlisted", "rejected"},
            "shortlisted": {"rejected"},
            "demo": {"shortlisted", "rejected"},
        }
        if data.action not in allowed.get(row.status, set()):
            raise HTTPException(
                409,
                "A selected application changed status. Refresh and review your selection; no records were changed.",
            )
        rows.append((row, listing))
    for row, listing in rows:
        apply_application_action(db, user, row, listing, data)
    db.commit()
    return {"updated": len(rows), "ids": [row.id for row, _ in rows]}


@router.post("/applications/{key}/status")
def change_application(
    key: str,
    data: Action,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    row = get_record(db, Application, key, True)
    listing = get_record(db, Listing, row.listing_id)
    if user.role == "tutor":
        if row.tutor_id != user.id:
            raise HTTPException(403, "This application belongs to another tutor")
        if data.action != "withdrawn" or row.status not in {
            "submitted",
            "shortlisted",
            "demo",
            "offered",
        }:
            raise HTTPException(409, "Application cannot be withdrawn")
        if db.scalar(
            select(Assignment).where(
                Assignment.application_id == row.id, Assignment.occupied_slot != None
            )
        ):
            raise HTTPException(
                409, "An offer exists; decline it or contact the agency"
            )
    else:
        roles(user, OPS)
        region(user, listing.city)
        allowed = {
            "submitted": {"shortlisted", "rejected"},
            "shortlisted": {"rejected"},
            "demo": {"shortlisted", "rejected"},
        }
        if data.action not in allowed.get(row.status, set()):
            raise HTTPException(409, "Invalid application transition")
    if data.action == "rejected" and not data.reason.strip():
        raise HTTPException(422, "Rejection feedback is required")
    apply_application_action(db, user, row, listing, data)
    db.commit()
    return {"id": row.id, "status": row.status}


@router.post("/applications/{key}/shortlist")
def shortlist(
    key: str, user: User = Depends(current_user), db: Session = Depends(get_db)
):
    return change_application(key, Action(action="shortlisted"), user, db)


@router.post("/listings/{key}/save")
def save_listing(
    key: str, user: User = Depends(current_user), db: Session = Depends(get_db)
):
    roles(user, {"tutor"})
    get_record(db, Listing, key)
    existing = db.scalar(
        select(SavedListing).where(
            SavedListing.tutor_id == user.id, SavedListing.listing_id == key
        )
    )
    if existing:
        db.delete(existing)
    else:
        db.add(SavedListing(tutor_id=user.id, listing_id=key))
    db.commit()
    return {"saved": not bool(existing)}


@router.get("/me/saved")
def saved(user: User = Depends(current_user), db: Session = Depends(get_db)):
    roles(user, {"tutor"})
    return {
        "items": [
            listing_public(x)
            for x in db.scalars(
                select(Listing)
                .join(SavedListing, SavedListing.listing_id == Listing.id)
                .where(SavedListing.tutor_id == user.id)
            )
        ]
    }


@router.get("/matches/{key}")
def matches(
    key: str, user: User = Depends(current_user), db: Session = Depends(get_db)
):
    row = get_record(db, Listing, key)
    if user.role == "tutor":
        if row.status != "open":
            raise HTTPException(404, "Listing unavailable")
        return rank_tutor(user, row, db)
    roles(user, OPS)
    region(user, row.city)
    result = []
    for tutor in db.scalars(
        select(User).where(User.role == "tutor", User.city == row.city)
    ):
        match = rank_tutor(tutor, row, db)
        if match["eligible"]:
            result.append(dict(tutor=public_user(tutor), **match))
    return {"items": sorted(result, key=lambda x: x["score"], reverse=True)}
