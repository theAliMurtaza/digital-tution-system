import io
import socket
import struct
import uuid
from pathlib import Path
from fastapi import APIRouter, Depends, File, Form, UploadFile, HTTPException
from fastapi.responses import Response, RedirectResponse
from sqlalchemy import select
from sqlalchemy.orm import Session
from .db import get_db
from .config import settings
from .models import User, Document, Payment, Commission, Assignment, Listing
from .security import current_user, roles, region, VERIFY, FINANCE
from .schemas import Action
from .services import get_record, audit

router = APIRouter(tags=["Private documents"])


def s3():
    import boto3

    return boto3.client(
        "s3",
        endpoint_url=settings.s3_endpoint or None,
        aws_access_key_id=settings.s3_access_key or None,
        aws_secret_access_key=settings.s3_secret_key or None,
    )


def scan(data):
    if b"EICAR-STANDARD-ANTIVIRUS-TEST-FILE" in data:
        return "infected"
    if not settings.clamav_host:
        return (
            "development_unscanned"
            if settings.environment == "development"
            else "quarantined"
        )
    try:
        with socket.create_connection(
            (settings.clamav_host, settings.clamav_port), timeout=30
        ) as sock:
            sock.sendall(b"zINSTREAM\0")
            for i in range(0, len(data), 65536):
                chunk = data[i : i + 65536]
                sock.sendall(struct.pack("!I", len(chunk)) + chunk)
            sock.sendall(struct.pack("!I", 0))
            result = sock.recv(4096)
            return "clean" if b"OK" in result else "infected"
    except OSError:
        return "quarantined"


@router.post("/tutors/documents", status_code=201)
@router.post("/documents", status_code=201)
async def upload(
    kind: str = Form(...),
    file: UploadFile = File(...),
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    roles(user, {"tutor"})
    if kind not in {"cv", "identity", "qualification", "payment_proof"}:
        raise HTTPException(422, "Unsupported document category")
    data = await file.read(10 * 1024 * 1024 + 1)
    if not data or len(data) > 10 * 1024 * 1024:
        raise HTTPException(422, "Files must be between 1 byte and 10 MB")
    mime = (
        "application/pdf"
        if data.startswith(b"%PDF-")
        else (
            "image/png"
            if data.startswith(b"\x89PNG\r\n\x1a\n")
            else ("image/jpeg" if data.startswith(b"\xff\xd8\xff") else None)
        )
    )
    if not mime:
        raise HTTPException(422, "Only genuine PDF, PNG and JPEG files are accepted")
    key = str(uuid.uuid4())
    status = scan(data)
    if settings.storage_backend == "s3":
        s3().put_object(
            Bucket=settings.s3_bucket,
            Key=key,
            Body=data,
            ContentType=mime,
            ServerSideEncryption="AES256",
        )
    else:
        folder = Path(settings.storage_dir)
        folder.mkdir(parents=True, exist_ok=True)
        (folder / key).write_bytes(data)
    row = Document(
        owner_id=user.id,
        kind=kind,
        filename=Path(file.filename or "document").name[:200],
        storage_key=key,
        mime=mime,
        scan_status=status,
    )
    db.add(row)
    db.flush()
    audit(db, user, "document.uploaded", row)
    db.commit()
    return {
        "id": row.id,
        "filename": row.filename,
        "scan_status": status,
        "status": row.status,
    }


@router.get("/documents")
def documents(user: User = Depends(current_user), db: Session = Depends(get_db)):
    query = select(Document).join(User, User.id == Document.owner_id)
    if user.role == "tutor":
        query = query.where(Document.owner_id == user.id)
    else:
        roles(user, VERIFY)
        query = query.where(Document.kind != "payment_proof")
        if user.role != "admin":
            query = query.where(User.city.in_(user.regions))
    return {
        "items": [
            dict(
                id=x.id,
                owner_id=x.owner_id,
                owner_name=db.get(User, x.owner_id).name,
                kind=x.kind,
                filename=x.filename,
                scan_status=x.scan_status,
                status=x.status,
                reason=x.reason,
            )
            for x in db.scalars(query.order_by(Document.created_at.desc()).limit(200))
        ]
    }


@router.get("/documents/{key}/download")
def download(
    key: str, user: User = Depends(current_user), db: Session = Depends(get_db)
):
    row = get_record(db, Document, key)
    owner = get_record(db, User, row.owner_id)
    if user.id != row.owner_id:
        if row.kind == "payment_proof":
            roles(user, FINANCE)
            payment = db.scalar(select(Payment).where(Payment.document_id == key))
            if not payment:
                raise HTTPException(403, "Proof is not attached to a payment")
            commission = get_record(db, Commission, payment.commission_id)
            assignment = get_record(db, Assignment, commission.assignment_id)
            region(user, get_record(db, Listing, assignment.listing_id).city)
        else:
            roles(user, VERIFY)
            region(user, owner.city)
    if row.scan_status not in {"clean", "development_unscanned"}:
        raise HTTPException(423, "This file is quarantined and cannot be downloaded")
    audit(db, user, "document.downloaded", row, "Private document access", owner.city)
    db.commit()
    if settings.storage_backend == "s3":
        return RedirectResponse(
            s3().generate_presigned_url(
                "get_object",
                Params={
                    "Bucket": settings.s3_bucket,
                    "Key": row.storage_key,
                    "ResponseContentDisposition": "attachment",
                },
                ExpiresIn=60,
            )
        )
    path = Path(settings.storage_dir) / row.storage_key
    if not path.exists():
        raise HTTPException(404, "File not found")
    return Response(
        path.read_bytes(),
        media_type=row.mime,
        headers={
            "Content-Disposition": 'attachment; filename="document.'
            + (
                "pdf"
                if row.mime == "application/pdf"
                else "png"
                if row.mime == "image/png"
                else "jpg"
            )
            + '"',
            "Cache-Control": "no-store",
        },
    )


@router.post("/documents/{key}/review")
def review(
    key: str,
    data: Action,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    roles(user, VERIFY)
    row = get_record(db, Document, key, True)
    owner = get_record(db, User, row.owner_id)
    region(user, owner.city)
    if row.kind == "payment_proof":
        raise HTTPException(403, "Use the finance payment review workflow")
    if data.action not in {"approved", "rejected"} or len(data.reason) < 3:
        raise HTTPException(422, "Review outcome and reason are required")
    if data.action == "approved" and row.scan_status not in {
        "clean",
        "development_unscanned",
    }:
        raise HTTPException(409, "Quarantined documents cannot be approved")
    row.status = data.action
    row.reason = data.reason
    audit(db, user, "document." + data.action, row, data.reason, owner.city)
    db.commit()
    return {"id": row.id, "status": row.status}
