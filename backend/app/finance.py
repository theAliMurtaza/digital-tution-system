from fastapi import APIRouter, Depends, Header, HTTPException
from fastapi.responses import Response
from sqlalchemy import select
from sqlalchemy.orm import Session
from .db import get_db
from .models import (
    User,
    Listing,
    Assignment,
    Commission,
    Payment,
    Document,
    LedgerEntry,
    Adjustment,
    Policy,
    now,
)
from .schemas import PaymentInput, Action, AdjustmentInput
from .security import current_user, roles, region, FINANCE, staff_scope, utc
from .services import (
    get_record,
    assignment_access,
    money,
    paisa,
    audit,
    notify,
    idempotent,
    remember,
    listing_public,
)

router = APIRouter(tags=["Finance"])


def commission_access(db, user, key, lock=False):
    row = get_record(db, Commission, key, lock)
    assignment = get_record(db, Assignment, row.assignment_id)
    if user.role == "tutor":
        if assignment.tutor_id != user.id:
            raise HTTPException(403, "This obligation belongs to another tutor")
    else:
        roles(user, FINANCE)
        region(user, get_record(db, Listing, assignment.listing_id).city)
    return row, assignment


def payment_public(row):
    return dict(
        id=row.id,
        commission_id=row.commission_id,
        amount=money(row.amount_paisa),
        method=row.method,
        transaction_ref=row.transaction_ref,
        status=row.status,
        reason=row.reason,
        receipt=row.receipt,
        created_at=row.created_at,
        verified_at=row.verified_at,
        document_id=row.document_id,
    )


@router.get("/commissions")
@router.get("/me/commissions")
def commissions(user: User = Depends(current_user), db: Session = Depends(get_db)):
    query = (
        select(Commission)
        .join(Assignment, Assignment.id == Commission.assignment_id)
        .join(Listing, Listing.id == Assignment.listing_id)
    )
    if user.role == "tutor":
        query = query.where(Assignment.tutor_id == user.id)
    else:
        roles(user, FINANCE)
        query = staff_scope(query, Listing, user)
    result = []
    for row in db.scalars(query.order_by(Commission.created_at.desc()).limit(200)):
        assignment = db.get(Assignment, row.assignment_id)
        listing = db.get(Listing, assignment.listing_id)
        policy = db.scalar(
            select(Policy).where(Policy.version == assignment.policy_version)
        )
        result.append(
            {
                "id": row.id,
                "assignment_id": assignment.id,
                "listing": listing_public(listing),
                "tutor_name": db.get(User, assignment.tutor_id).name,
                "amount": money(row.amount_paisa),
                "balance": money(row.balance_paisa),
                "due_at": row.due_at,
                "status": "overdue"
                if row.balance_paisa
                and utc(row.due_at) < now()
                and row.status not in {"disputed", "waived"}
                else row.status,
                "rate": assignment.rate_bps / 100,
                "policy_version": assignment.policy_version,
                "instructions": policy.payment_instructions
                if policy
                else "Contact agency finance for approved payment instructions.",
                "payments": [
                    payment_public(p)
                    for p in db.scalars(
                        select(Payment).where(Payment.commission_id == row.id)
                    )
                ],
                "ledger": [
                    {
                        "id": e.id,
                        "kind": e.kind,
                        "amount": money(e.amount_paisa),
                        "reason": e.reason,
                        "created_at": e.created_at,
                    }
                    for e in db.scalars(
                        select(LedgerEntry).where(LedgerEntry.commission_id == row.id)
                    )
                ],
            }
        )
    return {"items": result}


