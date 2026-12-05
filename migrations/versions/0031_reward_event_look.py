"""reward event look (how an event card is drawn)

Adds ``look`` to ``reward_events`` (task #1153): ``stickers`` (the numbered sticker slots of
ADR-0042) or ``santa`` (Santa comes one step closer with every sticker and delivers a present
when the slots are full). Existing events become ``stickers`` and look the same as before.

The definitions' source of truth is ``bounded_contexts/reward_points/infrastructure/reward_points_models.py``.

Revision ID: reward_event_look
Revises: pet_cares
Create Date: 2026-12-05

"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision = "reward_event_look"
down_revision = "pet_cares"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "reward_events",
        sa.Column("look", sa.String(16), nullable=False, server_default="stickers"),
    )


def downgrade() -> None:
    op.drop_column("reward_events", "look")
