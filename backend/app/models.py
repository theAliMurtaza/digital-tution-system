from datetime import datetime, timezone
from uuid import uuid4
from sqlalchemy import (
    String,
    Text,
    Integer,
    Boolean,
    DateTime,
    ForeignKey,
    UniqueConstraint,
    JSON,
    Index,
    CheckConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column
from .db import Base


def now():
    return datetime.now(timezone.utc)


def uid():
    return str(uuid4())


class Record:
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class User(Record, Base):
    __tablename__ = "users"
    email: Mapped[str] = mapped_column(String(254), unique=True)
    name: Mapped[str] = mapped_column(String(120))
    phone: Mapped[str] = mapped_column(String(25), default="")
    password_hash: Mapped[str] = mapped_column(Text)
    role: Mapped[str] = mapped_column(String(30), default="tutor")
    city: Mapped[str] = mapped_column(String(100), default="Lahore", index=True)
    regions: Mapped[list] = mapped_column(JSON, default=list)
    verified: Mapped[bool] = mapped_column(Boolean, default=False)
    suspended: Mapped[bool] = mapped_column(Boolean, default=False)
    approval: Mapped[str] = mapped_column(String(25), default="pending")
    profile: Mapped[dict] = mapped_column(JSON, default=dict)
    mfa_secret: Mapped[str | None] = mapped_column(String(100), nullable=True)
    mfa_enabled: Mapped[bool] = mapped_column(Boolean, default=False)


class Session(Record, Base):
    __tablename__ = "sessions"
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class Challenge(Record, Base):
    __tablename__ = "challenges"
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"))
    purpose: Mapped[str] = mapped_column(String(20))
    code_hash: Mapped[str] = mapped_column(String(64))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    attempts: Mapped[int] = mapped_column(Integer, default=0)
    consumed: Mapped[bool] = mapped_column(Boolean, default=False)


class Consent(Record, Base):
    __tablename__ = "consents"
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"))
    version: Mapped[str] = mapped_column(String(30), default="2026-12-v1")
    kind: Mapped[str] = mapped_column(String(30))
    accepted: Mapped[bool] = mapped_column(Boolean)


class Student(Record, Base):
    __tablename__ = "students"
    parent_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    name: Mapped[str] = mapped_column(String(80))
    grade: Mapped[str] = mapped_column(String(60))
    curriculum: Mapped[str] = mapped_column(String(60))
    needs: Mapped[str] = mapped_column(Text, default="")


class Listing(Record, Base):
    __tablename__ = "listings"
    parent_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    title: Mapped[str] = mapped_column(String(180))
    city: Mapped[str] = mapped_column(String(100), index=True)
    area: Mapped[str] = mapped_column(String(100))
    private_address: Mapped[str] = mapped_column(Text, default="")
    grade: Mapped[str] = mapped_column(String(60))
    curriculum: Mapped[str] = mapped_column(String(60))
    subjects: Mapped[list] = mapped_column(JSON)
    mode: Mapped[str] = mapped_column(String(30), default="Home tuition")
    schedule: Mapped[str] = mapped_column(String(180))
    days: Mapped[list] = mapped_column(JSON, default=list)
    fee_paisa: Mapped[int] = mapped_column(Integer)
    requirements: Mapped[str] = mapped_column(Text, default="")
    notes: Mapped[str] = mapped_column(Text, default="")
    source: Mapped[str] = mapped_column(String(60), default="Parent portal")
    status: Mapped[str] = mapped_column(String(30), default="review", index=True)
    __table_args__ = (CheckConstraint("fee_paisa > 0"),)


class Application(Record, Base):
    __tablename__ = "applications"
    listing_id: Mapped[str] = mapped_column(ForeignKey("listings.id"), index=True)
    tutor_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    note: Mapped[str] = mapped_column(Text, default="")
    status: Mapped[str] = mapped_column(String(30), default="submitted")
    feedback: Mapped[str] = mapped_column(Text, default="")
    __table_args__ = (UniqueConstraint("listing_id", "tutor_id"),)


class SavedListing(Record, Base):
    __tablename__ = "saved_listings"
    listing_id: Mapped[str] = mapped_column(ForeignKey("listings.id"))
    tutor_id: Mapped[str] = mapped_column(ForeignKey("users.id"))
    __table_args__ = (UniqueConstraint("listing_id", "tutor_id"),)


class Demo(Record, Base):
    __tablename__ = "demos"
    application_id: Mapped[str] = mapped_column(ForeignKey("applications.id"))
    tutor_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    parent_id: Mapped[str] = mapped_column(ForeignKey("users.id"))
    starts_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    duration: Mapped[int] = mapped_column(Integer, default=60)
    status: Mapped[str] = mapped_column(String(30), default="scheduled")
    tutor_response: Mapped[str] = mapped_column(String(30), default="pending")
    parent_response: Mapped[str] = mapped_column(String(30), default="pending")
    notes: Mapped[str] = mapped_column(Text, default="")


class Assignment(Record, Base):
    __tablename__ = "assignments"
    listing_id: Mapped[str] = mapped_column(ForeignKey("listings.id"), index=True)
    application_id: Mapped[str] = mapped_column(
        ForeignKey("applications.id"), unique=True
    )
    tutor_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    parent_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    status: Mapped[str] = mapped_column(String(40), default="pending_confirmation")
    fee_paisa: Mapped[int] = mapped_column(Integer)
    rate_bps: Mapped[int] = mapped_column(Integer, default=5000)
    policy_version: Mapped[str] = mapped_column(String(30), default="2026-12-v1")
    tutor_accepted: Mapped[bool] = mapped_column(Boolean, default=False)
    parent_confirmed: Mapped[bool] = mapped_column(Boolean, default=False)
    contact_authorized: Mapped[bool] = mapped_column(Boolean, default=False)
    start_date: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    # NULL when closed; one occupied slot per listing is enforced by the database.
    occupied_slot: Mapped[str | None] = mapped_column(
        String(36), unique=True, nullable=True
    )


class Commission(Record, Base):
    __tablename__ = "commissions"
    assignment_id: Mapped[str] = mapped_column(
        ForeignKey("assignments.id"), unique=True
    )
    amount_paisa: Mapped[int] = mapped_column(Integer)
    balance_paisa: Mapped[int] = mapped_column(Integer)
    due_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    status: Mapped[str] = mapped_column(String(25), default="due")
    __table_args__ = (CheckConstraint("balance_paisa >= 0"),)


class Document(Record, Base):
    __tablename__ = "documents"
    owner_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    kind: Mapped[str] = mapped_column(String(40))
    filename: Mapped[str] = mapped_column(String(200))
    storage_key: Mapped[str] = mapped_column(String(200))
    mime: Mapped[str] = mapped_column(String(60))
    scan_status: Mapped[str] = mapped_column(String(30), default="quarantined")
    status: Mapped[str] = mapped_column(String(30), default="pending")
    reason: Mapped[str] = mapped_column(Text, default="")


class Payment(Record, Base):
    __tablename__ = "payments"
    commission_id: Mapped[str] = mapped_column(ForeignKey("commissions.id"), index=True)
    document_id: Mapped[str] = mapped_column(ForeignKey("documents.id"))
    amount_paisa: Mapped[int] = mapped_column(Integer)
    method: Mapped[str] = mapped_column(String(40))
    transaction_ref: Mapped[str] = mapped_column(String(100), unique=True)
    status: Mapped[str] = mapped_column(String(30), default="submitted")
    reason: Mapped[str] = mapped_column(Text, default="")
    receipt: Mapped[str | None] = mapped_column(String(60), unique=True, nullable=True)
    verified_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    __table_args__ = (CheckConstraint("amount_paisa > 0"),)


class LedgerEntry(Record, Base):
    __tablename__ = "ledger_entries"
    commission_id: Mapped[str] = mapped_column(ForeignKey("commissions.id"), index=True)
    payment_id: Mapped[str | None] = mapped_column(
        ForeignKey("payments.id"), nullable=True
    )
    amount_paisa: Mapped[int] = mapped_column(Integer)
    kind: Mapped[str] = mapped_column(String(30))
    reason: Mapped[str] = mapped_column(Text, default="")
    actor_id: Mapped[str] = mapped_column(ForeignKey("users.id"))


class Adjustment(Record, Base):
    __tablename__ = "adjustments"
    commission_id: Mapped[str] = mapped_column(ForeignKey("commissions.id"))
    requested_by: Mapped[str] = mapped_column(ForeignKey("users.id"))
    amount_paisa: Mapped[int] = mapped_column(Integer)
    kind: Mapped[str] = mapped_column(String(30))
    reason: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(20), default="pending")


