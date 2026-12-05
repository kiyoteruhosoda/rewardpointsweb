"""reward event looks: one visitor per month

The looks of event cards became one visitor per month (task #1153, ADR-0066). The New Year
treasure ship (``takarabune``) was dropped as too close to Christmas; cards made with it in the
short time it was offered are moved to January's kite (``tako``). The column is a plain string,
so the new values need no change to the table.

Revision ID: reward_event_look_monthly
Revises: reward_event_look
Create Date: 2026-12-05

"""

from __future__ import annotations

from alembic import op

# revision identifiers, used by Alembic.
revision = "reward_event_look_monthly"
down_revision = "reward_event_look"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("UPDATE reward_events SET look = 'tako' WHERE look = 'takarabune'")


def downgrade() -> None:
    # The treasure ship is gone from the application; kite cards stay kite cards
    pass