@router.post("/commissions/{key}/payments", status_code=201)
def submit_payment(
    key: str,
    data: PaymentInput,
    idempotency_key: str | None = Header(default=None),
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    roles(user, {"tutor"})
    existing, fp = idempotent(
        db, user, idempotency_key, "payment:" + key, data.model_dump()
    )
    row, assignment = commission_access(db, user, key, True)
    if existing:
        return payment_public(get_record(db, Payment, existing.result_id))
    if row.status in {"paid", "waived"}:
        raise HTTPException(409, "This obligation is already settled")
    doc = get_record(db, Document, data.document_id)
    if (
        doc.owner_id != user.id
        or doc.kind != "payment_proof"
        or doc.scan_status not in {"clean", "development_unscanned"}
    ):
        raise HTTPException(422, "Upload a valid, scanned payment proof")
    amount = paisa(data.amount)
    if amount > row.balance_paisa:
        raise HTTPException(
            409,
            "Amount exceeds the outstanding balance; contact finance for reconciliation",
        )
    ref = data.transaction_ref.strip().upper()
    if db.scalar(select(Payment).where(Payment.transaction_ref == ref)):
        raise HTTPException(
            409, "This transaction reference has already been submitted"
        )
    payment = Payment(
        commission_id=key,
        document_id=doc.id,
        amount_paisa=amount,
        method=data.method,
        transaction_ref=ref,
    )
    db.add(payment)
    db.flush()
    remember(db, user, idempotency_key, "payment:" + key, fp, payment)
    audit(
        db,
        user,
        "payment.submitted",
        payment,
        city=db.get(Listing, assignment.listing_id).city,
    )
    db.commit()
    return payment_public(payment)


@router.post("/admin/payments/{key}/verify")
def verify_payment(
    key: str,
    data: Action,
    idempotency_key: str | None = Header(default=None),
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    roles(user, FINANCE)
    existing, fp = idempotent(
        db, user, idempotency_key, "verify:" + key, data.model_dump()
    )
    payment = get_record(db, Payment, key, True)
    commission, assignment = commission_access(db, user, payment.commission_id, True)
    if existing or payment.status == "verified":
        return payment_public(payment)
    if payment.status != "submitted":
        raise HTTPException(409, "Only submitted proofs can be reviewed")
    if data.action == "verified":
        if len(data.reason) < 5:
            raise HTTPException(422, "Record the bank/wallet reconciliation evidence")
        if payment.amount_paisa > commission.balance_paisa:
            raise HTTPException(409, "Payment would over-allocate the obligation")
        commission.balance_paisa -= payment.amount_paisa
        commission.status = "paid" if commission.balance_paisa == 0 else "partial"
        payment.receipt = "TCPK-" + payment.id.upper()
        payment.verified_at = now()
        db.add(
            LedgerEntry(
                commission_id=commission.id,
                payment_id=payment.id,
                amount_paisa=-payment.amount_paisa,
                kind="payment",
                reason=data.reason,
                actor_id=user.id,
            )
        )
    elif data.action == "rejected":
        if len(data.reason) < 3:
            raise HTTPException(422, "A rejection reason is required")
    else:
        raise HTTPException(422, "Choose verified or rejected")
    payment.status = data.action
    payment.reason = data.reason
    remember(db, user, idempotency_key, "verify:" + key, fp, payment)
    audit(
        db,
        user,
        "payment." + data.action,
        payment,
        data.reason,
        db.get(Listing, assignment.listing_id).city,
    )
    notify(
        db,
        assignment.tutor_id,
        "Payment " + data.action,
        f"PKR {money(payment.amount_paisa)} — {data.reason}",
        "/portal/commissions",
    )
    db.commit()
    return payment_public(payment)


@router.get("/payments/{key}/receipt")
def receipt(
    key: str, user: User = Depends(current_user), db: Session = Depends(get_db)
):
    payment = get_record(db, Payment, key)
    commission, assignment = commission_access(db, user, payment.commission_id)
    if not payment.receipt:
        raise HTTPException(409, "Receipt is available only after verification")
    tutor = get_record(db, User, assignment.tutor_id)
    audit(db, user, "receipt.downloaded", payment)
    db.commit()
    text = f"TutorConnect PK — Payment Receipt\n\nReceipt: {payment.receipt}\nPayer: {tutor.name}\nAssignment: {assignment.id}\nAmount: PKR {money(payment.amount_paisa)}\nMethod: {payment.method}\nTransaction: {payment.transaction_ref}\nVerified at (UTC): {payment.verified_at}\nCurrent payment status: {payment.status}\n\nOne-time first-month agency commission. Retain this receipt for your records.\n"
    return Response(
        text,
        media_type="text/plain; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="receipt-{payment.id[:8]}.txt"'
        },
    )


@router.post("/commissions/{key}/adjustments", status_code=201)
def request_adjustment(
    key: str,
    data: AdjustmentInput,
    idempotency_key: str | None = Header(default=None),
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    roles(user, FINANCE)
    commission, assignment = commission_access(db, user, key)
    existing, fp = idempotent(
        db, user, idempotency_key, "adjustment:" + key, data.model_dump()
    )
    if existing:
        return {"id": existing.result_id}
    row = Adjustment(
        commission_id=key,
        requested_by=user.id,
        amount_paisa=paisa(data.amount),
        kind=data.kind,
        reason=data.reason,
    )
    db.add(row)
    db.flush()
    remember(db, user, idempotency_key, "adjustment:" + key, fp, row)
    audit(db, user, "adjustment.requested", row, data.reason)
    db.commit()
    return {"id": row.id, "status": row.status}


@router.get("/adjustments")
def adjustments(user: User = Depends(current_user), db: Session = Depends(get_db)):
    roles(user, FINANCE)
    query = (
        select(Adjustment)
        .join(Commission, Commission.id == Adjustment.commission_id)
        .join(Assignment, Assignment.id == Commission.assignment_id)
        .join(Listing, Listing.id == Assignment.listing_id)
    )
    query = staff_scope(query, Listing, user)
    return {
        "items": [
            dict(
                id=x.id,
                commission_id=x.commission_id,
                kind=x.kind,
                amount=money(x.amount_paisa),
                reason=x.reason,
                status=x.status,
                requested_by=x.requested_by,
            )
            for x in db.scalars(query)
        ]
    }


@router.post("/adjustments/{key}/approve")
def approve_adjustment(
    key: str,
    idempotency_key: str | None = Header(default=None),
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    roles(user, FINANCE)
    existing, fp = idempotent(
        db, user, idempotency_key, "adjustment-approve:" + key, {}
    )
    row = get_record(db, Adjustment, key, True)
    commission, assignment = commission_access(db, user, row.commission_id, True)
    if row.requested_by == user.id:
        raise HTTPException(
            403, "Another authorized officer must approve this adjustment"
        )
    if existing or row.status == "approved":
        return {"id": row.id, "status": row.status}
    delta = (
        row.amount_paisa if row.kind in {"reversal", "refund"} else -row.amount_paisa
    )
    if (
        commission.balance_paisa + delta < 0
        or commission.balance_paisa + delta > commission.amount_paisa
    ):
        raise HTTPException(
            409, "Adjustment exceeds the remaining balance or verified credit"
        )
    commission.balance_paisa += delta
    commission.status = (
        ("waived" if row.kind == "waiver" else "paid")
        if commission.balance_paisa == 0
        else "partial"
    )
    row.status = "approved"
    db.add(
        LedgerEntry(
            commission_id=commission.id,
            amount_paisa=delta,
            kind=row.kind,
            reason=row.reason,
            actor_id=user.id,
        )
    )
    remember(db, user, idempotency_key, "adjustment-approve:" + key, fp, row)
    audit(db, user, "adjustment.approved", row, row.reason)
    db.commit()
    return {"id": row.id, "status": row.status}