class Ticket(Record, Base):
    __tablename__ = "tickets"
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    assignment_id: Mapped[str | None] = mapped_column(
        ForeignKey("assignments.id"), nullable=True
    )
    city: Mapped[str] = mapped_column(String(100), index=True)
    category: Mapped[str] = mapped_column(String(40))
    subject: Mapped[str] = mapped_column(String(160))
    description: Mapped[str] = mapped_column(Text)
    priority: Mapped[str] = mapped_column(String(25), default="normal")
    status: Mapped[str] = mapped_column(String(30), default="open")
    resolution: Mapped[str] = mapped_column(Text, default="")
    assigned_to: Mapped[str | None] = mapped_column(
        ForeignKey("users.id"), nullable=True
    )


class Notification(Record, Base):
    __tablename__ = "notifications"
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    title: Mapped[str] = mapped_column(String(180))
    body: Mapped[str] = mapped_column(Text)
    href: Mapped[str] = mapped_column(String(200), default="/portal")
    read: Mapped[bool] = mapped_column(Boolean, default=False)


class AuditEvent(Record, Base):
    __tablename__ = "audit_events"
    actor_id: Mapped[str] = mapped_column(String(36))
    action: Mapped[str] = mapped_column(String(100), index=True)
    entity_id: Mapped[str] = mapped_column(String(100))
    city: Mapped[str] = mapped_column(String(100), default="")
    reason: Mapped[str] = mapped_column(Text, default="")


