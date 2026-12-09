import secrets
from datetime import timedelta
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy import select, delete
from sqlalchemy.orm import Session as DBSession
import pyotp
from .db import get_db
from .models import User, Session, Challenge, Consent, OutboxEvent, now
from .schemas import Register, Login, VerifyCode, EmailInput, ProfileInput
from .security import (
    current_user,
    hasher,
    digest,
    create_session,
    public_user,
    rate_limit,
    utc,
    STAFF,
)
from .services import audit, get_record
from .config import settings

router = APIRouter(prefix="/auth", tags=["Identity"])
me_router = APIRouter(tags=["Profile"])


def issue_challenge(db, user, purpose):
    code = f"{secrets.randbelow(1000000):06d}"
    db.query(Challenge).filter(
        Challenge.user_id == user.id,
        Challenge.purpose == purpose,
        Challenge.consumed == False,
    ).update({"consumed": True})
    challenge = Challenge(
        user_id=user.id,
        purpose=purpose,
        code_hash=digest(code),
        expires_at=now() + timedelta(minutes=10),
    )
    db.add(challenge)
    db.flush()
    db.add(
        OutboxEvent(
            kind="verification",
            payload={
                "user_id": user.id,
                "code": code,
                "purpose": purpose,
                "challenge_id": challenge.id,
            },
        )
    )
    result = {
        "challenge_id": challenge.id,
        "message": "A verification code has been sent if the account exists.",
    }
    if settings.environment == "development":
        result["development_code"] = code
    return result


@router.post("/register", status_code=201)
def register(data: Register, request: Request, db: DBSession = Depends(get_db)):
    rate_limit(request, "register", 10)
    if db.scalar(select(User).where(User.email == str(data.email).lower())):
        raise HTTPException(409, "An account already uses this email")
    user = User(
        name=data.name,
        email=str(data.email).lower(),
        phone=data.phone,
        password_hash=hasher.hash(data.password),
        role=data.role,
        city=data.city,
        profile={"messaging": data.messaging, "language": "English"},
    )
    db.add(user)
    db.flush()
    db.add_all(
        [
            Consent(user_id=user.id, kind="terms_privacy", accepted=True),
            Consent(user_id=user.id, kind="messaging", accepted=data.messaging),
        ]
    )
    result = issue_challenge(db, user, "verify")
    audit(db, user, "account.registered", user)
    db.commit()
    return result


@router.post("/login")
def login(
    data: Login, request: Request, response: Response, db: DBSession = Depends(get_db)
):
    rate_limit(request)
    user = db.scalar(select(User).where(User.email == str(data.email).lower()))
    if not user or not hasher.verify(data.password, user.password_hash):
        raise HTTPException(401, "Email or password is incorrect")
    if user.suspended:
        raise HTTPException(403, "This account is suspended; contact agency support")
    if not user.verified:
        result = issue_challenge(db, user, "verify")
        db.commit()
        return dict(result, verification_required=True)
    if user.role in STAFF:
        if not user.mfa_enabled:
            result = issue_challenge(db, user, "mfa_enroll")
            db.commit()
            return dict(result, mfa_enrollment_required=True)
        if not pyotp.TOTP(user.mfa_secret).verify(data.otp, valid_window=1):
            raise HTTPException(401, "Enter your current authenticator code")
    create_session(db, user, response)
    audit(db, user, "account.login", user)
    db.commit()
    return {"user": public_user(user, True)}


@router.post("/verify")
def verify(
    data: VerifyCode,
    request: Request,
    response: Response,
    db: DBSession = Depends(get_db),
):
    rate_limit(request, "verify", 20)
    ch = get_record(db, Challenge, data.challenge_id, True)
    if ch.consumed or utc(ch.expires_at) <= now() or ch.attempts >= 5:
        raise HTTPException(
            400, "Code expired or attempt limit reached; request a new code"
        )
    ch.attempts += 1
    if not secrets.compare_digest(ch.code_hash, digest(data.code)):
        db.commit()
        raise HTTPException(400, "The code is incorrect")
    user = get_record(db, User, ch.user_id)
    if user.suspended:
        raise HTTPException(403, "Account suspended")
    if ch.purpose in {"reset", "invitation"}:
        if not data.password:
            raise HTTPException(422, "A new password is required")
        user.password_hash = hasher.hash(data.password)
        db.execute(delete(Session).where(Session.user_id == user.id))
    ch.consumed = True
    user.verified = True
    if user.role in STAFF:
        if not user.mfa_enabled:
            user.mfa_secret = pyotp.random_base32()
            setup = issue_challenge(db, user, "mfa_confirm")
            db.commit()
            return {
                "mfa_setup_id": setup["challenge_id"],
                "secret": user.mfa_secret,
                "uri": pyotp.TOTP(user.mfa_secret).provisioning_uri(
                    user.email, issuer_name="TutorConnect PK"
                ),
            }
        db.commit()
        return {
            "message": "Password changed. Sign in with your authenticator code.",
            "login_required": True,
        }
    create_session(db, user, response)
    audit(db, user, "account.verified", user)
    db.commit()
    return {"user": public_user(user, True)}


