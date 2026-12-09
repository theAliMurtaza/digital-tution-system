"""Follow-up and verified feedback."""

from alembic import op
from app.models import FollowUp, Feedback

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None


def upgrade():
    FollowUp.__table__.create(op.get_bind(), checkfirst=True)
    Feedback.__table__.create(op.get_bind(), checkfirst=True)


def downgrade():
    raise RuntimeError("Destructive downgrade is disabled.")