class OutboxEvent(Record, Base):
    __tablename__ = "outbox_events"
    kind: Mapped[str] = mapped_column(String(50))
    payload: Mapped[dict] = mapped_column(JSON)
    status: Mapped[str] = mapped_column(String(30), default="pending")
    attempts: Mapped[int] = mapped_column(Integer, default=0)
    next_attempt: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    last_error: Mapped[str] = mapped_column(String(200), default="")


class Idempotency(Record, Base):
    __tablename__ = "idempotency_keys"
    key: Mapped[str] = mapped_column(String(100))
    actor_id: Mapped[str] = mapped_column(ForeignKey("users.id"))
    scope: Mapped[str] = mapped_column(String(100))
    fingerprint: Mapped[str] = mapped_column(String(64))
    result_id: Mapped[str] = mapped_column(String(36))
    __table_args__ = (UniqueConstraint("key", "actor_id", "scope"),)


class Catalog(Record, Base):
    __tablename__ = "catalog"
    kind: Mapped[str] = mapped_column(String(40))
    value: Mapped[str] = mapped_column(String(100))
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    __table_args__ = (UniqueConstraint("kind", "value"),)


class Policy(Record, Base):
    __tablename__ = "policies"
    version: Mapped[str] = mapped_column(String(30), unique=True)
    rate_bps: Mapped[int] = mapped_column(Integer)
    due_days: Mapped[int] = mapped_column(Integer)
    payment_instructions: Mapped[str] = mapped_column(Text)
    active: Mapped[bool] = mapped_column(Boolean, default=True)


class FollowUp(Record, Base):
    __tablename__ = "followups"
    assignment_id: Mapped[str] = mapped_column(ForeignKey("assignments.id"))
    owner_id: Mapped[str] = mapped_column(ForeignKey("users.id"))
    title: Mapped[str] = mapped_column(String(180))
    due_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    status: Mapped[str] = mapped_column(String(30), default="pending")
    notes: Mapped[str] = mapped_column(Text, default="")


class Feedback(Record, Base):
    __tablename__ = "feedback"
    assignment_id: Mapped[str] = mapped_column(
        ForeignKey("assignments.id"), unique=True
    )
    parent_id: Mapped[str] = mapped_column(ForeignKey("users.id"))
    rating: Mapped[int] = mapped_column(Integer)
    comments: Mapped[str] = mapped_column(Text, default="")
    status: Mapped[str] = mapped_column(String(30), default="pending_review")
    __table_args__ = (CheckConstraint("rating >= 1 AND rating <= 5"),)


Index("ix_listing_city_status", Listing.city, Listing.status)
