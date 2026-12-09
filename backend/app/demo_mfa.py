"""Print the current code for a seeded development staff account only."""

import argparse
import pyotp
from sqlalchemy import select
from .config import settings
from .db import SessionLocal
from .models import User
from .seed import DEMO_MFA_SECRET


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--email", default="admin@tutorconnect.pk")
    args = parser.parse_args()
    if settings.environment != "development":
        raise SystemExit("Demo MFA is unavailable outside development")
    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.email == args.email))
        if not user or user.mfa_secret != DEMO_MFA_SECRET:
            raise SystemExit("This is not a seeded demo staff account")
        print("Development authenticator code:", pyotp.TOTP(user.mfa_secret).now())
        print("Use it immediately; the code rotates every 30 seconds.")


if __name__ == "__main__":
    main()
