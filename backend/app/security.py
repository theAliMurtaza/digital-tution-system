import hashlib
import secrets
from datetime import timedelta, timezone
from collections import defaultdict, deque
from time import monotonic
import pyotp
from fastapi import Cookie, Depends, HTTPException, Request, Response
from pwdlib import PasswordHash
from sqlalchemy import select
from sqlalchemy.orm import Session as DBSession
from .config import settings
from .db import get_db
from .models import User, Session, now

hasher = PasswordHash.recommended()
STAFF = {"coordinator", "verification", "finance", "manager", "admin"}
OPS = {"coordinator", "manager", "admin"}
FINANCE = {"finance", "manager", "admin"}
VERIFY = {"verification", "manager", "admin"}
_limits = defaultdict(deque)


def digest(value: str):
    return hashlib.sha256(value.encode()).hexdigest()


def utc(value):
    return (
        value.replace(tzinfo=timezone.utc)
        if value.tzinfo is None
        else value.astimezone(timezone.utc)
    )


def rate_limit(request: Request, category="auth", limit=15, seconds=900):
    # Redis is shared between API instances; local fallback is development-only.
    key = f"rate:{category}:{request.client.host if request.client else 'unknown'}"
    if settings.environment != "development":
        from redis import Redis

        try:
            client = Redis.from_url(settings.redis_url)
            count = client.incr(key)
            if count == 1:
                client.expire(key, seconds)
        except Exception:
            raise HTTPException(503, "Authentication temporarily unavailable")
        if count > limit:
            raise HTTPException(429, "Too many attempts. Please try again later.")
        return
    bucket = _limits[key]
    current = monotonic()
    while bucket and bucket[0] < current - seconds:
        bucket.popleft()
    if len(bucket) >= limit:
        raise HTTPException(429, "Too many attempts. Please try again later.")
    bucket.append(current)


def current_user(
    db: DBSession = Depends(get_db), tc_session: str | None = Cookie(default=None)
):
    if not tc_session:
        raise HTTPException(401, "Please sign in to continue")
    session = db.scalar(select(Session).where(Session.token_hash == digest(tc_session)))
    if not session or utc(session.expires_at) <= now():
        raise HTTPException(401, "Your session has expired")
    user = db.get(User, session.user_id)
    if not user or user.suspended:
        raise HTTPException(403, "This account is suspended")
    return user


def roles(user, allowed):
    if user.role not in allowed:
        raise HTTPException(403, "You do not have permission for this action")


def region(user, city):
    if user.role != "admin" and user.role in STAFF and city not in user.regions:
        raise HTTPException(403, "This record is outside your assigned region")


def staff_scope(query, model, user):
    return query if user.role == "admin" else query.where(model.city.in_(user.regions))


def create_session(db, user, response):
    token = secrets.token_urlsafe(48)
    db.add(
        Session(
            user_id=user.id,
            token_hash=digest(token),
            expires_at=now() + timedelta(hours=12),
        )
    )
    response.set_cookie(
        "tc_session",
        token,
        httponly=True,
        secure=settings.cookie_secure,
        samesite="lax",
        max_age=43200,
        path="/",
    )


def public_user(user, own=False):
    profile = dict(user.profile or {})
    if not own:
        profile = {
            k: v
            for k, v in profile.items()
            if k
            in {
                "bio",
                "subjects",
                "curricula",
                "education",
                "experience",
                "languages",
                "areas",
                "fee_min",
                "fee_max",
                "days",
                "schedule",
                "radius",
                "mode",
            }
        }
    result = dict(
        id=user.id,
        name=user.name,
        role=user.role,
        city=user.city,
        approval=user.approval,
        profile=profile,
    )
    if own:
        result.update(
            email=user.email,
            phone=user.phone,
            verified=user.verified,
            regions=user.regions,
            suspended=user.suspended,
            mfa_enabled=user.mfa_enabled,
        )
    return result
