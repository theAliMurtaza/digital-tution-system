from datetime import timedelta
from pathlib import Path
from sqlalchemy import select
from .models import *
from .security import hasher
from .config import settings
from .services import commission_amount, notify

DEMO_PASSWORD = "DemoPass!2026"
DEMO_MFA_SECRET = "JBSWY3DPEHPK3PXP"


def seed(db):
    if settings.environment != "development":
        raise RuntimeError("Demo seeding is development-only")
    if db.scalar(select(User).limit(1)):
        return
    hashed = hasher.hash(DEMO_PASSWORD)

    def user(name, email, role, city="Lahore", **kwargs):
        row = User(
            name=name,
            email=email,
            role=role,
            city=city,
            phone="+923001234567",
            password_hash=hashed,
            verified=True,
            approval="approved",
            **kwargs,
        )
        db.add(row)
        db.flush()
        return row

    admin = user(
        "Ayesha Khan",
        "admin@tutorconnect.pk",
        "admin",
        regions=["Lahore", "Islamabad"],
        mfa_secret=DEMO_MFA_SECRET,
        mfa_enabled=True,
    )
    user(
        "Sara Malik",
        "coordinator@tutorconnect.pk",
        "coordinator",
        regions=["Lahore"],
        mfa_secret=DEMO_MFA_SECRET,
        mfa_enabled=True,
    )
    user(
        "Usman Ali",
        "finance@tutorconnect.pk",
        "finance",
        regions=["Lahore", "Islamabad"],
        mfa_secret=DEMO_MFA_SECRET,
        mfa_enabled=True,
    )
    user(
        "Nadia Ahmed",
        "verification@tutorconnect.pk",
        "verification",
        regions=["Lahore", "Islamabad"],
        mfa_secret=DEMO_MFA_SECRET,
        mfa_enabled=True,
    )
    parent = user("Sadaf Kamran", "parent@tutorconnect.pk", "parent")
    parent2 = user("Farooq Ahmed", "parent2@tutorconnect.pk", "parent", "Islamabad")
    tutors = []
    for name, email, city, education, subjects, experience in [
        (
            "Ahmed Hassan",
            "tutor@tutorconnect.pk",
            "Lahore",
            "MPhil Physics · NUST",
            ["Physics", "Mathematics"],
            6,
        ),
        (
            "Dr. Fatima Zahra",
            "fatima@tutorconnect.pk",
            "Islamabad",
            "MBBS · KEMU",
            ["Biology", "Chemistry"],
            5,
        ),
        (
            "Bilal Ahmed",
            "bilal@tutorconnect.pk",
            "Lahore",
            "MS Chemistry · LUMS",
            ["Chemistry", "Physics"],
            7,
        ),
        (
            "Zainab Raza",
            "zainab@tutorconnect.pk",
            "Islamabad",
            "MA English · QAU",
            ["English", "Mathematics"],
            4,
        ),
    ]:
        tutor = user(
            name,
            email,
            "tutor",
            city,
            profile={
                "education": education,
                "subjects": subjects,
                "curricula": ["O-Level", "IGCSE", "FSc"],
                "experience": experience,
                "bio": "Patient, structured teaching with a focus on understanding, confidence and consistent progress.",
                "languages": ["English", "Urdu"],
                "areas": [
                    "DHA Phase 5",
                    "Gulberg III",
                    "Sector F-7/2",
                    "Bahria Phase 4",
                ],
                "days": ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
                "schedule": "4:00 PM – 8:30 PM",
                "fee_min": 20000,
                "fee_max": 50000,
                "radius": 10,
                "mode": "Home tuition",
                "messaging": False,
                "language": "English",
            },
        )
        tutors.append(tutor)
        for kind in ["identity", "qualification"]:
            doc = Document(
                owner_id=tutor.id,
                kind=kind,
                filename="fictional-demo-" + kind + ".pdf",
                storage_key="demo-" + tutor.id + "-" + kind,
                mime="application/pdf",
                scan_status="development_unscanned",
                status="approved",
                reason="Fictional seeded evidence; not a real identity document",
            )
            db.add(doc)
    pending = user(
        "Hamza Tariq",
        "pending@tutorconnect.pk",
        "tutor",
        profile={
            "subjects": ["Physics"],
            "education": "MPhil Physics",
            "experience": 3,
        },
    )
    pending.approval = "pending"
    db.add(
        Student(
            parent_id=parent.id,
            name="Zainab T.",
            grade="Grade 10",
            curriculum="O-Level",
            needs="Build confidence with physics concepts and past papers.",
        )
    )
    db.add(
        Student(
            parent_id=parent.id,
            name="Saad F.",
            grade="Grade 9",
            curriculum="IGCSE",
            needs="Structured revision and weekly practice.",
        )
    )
    specs = [
        (
            "Physics & Mathematics",
            "Lahore",
            "DHA Phase 5",
            "O-Level",
            ["Physics", "Mathematics"],
            35000,
            "5:00 PM – 6:30 PM",
        ),
        (
            "Biology & Chemistry",
            "Islamabad",
            "Sector F-7/2",
            "FSc",
            ["Biology", "Chemistry"],
            28000,
            "5:00 PM – 7:00 PM",
        ),
        (
            "Mathematics & Mechanics",
            "Lahore",
            "Gulberg III",
            "A-Level",
            ["Mathematics", "Physics"],
            42000,
            "4:00 PM – 6:00 PM",
        ),
        (
            "IGCSE Chemistry",
            "Islamabad",
            "Bahria Phase 4",
            "IGCSE",
            ["Chemistry"],
            32000,
            "7:00 PM – 8:30 PM",
        ),
        (
            "O-Level English",
            "Islamabad",
            "Sector F-7/2",
            "O-Level",
            ["English"],
            30000,
            "5:00 PM – 6:00 PM",
        ),
        (
            "Matric Science",
            "Lahore",
            "Johar Town",
            "Matric",
            ["Physics", "Chemistry"],
            22000,
            "6:00 PM – 7:00 PM",
        ),
        (
            "O-Level Physics",
            "Lahore",
            "Model Town",
            "O-Level",
            ["Physics"],
            34000,
            "4:00 PM – 5:00 PM",
        ),
        (
            "FSc Mathematics",
            "Lahore",
            "DHA Phase 5",
            "FSc",
            ["Mathematics"],
            27000,
            "6:00 PM – 7:00 PM",
        ),
    ]
    listings = []
    for i, (title, city, area, curriculum, subjects, fee, schedule) in enumerate(specs):
        listing = Listing(
            parent_id=parent.id if city == "Lahore" else parent2.id,
            title=title,
            city=city,
            area=area,
            private_address="Fictional demo address, never public",
            grade="Grade 10" if curriculum in ["O-Level", "IGCSE"] else "Class 12",
            curriculum=curriculum,
            subjects=subjects,
            fee_paisa=fee * 100,
            schedule=schedule,
            days=["Mon", "Tue", "Wed", "Thu", "Fri"],
            requirements="Relevant university qualification and experience teaching this curriculum. A patient, punctual approach with weekly practice.",
            status="review" if i == 7 else "open",
        )
        db.add(listing)
        db.flush()
        listings.append(listing)
    for i, status in [
        (3, "submitted"),
        (4, "shortlisted"),
        (5, "rejected"),
        (6, "demo"),
    ]:
        app = Application(
            listing_id=listings[i].id,
            tutor_id=tutors[0].id,
            status=status,
            note="I can support this student with focused weekly practice.",
            feedback="Another candidate was selected." if status == "rejected" else "",
        )
        db.add(app)
        db.flush()
        if status == "demo":
            db.add(
                Demo(
                    application_id=app.id,
                    tutor_id=tutors[0].id,
                    parent_id=parent.id,
                    starts_at=(now() + timedelta(days=1)).replace(
                        hour=12, minute=0, second=0, microsecond=0
                    ),
                    duration=60,
                    notes="Two-day demo; coordinator will confirm the second session.",
                )
            )
    # Three fictional active assignments, separate from open opportunities.
    for i, (title, fee, area, days, schedule) in enumerate(
        [
            (
                "Zainab T. · O-Level",
                35000,
                "DHA Phase 5",
                ["Mon", "Tue", "Wed", "Thu", "Fri"],
                "5:00 PM – 6:30 PM",
            ),
            (
                "Saad F. · IGCSE",
                32000,
                "Gulberg III",
                ["Mon", "Wed", "Fri", "Sat"],
                "7:00 PM – 8:30 PM",
            ),
            (
                "Ayesha K. · FSc",
                28000,
                "Model Town",
                ["Tue", "Thu", "Sat"],
                "4:00 PM – 5:30 PM",
            ),
        ]
    ):
        listing = Listing(
            parent_id=parent.id,
            title=["O-Level Physics & Mathematics", "IGCSE Chemistry", "FSc Biology"][
                i
            ],
            city="Lahore",
            area=area,
            private_address="Fictional protected address",
            grade="Grade 10",
            curriculum=["O-Level", "IGCSE", "FSc"][i],
            subjects=[["Physics", "Mathematics"], ["Chemistry"], ["Biology"]][i],
            fee_paisa=fee * 100,
            schedule=schedule,
            days=days,
            status="filled",
        )
        db.add(listing)
        db.flush()
        app = Application(
            listing_id=listing.id, tutor_id=tutors[0].id, status="accepted"
        )
        db.add(app)
        db.flush()
        assignment = Assignment(
            listing_id=listing.id,
            application_id=app.id,
            tutor_id=tutors[0].id,
            parent_id=parent.id,
            status="active",
            fee_paisa=fee * 100,
            rate_bps=5000,
            policy_version="2026-12-v1",
            tutor_accepted=True,
            parent_confirmed=True,
            contact_authorized=False,
            start_date=now() - timedelta(days=15 + i * 10),
            occupied_slot=listing.id,
        )
        db.add(assignment)
        db.flush()
        amount = commission_amount(fee * 100, 5000)
        commission = Commission(
            assignment_id=assignment.id,
            amount_paisa=amount,
            balance_paisa=amount,
            due_at=now() + timedelta(days=5 - i),
            status="due",
        )
        db.add(commission)
        db.flush()
        db.add(
            LedgerEntry(
                commission_id=commission.id,
                amount_paisa=amount,
                kind="charge",
                actor_id=admin.id,
                reason="Fictional demo placement",
            )
        )
    for kind, values in {
        "cities": ["Lahore", "Islamabad"],
        "areas": [
            "DHA Phase 5",
            "Johar Town",
            "Gulberg III",
            "Model Town",
            "Sector F-7/2",
            "Bahria Phase 4",
        ],
        "subjects": ["Physics", "Mathematics", "Chemistry", "Biology", "English"],
        "curricula": ["O-Level", "A-Level", "IGCSE", "FSc", "Matric"],
        "grades": ["Grade 9", "Grade 10", "Class 11", "Class 12"],
        "modes": ["Home tuition", "Online"],
    }.items():
        for value in values:
            db.add(Catalog(kind=kind, value=value))
    db.add(
        Policy(
            version="2026-12-v1",
            rate_bps=5000,
            due_days=7,
            payment_instructions="DEMO: No real payment account is configured. Contact your coordinator for verified agency payment instructions. Never share a PIN or OTP.",
        )
    )
    notify(
        db,
        tutors[0].id,
        "Welcome to your tutor workspace",
        "Keep your availability current to receive suitable opportunities.",
        "/portal/profile",
    )
    notify(
        db,
        parent.id,
        "Your learning journey starts here",
        "Your requests, shortlist and placements are all in one place.",
        "/portal/requests",
    )
    db.add(
        AuditEvent(
            actor_id=admin.id,
            action="demo.seeded",
            entity_id=admin.id,
            city="Lahore",
            reason="Fictional development dataset",
        )
    )
    db.commit()


if __name__ == "__main__":
    from .db import Base, engine, SessionLocal

    Base.metadata.create_all(engine)
    with SessionLocal() as db:
        seed(db)
    print("Development demo data is ready.")
