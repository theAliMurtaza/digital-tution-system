from datetime import datetime
from pydantic import BaseModel, Field
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session
from .db import get_db
from .models import User, FollowUp, Feedback, Assignment, Listing
from .security import current_user, roles, region, OPS, staff_scope
from .services import get_record, assignment_access, audit, notify
from .schemas import Action

router = APIRouter(tags=["Follow-up & feedback"])


class FollowUpInput(BaseModel):
    assignment_id: str
    title: str = Field(min_length=3, max_length=180)
    due_at: datetime


class FeedbackInput(BaseModel):
    rating: int = Field(ge=1, le=5)
    comments: str = Field(default="", max_length=2000)


@router.get("/followups")
def followups(user: User = Depends(current_user), db: Session = Depends(get_db)):
    roles(user, OPS)
    query = (
        select(FollowUp)
        .join(Assignment, Assignment.id == FollowUp.assignment_id)
        .join(Listing, Listing.id == Assignment.listing_id)
    )
    query = staff_scope(query, Listing, user)
    return {
        "items": [
            dict(
                id=x.id,
                assignment_id=x.assignment_id,
                title=x.title,
                due_at=x.due_at,
                status=x.status,
                notes=x.notes,
                owner=db.get(User, x.owner_id).name,
            )
            for x in db.scalars(query.order_by(FollowUp.due_at).limit(200))
        ]
    }


@router.post("/followups", status_code=201)
def create_followup(
    data: FollowUpInput,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    roles(user, OPS)
    assignment = get_record(db, Assignment, data.assignment_id)
    listing = assignment_access(db, user, assignment)
    if not data.due_at.tzinfo:
        raise HTTPException(422, "Include timezone in the due time")
    row = FollowUp(owner_id=user.id, **data.model_dump())
    db.add(row)
    db.flush()
    audit(db, user, "followup.created", row, city=listing.city)
    db.commit()
    return {"id": row.id}


@router.post("/followups/{key}/status")
def followup_status(
    key: str,
    data: Action,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    roles(user, OPS)
    row = get_record(db, FollowUp, key)
    listing = assignment_access(db, user, get_record(db, Assignment, row.assignment_id))
    if (
        data.action not in {"completed", "failed_contact", "pending"}
        or len(data.reason) < 3
    ):
        raise HTTPException(422, "Outcome and notes are required")
    row.status = data.action
    row.notes = data.reason
    audit(db, user, "followup." + data.action, row, data.reason, listing.city)
    db.commit()
    return {"id": row.id, "status": row.status}


@router.post("/assignments/{key}/feedback", status_code=201)
def feedback(
    key: str,
    data: FeedbackInput,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    roles(user, {"parent"})
    assignment = get_record(db, Assignment, key)
    listing = assignment_access(db, user, assignment)
    if assignment.status not in {"active", "completed"}:
        raise HTTPException(
            409, "Feedback is available after a verified placement starts"
        )
    row = Feedback(assignment_id=key, parent_id=user.id, **data.model_dump())
    db.add(row)
    db.flush()
    audit(db, user, "feedback.submitted", row, city=listing.city)
    db.commit()
    return {"id": row.id, "status": row.status}


@router.get("/feedback")
def feedback_list(user: User = Depends(current_user), db: Session = Depends(get_db)):
    query = (
        select(Feedback)
        .join(Assignment, Assignment.id == Feedback.assignment_id)
        .join(Listing, Listing.id == Assignment.listing_id)
    )
    if user.role == "parent":
        query = query.where(Feedback.parent_id == user.id)
    elif user.role == "tutor":
        query = query.where(
            Assignment.tutor_id == user.id, Feedback.status == "approved"
        )
    else:
        roles(user, OPS)
        query = staff_scope(query, Listing, user)
    return {
        "items": [
            dict(
                id=x.id,
                assignment_id=x.assignment_id,
                rating=x.rating,
                comments=x.comments if user.role != "tutor" else "",
                status=x.status,
                created_at=x.created_at,
            )
            for x in db.scalars(query.limit(200))
        ]
    }


@router.post("/feedback/{key}/review")
def review_feedback(
    key: str,
    data: Action,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    roles(user, OPS)
    row = get_record(db, Feedback, key)
    listing = assignment_access(db, user, get_record(db, Assignment, row.assignment_id))
    if data.action not in {"approved", "rejected"} or not data.reason:
        raise HTTPException(422, "Review decision and reason are required")
    row.status = data.action
    audit(db, user, "feedback." + data.action, row, data.reason, listing.city)
    db.commit()
    return {"id": row.id, "status": row.status}
