import os
import tempfile
from pathlib import Path
from sqlalchemy.engine import make_url

test_url = os.environ.get("TEST_DATABASE_URL")
if test_url and "test" not in (make_url(test_url).database or "").lower():
    raise RuntimeError(
        "TEST_DATABASE_URL must name a dedicated test database. Refusing schema reset."
    )

os.environ["ENVIRONMENT"] = "development"
os.environ["SEED_DEMO"] = "false"
os.environ["DATABASE_URL"] = os.environ.get(
    "TEST_DATABASE_URL",
    "sqlite:///" + str(Path(__file__).parent / "test_tutorconnect.db"),
)
os.environ["STORAGE_DIR"] = str(Path(__file__).parent / "test_uploads")
import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.db import Base, engine, SessionLocal
from app.models import User, Session
from app.security import digest, hasher, _limits
from app.models import now
from datetime import timedelta


@pytest.fixture(autouse=True)
def database():
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    _limits.clear()
    yield
    Base.metadata.drop_all(engine)


@pytest.fixture
def db():
    with SessionLocal() as db:
        yield db


@pytest.fixture
def client():
    with TestClient(app, headers={"origin": "http://testserver"}) as client:
        yield client


@pytest.fixture
def factory(db, client):
    def make(role="tutor", city="Lahore", approved=True, regions=None):
        from uuid import uuid4

        name = uuid4().hex[:8]
        user = User(
            name=name,
            email=name + "@example.com",
            phone="+923001234567",
            password_hash=hasher.hash("StrongPass123!"),
            role=role,
            city=city,
            verified=True,
            approval="approved" if approved else "pending",
            regions=regions or [city],
            profile={
                "subjects": ["Physics", "Mathematics"],
                "days": ["Mon", "Tue", "Wed", "Thu", "Fri"],
                "education": "MPhil",
                "experience": 5,
                "fee_min": 10000,
                "fee_max": 50000,
                "areas": ["DHA Phase 5"],
            },
        )
        db.add(user)
        db.flush()
        token = uuid4().hex
        db.add(
            Session(
                user_id=user.id,
                token_hash=digest(token),
                expires_at=now() + timedelta(hours=1),
            )
        )
        db.commit()
        return user, token

    return make


def login_as(client, token):
    client.cookies.set("tc_session", token)
