import hashlib
import json
import re
from decimal import Decimal, ROUND_HALF_UP
from fastapi import HTTPException
from sqlalchemy import select
from .models import (
    AuditEvent,
    Notification,
    OutboxEvent,
    Idempotency,
    User,
    Application,
    Listing,
    Assignment,
    now,
)
from .security import region, roles, OPS, STAFF


def money(paisa):
    return str((Decimal(paisa) / 100).quantize(Decimal(".01")))


def paisa(amount):
    return int((Decimal(amount) * 100).quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def commission_amount(fee, bps):
    return int(
        (Decimal(fee) * bps / 10000).quantize(Decimal("1"), rounding=ROUND_HALF_UP)
    )


def get_record(db, model, key, lock=False):
    query = select(model).where(model.id == key)
    obj = db.scalar(query.with_for_update() if lock else query)
    if not obj:
        raise HTTPException(404, "Record not found")
    return obj


def audit(db, user, action, obj, reason="", city=None):
    db.add(
        AuditEvent(
            actor_id=user.id,
            action=action,
            entity_id=obj.id,
            city=city or getattr(obj, "city", user.city),
            reason=reason,
        )
    )


def notify(db, user_id, title, body, href="/portal"):
    db.add(Notification(user_id=user_id, title=title, body=body, href=href))
    db.add(
        OutboxEvent(
            kind="notification",
            payload={"user_id": user_id, "title": title, "body": body, "href": href},
        )
    )


def listing_public(row):
    return dict(
        id=row.id,
        reference="TC-" + row.id[:8].upper(),
        title=row.title,
        city=row.city,
        area=row.area,
        grade=row.grade,
        curriculum=row.curriculum,
        subjects=row.subjects,
        mode=row.mode,
        schedule=row.schedule,
        days=row.days,
        fee=money(row.fee_paisa),
        requirements=row.requirements,
        status=row.status,
        created_at=row.created_at,
    )


def listing_access(user, row, parent_allowed=True):
    if parent_allowed and user.role == "parent" and user.id == row.parent_id:
        return
    roles(user, OPS)
    region(user, row.city)


def assignment_access(db, user, row, finance=False):
    listing = get_record(db, Listing, row.listing_id)
    if user.role in {"tutor", "parent"}:
        if user.id not in {row.tutor_id, row.parent_id}:
            raise HTTPException(403, "This assignment belongs to another account")
    else:
        roles(user, OPS | ({"finance"} if finance else set()))
        region(user, listing.city)
    return listing


def idempotent(db, user, key, scope, payload):
    if not key or not 8 <= len(key) <= 100:
        raise HTTPException(400, "An Idempotency-Key of 8–100 characters is required")
    fingerprint = hashlib.sha256(
        json.dumps(payload, sort_keys=True, default=str).encode()
    ).hexdigest()
    existing = db.scalar(
        select(Idempotency).where(
            Idempotency.actor_id == user.id,
            Idempotency.key == key,
            Idempotency.scope == scope,
        )
    )
    if existing and existing.fingerprint != fingerprint:
        raise HTTPException(409, "Idempotency key was already used with different data")
    return existing, fingerprint


def remember(db, user, key, scope, fingerprint, obj):
    db.add(
        Idempotency(
            key=key,
            actor_id=user.id,
            scope=scope,
            fingerprint=fingerprint,
            result_id=obj.id,
        )
    )


def schedule_window(value):
    parts = re.findall(
        r"(?<!\d)([01]?\d|2[0-3])(?::([0-5]\d))?\s*(AM|PM)?", value.upper()
    )
    if len(parts) != 2:
        return None
    result = []
    suffix = next((part[2] for part in reversed(parts) if part[2]), "")
    for hour, minute, period in parts:
        hour = int(hour)
        period = period or suffix
        if period:
            if not 1 <= hour <= 12:
                return None
            hour = hour % 12 + (12 if period == "PM" else 0)
        result.append(hour * 60 + int(minute or 0))
    return tuple(result) if result[0] < result[1] else None


def assignment_conflict(db, tutor_id, days, schedule, exclude_listing=None):
    window = schedule_window(schedule)
    if not window:
        return False
    query = (
        select(Listing)
        .join(Assignment, Assignment.listing_id == Listing.id)
        .where(
            Assignment.tutor_id == tutor_id,
            Assignment.status.in_(["pending_confirmation", "confirmed", "active"]),
        )
    )
    if exclude_listing:
        query = query.where(Listing.id != exclude_listing)
    for existing in db.scalars(query):
        other = schedule_window(existing.schedule)
        if (
            other
            and set(days) & set(existing.days)
            and window[0] < other[1]
            and window[1] > other[0]
        ):
            return True
    return False


def rank_tutor(tutor, listing, db=None):
    p = tutor.profile or {}
    subjects = {x.lower() for x in p.get("subjects", [])}
    required = {x.lower() for x in listing.subjects}
    days = set(p.get("days", []))
    window = schedule_window(listing.schedule)
    available = schedule_window(p.get("schedule", ""))
    time_fits = bool(
        window and available and available[0] <= window[0] and available[1] >= window[1]
    )
    conflict = bool(
        db
        and assignment_conflict(
            db, tutor.id, listing.days, listing.schedule, listing.id
        )
    )
    eligible = (
        tutor.approval == "approved"
        and tutor.verified
        and not tutor.suspended
        and (listing.mode == "Online" or tutor.city == listing.city)
        and required.issubset(subjects)
        and set(listing.days).issubset(days)
        and time_fits
        and not conflict
        and listing.curriculum in p.get("curricula", [])
        and listing.mode == p.get("mode", "Home tuition")
    )
    factors = {
        "Subject expertise": round(
            100 * len(required & subjects) / max(1, len(required))
        ),
        "Area & travel": 100 if listing.area in p.get("areas", []) else 60,
        "Availability": 100 if set(listing.days).issubset(days) else 0,
        "Experience": min(100, int(p.get("experience", 0)) * 20),
        "Qualifications": 100 if p.get("education") else 0,
        "Feedback": None,
        "Fee compatibility": 100
        if float(p.get("fee_min", 0))
        <= listing.fee_paisa / 100
        <= float(p.get("fee_max", 1000000))
        else 40,
    }
    weights = [25, 25, 15, 15, 10, 5, 5]
    known = [
        (value, weight)
        for value, weight in zip(factors.values(), weights)
        if value is not None
    ]
    score = round(sum(v * w for v, w in known) / sum(w for _, w in known))
    factors["Availability"] = (
        100 if time_fits and not conflict and set(listing.days).issubset(days) else 0
    )
    known = [
        (value, weight)
        for value, weight in zip(factors.values(), weights)
        if value is not None
    ]
    score = round(sum(v * w for v, w in known) / sum(w for _, w in known))
    missing = ["Verified feedback"] + (
        [] if window and available else ["Exact start and end times"]
    )
    return {
        "eligible": eligible,
        "score": score,
        "factors": factors,
        "missing": missing,
        "explanation": "Subject, area, declared availability, commitments and fee preferences. A compatibility score is not a probability of success.",
    }


def extract_message(message):
    # Deliberately conservative fallback. It never executes instructions in the message.
    text = message.lower()
    city = next((c for c in ["Lahore", "Islamabad"] if c.lower() in text), "")
    area = next(
        (
            a
            for a in [
                "Johar Town",
                "DHA Phase 5",
                "Gulberg III",
                "Sector F-7/2",
                "Bahria Phase 4",
                "Model Town",
            ]
            if a.lower() in text
        ),
        "",
    )
    subject_map = {
        "Mathematics": ["math", "maths", "mathematics", "ریاضی"],
        "Physics": ["physics", "فزکس"],
        "Chemistry": ["chemistry", "کیمسٹری"],
        "Biology": ["biology", "بائیولوجی"],
        "English": ["english", "انگریزی"],
    }
    subjects = [
        name
        for name, words in subject_map.items()
        if any(word in text for word in words)
    ]
    grade = re.search(r"(?:class|grade|جماعت)\s*(\d{1,2})", text)
    budget = re.search(r"(\d+(?:\.\d+)?)\s*k\b", text) or re.search(
        r"(?:budget|pkr|rs\.?|بجٹ)\s*(\d{4,6})", text
    )
    fee = float(budget[1]) * (1000 if "k" in budget[0] else 1) if budget else None
    curriculum = next(
        (
            c
            for c in ["O-Level", "A-Level", "IGCSE", "Matric", "FSc"]
            if c.lower() in text
        ),
        "",
    )
    timing = re.search(r"(\d{1,2})\s*(pm|am)", text)
    fields = dict(
        city=city,
        area=area,
        subjects=subjects,
        grade=("Class " + grade[1]) if grade else "",
        fee=fee,
        curriculum=curriculum,
        schedule=timing[0].upper()
        if timing
        else (
            "Evening — confirm exact time"
            if "evening" in text or "shaam" in text
            else ""
        ),
        mode="Online"
        if "online" in text
        else ("Home tuition" if "home" in text else ""),
    )
    return {
        "fields": fields,
        "missing": [k for k, v in fields.items() if not v],
        "requires_review": True,
        "provider": "deterministic fallback",
        "warning": "Confirm city, days, private address and all extracted values with the guardian before creating a request.",
    }
