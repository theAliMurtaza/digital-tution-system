"""Create the first owner without hard-coded credentials or a public signup path."""

import argparse
import getpass
from sqlalchemy import select
from .db import SessionLocal
from .models import User
from .security import hasher
from .auth import issue_challenge


def main():
    parser = argparse.ArgumentParser(description="Create the first TutorConnect owner")
    parser.add_argument("--email", required=True)
    parser.add_argument("--name", required=True)
    args = parser.parse_args()
    password = getpass.getpass("Initial password (at least 12 characters): ")
    if len(password) < 12 or password != getpass.getpass("Confirm password: "):
        raise SystemExit("Password too short or confirmation does not match")
    with SessionLocal() as db:
        if db.scalar(select(User).where(User.role == "admin")):
            raise SystemExit("An owner already exists. Use the existing owner account.")
        user = User(
            email=args.email.lower(),
            name=args.name,
            role="admin",
            city="Lahore",
            regions=["Lahore", "Islamabad"],
            password_hash=hasher.hash(password),
            verified=False,
            approval="approved",
        )
        db.add(user)
        db.commit()
    print(
        "Owner created. Sign in, verify email, and enroll MFA before accessing the console."
    )


if __name__ == "__main__":
    main()
