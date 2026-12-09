from typing import Literal
from decimal import Decimal
from datetime import datetime
from pydantic import BaseModel, Field, EmailStr, field_validator


class Register(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    phone: str = Field(pattern=r"^\+92\d{10}$")
    password: str = Field(min_length=10, max_length=128)
    role: Literal["tutor", "parent"]
    city: str = Field(min_length=2, max_length=100)
    terms: Literal[True]
    messaging: bool = False


class Login(BaseModel):
    email: EmailStr
    password: str = Field(max_length=128)
    otp: str = ""


class BulkApplicationAction(BaseModel):
    ids: list[str] = Field(min_length=1, max_length=50)
    action: Literal["shortlisted", "rejected"]
    reason: str = Field(min_length=3, max_length=2000)
    confirmed: Literal[True]


class VerifyCode(BaseModel):
    challenge_id: str
    code: str = Field(pattern=r"^\d{6}$")
    password: str | None = Field(default=None, min_length=10, max_length=128)


class EmailInput(BaseModel):
    email: EmailStr


class ProfileInput(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    phone: str = Field(pattern=r"^\+92\d{10}$")
    city: str = Field(min_length=2, max_length=100)
    profile: dict


class StudentInput(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    grade: str = Field(min_length=1, max_length=60)
    curriculum: str = Field(min_length=1, max_length=60)
    needs: str = Field(default="", max_length=2000)


class RequestInput(BaseModel):
    parent_id: str | None = None
    title: str = Field(min_length=3, max_length=180)
    city: str = Field(min_length=2, max_length=100)
    area: str = Field(min_length=2, max_length=100)
    private_address: str = Field(min_length=5, max_length=1000)
    grade: str = Field(min_length=1, max_length=60)
    curriculum: str = Field(min_length=1, max_length=60)
    subjects: list[str] = Field(min_length=1, max_length=10)
    mode: Literal["Home tuition", "Online"] = "Home tuition"
    schedule: str = Field(min_length=3, max_length=180)
    days: list[Literal["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]] = Field(
        min_length=1
    )
    fee: Decimal = Field(gt=0, le=1000000, decimal_places=2)
    requirements: str = Field(default="", max_length=3000)
    notes: str = Field(default="", max_length=3000)
    source: str = Field(default="Parent portal", max_length=60)
    consent: Literal[True]

    @field_validator("subjects")
    @classmethod
    def subjects_nonempty(cls, value):
        if any(not x.strip() or len(x) > 80 for x in value):
            raise ValueError("Each subject must have a name")
        return list(dict.fromkeys(x.strip() for x in value))


class Action(BaseModel):
    action: str = Field(max_length=50)
    reason: str = Field(default="", max_length=2000)


class Note(BaseModel):
    note: str = Field(default="", max_length=2000)


class DemoInput(BaseModel):
    application_id: str
    starts_at: datetime
    duration: int = Field(default=60, ge=30, le=180)
    notes: str = Field(default="", max_length=2000)


class OfferInput(BaseModel):
    application_id: str
    fee: Decimal = Field(gt=0, le=1000000, decimal_places=2)
    start_date: datetime


class PaymentInput(BaseModel):
    amount: Decimal = Field(gt=0, le=1000000, decimal_places=2)
    method: Literal["Bank transfer", "JazzCash", "Easypaisa", "Cash"]
    transaction_ref: str = Field(min_length=4, max_length=100)
    document_id: str


class TicketInput(BaseModel):
    category: Literal[
        "General",
        "Replacement",
        "Cancellation",
        "Payment dispute",
        "Safety",
        "Privacy request",
        "Schedule change",
    ]
    subject: str = Field(min_length=3, max_length=160)
    description: str = Field(min_length=10, max_length=5000)
    assignment_id: str | None = None


class ExtractInput(BaseModel):
    message: str = Field(min_length=10, max_length=5000)


class AdjustmentInput(BaseModel):
    amount: Decimal = Field(gt=0, decimal_places=2)
    kind: Literal["waiver", "reversal", "refund", "fee_correction"]
    reason: str = Field(min_length=10, max_length=2000)


class PolicyInput(BaseModel):
    version: str = Field(min_length=3, max_length=30)
    rate_bps: int = Field(ge=0, le=10000)
    due_days: int = Field(ge=0, le=90)
    payment_instructions: str = Field(min_length=5, max_length=2000)


class StaffInput(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    role: Literal["coordinator", "verification", "finance", "manager"]
    regions: list[str] = Field(min_length=1)
