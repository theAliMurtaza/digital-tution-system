from datetime import timedelta
from email.message import EmailMessage
import smtplib
from celery import Celery
from sqlalchemy import select
from .config import settings
from .db import SessionLocal
from .models import OutboxEvent, User, now

celery = Celery("tutorconnect", broker=settings.redis_url, backend=settings.redis_url)
celery.conf.update(
    timezone="UTC",
    task_acks_late=True,
    worker_prefetch_multiplier=1,
    beat_schedule={
        "deliver-outbox": {"task": "app.worker.deliver_outbox", "schedule": 15.0}
    },
)


def send_email(to, subject, body, event_id):
    if not settings.smtp_host:
        raise RuntimeError("Email provider is not configured")
    message = EmailMessage()
    message["Subject"] = subject
    message["From"] = settings.smtp_from
    message["To"] = to
    message["Message-ID"] = f"<{event_id}@tutorconnect.pk>"
    message.set_content(body)
    with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=20) as smtp:
        smtp.starttls()
        if settings.smtp_username:
            smtp.login(settings.smtp_username, settings.smtp_password)
        smtp.send_message(message)


@celery.task(name="app.worker.deliver_outbox")
def deliver_outbox():
    with SessionLocal() as db:
        rows = list(
            db.scalars(
                select(OutboxEvent)
                .where(
                    OutboxEvent.status.in_(["pending", "retry"]),
                    OutboxEvent.next_attempt <= now(),
                )
                .with_for_update(skip_locked=True)
                .limit(30)
            )
        )
        for row in rows:
            user = db.get(User, row.payload.get("user_id"))
            try:
                if not user:
                    row.status = "discarded"
                    continue
                if row.kind == "verification":
                    body = f"Your code is {row.payload['code']}. It expires in 10 minutes. Never share this code with anyone."
                    if row.payload.get("purpose") == "invitation":
                        body += f"\nSet your password and enroll MFA at {settings.frontend_url}/auth/invitation?challenge={row.payload['challenge_id']}&email={user.email}"
                    send_email(
                        user.email,
                        "Your TutorConnect PK verification code",
                        body,
                        row.id,
                    )
                    row.payload = {
                        "user_id": user.id,
                        "purpose": row.payload.get("purpose"),
                        "redacted": True,
                    }
                elif row.kind == "notification":
                    # In-app delivery is transactional and independent of external delivery.
                    if user.profile.get("messaging"):
                        send_email(
                            user.email,
                            row.payload["title"],
                            row.payload["body"],
                            row.id,
                        )
                row.status = "delivered"
                row.last_error = ""
            except Exception:
                row.attempts += 1
                row.last_error = (
                    "External delivery failed; check provider configuration."
                )
                row.status = "dead_letter" if row.attempts >= 6 else "retry"
                row.next_attempt = now() + timedelta(
                    seconds=min(3600, 30 * 2**row.attempts)
                )
        db.commit()


if __name__ == "__main__":
    deliver_outbox()