@router.post("/mfa/confirm")
def mfa_confirm(
    data: VerifyCode,
    request: Request,
    response: Response,
    db: DBSession = Depends(get_db),
):
    rate_limit(request, "mfa", 15)
    ch = get_record(db, Challenge, data.challenge_id, True)
    if (
        ch.purpose != "mfa_confirm"
        or ch.consumed
        or utc(ch.expires_at) < now()
        or ch.attempts >= 5
    ):
        raise HTTPException(400, "MFA setup expired")
    user = get_record(db, User, ch.user_id)
    ch.attempts += 1
    if not pyotp.TOTP(user.mfa_secret).verify(data.code, valid_window=1):
        db.commit()
        raise HTTPException(400, "Invalid authenticator code")
    ch.consumed = True
    user.mfa_enabled = True
    create_session(db, user, response)
    audit(db, user, "account.mfa_enabled", user)
    db.commit()
    return {"user": public_user(user, True)}


@router.post("/recover")
def recover(data: EmailInput, request: Request, db: DBSession = Depends(get_db)):
    rate_limit(request, "recover", 5)
    user = db.scalar(select(User).where(User.email == str(data.email).lower()))
    result = (
        issue_challenge(db, user, "reset")
        if user
        else {
            "challenge_id": secrets.token_hex(18),
            "message": "A verification code has been sent if the account exists.",
        }
    )
    db.commit()
    return result


@router.post("/resend")
def resend(data: EmailInput, request: Request, db: DBSession = Depends(get_db)):
    rate_limit(request, "resend", 5)
    user = db.scalar(select(User).where(User.email == str(data.email).lower()))
    result = (
        issue_challenge(db, user, "verify")
        if user and not user.verified
        else {"message": "A code has been sent if verification is needed"}
    )
    db.commit()
    return result


@router.post("/logout")
def logout(request: Request, response: Response, db: DBSession = Depends(get_db)):
    token = request.cookies.get("tc_session", "")
    db.execute(delete(Session).where(Session.token_hash == digest(token)))
    db.commit()
    response.delete_cookie("tc_session", path="/")
    return {"message": "Signed out"}


@me_router.get("/me")
def me(user: User = Depends(current_user)):
    return public_user(user, True)


@me_router.patch("/me")
def update_me(
    data: ProfileInput,
    user: User = Depends(current_user),
    db: DBSession = Depends(get_db),
):
    allowed = {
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
        "messaging",
        "language",
    }
    profile = {k: v for k, v in data.profile.items() if k in allowed}
    for key in ["subjects", "curricula", "languages", "areas", "days"]:
        if key in profile and (
            not isinstance(profile[key], list)
            or len(profile[key]) > 50
            or any(not isinstance(x, str) or len(x) > 100 for x in profile[key])
        ):
            raise HTTPException(422, f"Invalid {key}")
    for key in ["experience", "fee_min", "fee_max", "radius"]:
        if key in profile:
            try:
                value = float(profile[key])
                if not 0 <= value <= 1000000:
                    raise ValueError()
            except (ValueError, TypeError):
                raise HTTPException(422, f"Invalid {key}")
    for key in ["bio", "education", "schedule", "mode", "language"]:
        if key in profile and (
            not isinstance(profile[key], str) or len(profile[key]) > 3000
        ):
            raise HTTPException(422, f"Invalid {key}")
    if data.phone != user.phone:
        raise HTTPException(
            422, "Phone correction requires a support request and re-verification"
        )
    if "messaging" in profile and profile["messaging"] != user.profile.get("messaging"):
        db.add(
            Consent(
                user_id=user.id, kind="messaging", accepted=bool(profile["messaging"])
            )
        )
    user.name = data.name
    user.city = data.city
    user.profile = {**user.profile, **profile}
    audit(db, user, "profile.updated", user)
    db.commit()
    return public_user(user, True)
