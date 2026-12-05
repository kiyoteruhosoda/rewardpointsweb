"""SQLAlchemy models of the reward_points context.

Imported from ``migrations/env.py`` so that Alembic can see them.
Roles are stored without a DB-native ENUM, using ``native_enum=False`` (VARCHAR with a
CHECK constraint) (see the DB modeling section of CLAUDE.md).

``point_transactions`` is append-only (ADR-0010). It has no ``updated_at`` so the schema
itself shows that updates are not expected. Input mistakes are expressed with two rows:
``reversal_of_id`` (reversal) and ``corrects_id`` (the corrected restatement)
(ADR-0022).
"""

from __future__ import annotations

from datetime import date

import sqlalchemy as sa
from sqlalchemy.orm import Mapped, mapped_column

from shared.infrastructure.models.base import BigIntPk, utcnow
from shared.kernel.database.db import Base

FAMILY_ROLE = sa.Enum("owner", "parent", "child", "display", name="family_role", native_enum=False)
PET_SPECIES = sa.Enum("cat", "rabbit", "bird", "dragon", name="pet_species", native_enum=False)
PET_CARE_KIND = sa.Enum("feed", "pat", "play", "bath", name="pet_care_kind", native_enum=False)


class FamilyModel(Base):
    __tablename__ = "families"

    id: Mapped[int] = mapped_column(BigIntPk, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(sa.String(100), nullable=False)
    # Rules agreed in the family (ADR-0027). NULL if unwritten (never an empty string)
    rules: Mapped[str | None] = mapped_column(sa.Text(), nullable=True)
    created_at = mapped_column(sa.DateTime(), nullable=False, default=utcnow)
    updated_at = mapped_column(sa.DateTime(), nullable=False, default=utcnow, onupdate=utcnow)


class FamilyMembershipModel(Base):
    __tablename__ = "family_memberships"
    __table_args__ = (
        # One membership per account within a Family (ADR-0009).
        # account_id may be NULL (a child just created by a parent is not linked yet).
        # NULLs do not collide, so any number of unlinked members can coexist.
        sa.UniqueConstraint("family_id", "account_id", name="uq_family_memberships_family_account"),
    )

    id: Mapped[int] = mapped_column(BigIntPk, primary_key=True, autoincrement=True)
    family_id: Mapped[int] = mapped_column(
        BigIntPk, sa.ForeignKey("families.id", ondelete="CASCADE"), nullable=False, index=True
    )
    # Keep the membership and ledger even if the account is deleted (only the login link goes)
    account_id: Mapped[int | None] = mapped_column(
        BigIntPk, sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    role: Mapped[str] = mapped_column(FAMILY_ROLE, nullable=False)
    display_name: Mapped[str] = mapped_column(sa.String(100), nullable=False)
    # When a parent member requested independence (ADR-0014). Established on the child's approval.
    # Always NULL unless role = child.
    independence_proposed_at = mapped_column(sa.DateTime(), nullable=True)
    # Sort order chosen by the family (smaller first). Effective only within the same role
    display_order: Mapped[int] = mapped_column(sa.Integer(), nullable=False, default=0, server_default="0")
    created_at = mapped_column(sa.DateTime(), nullable=False, default=utcnow)
    updated_at = mapped_column(sa.DateTime(), nullable=False, default=utcnow, onupdate=utcnow)


class PointLedgerModel(Base):
    __tablename__ = "point_ledgers"

    id: Mapped[int] = mapped_column(BigIntPk, primary_key=True, autoincrement=True)
    family_id: Mapped[int] = mapped_column(
        BigIntPk, sa.ForeignKey("families.id", ondelete="CASCADE"), nullable=False, index=True
    )
    # One-to-one with a role = child membership (ADR-0009)
    membership_id: Mapped[int] = mapped_column(
        BigIntPk,
        sa.ForeignKey("family_memberships.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
    )
    created_at = mapped_column(sa.DateTime(), nullable=False, default=utcnow)


class PointTransactionModel(Base):
    __tablename__ = "point_transactions"
    __table_args__ = (
        # A double tap on the submit button must not register twice (ADR-0010)
        sa.UniqueConstraint("ledger_id", "idempotency_key", name="uq_point_transactions_idempotency"),
        # Prevent reversing the same record twice with a DB constraint
        sa.UniqueConstraint("reversal_of_id", name="uq_point_transactions_reversal_of"),
        # Do not let the same record be restated twice. A correction always comes with a
        # reversal so the UNIQUE above already stops it, but the table itself keeps it 1:1
        sa.UniqueConstraint("corrects_id", name="uq_point_transactions_corrects"),
        sa.CheckConstraint("amount <> 0", name="ck_point_transactions_amount_nonzero"),
        sa.Index("ix_point_transactions_ledger_occurred", "ledger_id", "occurred_at", "id"),
    )

    id: Mapped[int] = mapped_column(BigIntPk, primary_key=True, autoincrement=True)
    ledger_id: Mapped[int] = mapped_column(
        BigIntPk, sa.ForeignKey("point_ledgers.id", ondelete="CASCADE"), nullable=False
    )
    # Signed. Additions are positive, spending negative
    amount: Mapped[int] = mapped_column(sa.Integer(), nullable=False)
    reason: Mapped[str] = mapped_column(sa.String(255), nullable=False)
    # Keep records even if the acting member leaves the family (history belongs to the ledger)
    granted_by_membership_id: Mapped[int | None] = mapped_column(
        BigIntPk, sa.ForeignKey("family_memberships.id", ondelete="SET NULL"), nullable=True
    )
    # The event time (can be entered retroactively) differs from the record creation time
    occurred_at = mapped_column(sa.DateTime(), nullable=False)
    created_at = mapped_column(sa.DateTime(), nullable=False, default=utcnow)
    reversal_of_id: Mapped[int | None] = mapped_column(BigIntPk, sa.ForeignKey("point_transactions.id"), nullable=True)
    # For a corrected row, the ID of the row it restates (ADR-0022). ON DELETE SET NULL so
    # deleting a whole ledger (independence; ADR-0014) is not refused due to deletion order.
    corrects_id: Mapped[int | None] = mapped_column(
        BigIntPk, sa.ForeignKey("point_transactions.id", ondelete="SET NULL"), nullable=True
    )
    idempotency_key: Mapped[str] = mapped_column(sa.String(64), nullable=False)


class DailyBonusModel(Base):
    """An arrangement to add to a ledger daily (ADR-0024).

    One per ledger. Deleted along with the ledger (family dissolution, member removal,
    independence). The last granted day is kept in ``granted_through``, so days when the
    app was down are caught up in bulk the next time it runs.
    """

    __tablename__ = "daily_bonuses"
    __table_args__ = (
        # A setting that decreases daily is not a "bonus" (spending is recorded by hand)
        sa.CheckConstraint("amount > 0", name="ck_daily_bonuses_amount_positive"),
    )

    id: Mapped[int] = mapped_column(BigIntPk, primary_key=True, autoincrement=True)
    ledger_id: Mapped[int] = mapped_column(
        BigIntPk,
        sa.ForeignKey("point_ledgers.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
    )
    amount: Mapped[int] = mapped_column(sa.Integer(), nullable=False)
    reason: Mapped[str] = mapped_column(sa.String(255), nullable=False)
    # First day to grant (the day after it was set). Never goes back before this
    starts_on: Mapped[date] = mapped_column(sa.Date(), nullable=False)
    # Last day granted. NULL if not a single day has been granted yet
    granted_through: Mapped[date | None] = mapped_column(sa.Date(), nullable=True)
    created_at = mapped_column(sa.DateTime(), nullable=False, default=utcnow)
    updated_at = mapped_column(sa.DateTime(), nullable=False, default=utcnow, onupdate=utcnow)


class RewardEventModel(Base):
    """Effort card (ADR-0042).

    Any number per ledger. Deleted along with the ledger (family dissolution, member
    removal, independence). Once the slots are filled it holds ``completed_at`` and the row
    added to the ledger.
    """

    __tablename__ = "reward_events"
    __table_args__ = (
        sa.CheckConstraint("reward_points > 0", name="ck_reward_events_reward_positive"),
        sa.CheckConstraint("goal_count >= 1", name="ck_reward_events_goal_count_positive"),
    )

    id: Mapped[int] = mapped_column(BigIntPk, primary_key=True, autoincrement=True)
    ledger_id: Mapped[int] = mapped_column(
        BigIntPk, sa.ForeignKey("point_ledgers.id", ondelete="CASCADE"), nullable=False, index=True
    )
    title: Mapped[str] = mapped_column(sa.String(100), nullable=False)
    reward_points: Mapped[int] = mapped_column(sa.Integer(), nullable=False)
    goal_count: Mapped[int] = mapped_column(sa.Integer(), nullable=False)
    # Completed if filled by the end of this day (counted by the family's day boundary). NULL if none
    deadline: Mapped[date | None] = mapped_column(sa.Date(), nullable=True)
    # How the card is drawn (EventLook value, task #1153). Does not affect sticking
    look: Mapped[str] = mapped_column(sa.String(16), nullable=False, default="stickers", server_default="stickers")
    completed_at = mapped_column(sa.DateTime(), nullable=True)
    # Ledger row added on completion. SET NULL because independence deletes ledger rows first
    awarded_transaction_id: Mapped[int | None] = mapped_column(
        BigIntPk, sa.ForeignKey("point_transactions.id", ondelete="SET NULL"), nullable=True
    )
    created_at = mapped_column(sa.DateTime(), nullable=False, default=utcnow)


class RewardEventStickerModel(Base):
    """One sticker stuck on an event (ADR-0042).

    ``number`` is a sequence number starting at 1. The same number cannot be stuck twice,
    so the same tap arriving twice results in only one sticker.
    """

    __tablename__ = "reward_event_stickers"
    __table_args__ = (
        sa.UniqueConstraint("event_id", "number", name="uq_reward_event_stickers_number"),
        sa.CheckConstraint("number >= 1", name="ck_reward_event_stickers_number_positive"),
    )

    id: Mapped[int] = mapped_column(BigIntPk, primary_key=True, autoincrement=True)
    event_id: Mapped[int] = mapped_column(
        BigIntPk, sa.ForeignKey("reward_events.id", ondelete="CASCADE"), nullable=False
    )
    number: Mapped[int] = mapped_column(sa.Integer(), nullable=False)
    stuck_at = mapped_column(sa.DateTime(), nullable=False)
    # Keep the sticker even if the member who stuck it leaves the family
    stuck_by_membership_id: Mapped[int | None] = mapped_column(
        BigIntPk, sa.ForeignKey("family_memberships.id", ondelete="SET NULL"), nullable=True
    )


class GachaModel(Base):
    """A gacha machine on a child ledger (ADR-0060). Deleted along with the ledger."""

    __tablename__ = "gachas"
    __table_args__ = (sa.CheckConstraint("price > 0", name="ck_gachas_price_positive"),)

    id: Mapped[int] = mapped_column(BigIntPk, primary_key=True, autoincrement=True)
    ledger_id: Mapped[int] = mapped_column(
        BigIntPk, sa.ForeignKey("point_ledgers.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(sa.String(50), nullable=False)
    price: Mapped[int] = mapped_column(sa.Integer(), nullable=False)
    created_at = mapped_column(sa.DateTime(), nullable=False, default=utcnow)
    updated_at = mapped_column(sa.DateTime(), nullable=False, default=utcnow, onupdate=utcnow)


class GachaPrizeModel(Base):
    """One prize of a machine (ADR-0060). ``position`` is the display order starting at 0."""

    __tablename__ = "gacha_prizes"
    __table_args__ = (
        sa.UniqueConstraint("gacha_id", "position", name="uq_gacha_prizes_position"),
        sa.CheckConstraint("weight >= 1", name="ck_gacha_prizes_weight_positive"),
    )

    id: Mapped[int] = mapped_column(BigIntPk, primary_key=True, autoincrement=True)
    gacha_id: Mapped[int] = mapped_column(BigIntPk, sa.ForeignKey("gachas.id", ondelete="CASCADE"), nullable=False)
    position: Mapped[int] = mapped_column(sa.Integer(), nullable=False)
    name: Mapped[str] = mapped_column(sa.String(50), nullable=False)
    weight: Mapped[int] = mapped_column(sa.Integer(), nullable=False)
    is_miss: Mapped[bool] = mapped_column(sa.Boolean(), nullable=False, default=False)


class GachaDrawModel(Base):
    """One draw and what it won (ADR-0060).

    Names and price are copied from the machine at draw time, so the machine may be edited or
    deleted afterwards (``gacha_id`` becomes NULL). ``UNIQUE (ledger_id, idempotency_key)``
    keeps a resent press from drawing twice.
    """

    __tablename__ = "gacha_draws"
    __table_args__ = (
        sa.UniqueConstraint("ledger_id", "idempotency_key", name="uq_gacha_draws_idempotency"),
        sa.UniqueConstraint("transaction_id", name="uq_gacha_draws_transaction"),
        sa.CheckConstraint("price > 0", name="ck_gacha_draws_price_positive"),
        sa.Index("ix_gacha_draws_ledger_drawn", "ledger_id", "drawn_at", "id"),
    )

    id: Mapped[int] = mapped_column(BigIntPk, primary_key=True, autoincrement=True)
    ledger_id: Mapped[int] = mapped_column(
        BigIntPk, sa.ForeignKey("point_ledgers.id", ondelete="CASCADE"), nullable=False
    )
    gacha_id: Mapped[int | None] = mapped_column(
        BigIntPk, sa.ForeignKey("gachas.id", ondelete="SET NULL"), nullable=True
    )
    gacha_name: Mapped[str] = mapped_column(sa.String(50), nullable=False)
    prize_name: Mapped[str] = mapped_column(sa.String(50), nullable=False)
    is_miss: Mapped[bool] = mapped_column(sa.Boolean(), nullable=False)
    price: Mapped[int] = mapped_column(sa.Integer(), nullable=False)
    # The key the client sent for the press (the ledger row uses it split by step)
    idempotency_key: Mapped[str] = mapped_column(sa.String(64), nullable=False)
    # Ledger row that paid for it. SET NULL because independence deletes ledger rows first
    transaction_id: Mapped[int | None] = mapped_column(
        BigIntPk, sa.ForeignKey("point_transactions.id", ondelete="SET NULL"), nullable=True
    )
    drawn_by_membership_id: Mapped[int | None] = mapped_column(
        BigIntPk, sa.ForeignKey("family_memberships.id", ondelete="SET NULL"), nullable=True
    )
    drawn_at = mapped_column(sa.DateTime(), nullable=False)
    handed_over_at = mapped_column(sa.DateTime(), nullable=True)
    # The free extra draw of a bundle (task #1047). ``price`` still shows the machine's price
    is_bonus: Mapped[bool] = mapped_column(sa.Boolean(), nullable=False, default=False, server_default=sa.false())
    handed_over_by_membership_id: Mapped[int | None] = mapped_column(
        BigIntPk, sa.ForeignKey("family_memberships.id", ondelete="SET NULL"), nullable=True
    )


class PetModel(Base):
    """One pet raised on a child ledger (ADR-0061).

    The latest ``generation`` is the pet being raised now; earlier ones are already raised.
    Growth is not stored (it comes from the ledger, counting from ``created_at`` — the day the
    egg was handed over). No row means "an egg, not chosen yet".
    """

    __tablename__ = "pet_generations"
    __table_args__ = (
        sa.UniqueConstraint("ledger_id", "generation", name="uq_pet_generations_generation"),
        sa.CheckConstraint("generation >= 1", name="ck_pet_generations_generation_positive"),
    )

    id: Mapped[int] = mapped_column(BigIntPk, primary_key=True, autoincrement=True)
    ledger_id: Mapped[int] = mapped_column(
        BigIntPk, sa.ForeignKey("point_ledgers.id", ondelete="CASCADE"), nullable=False
    )
    generation: Mapped[int] = mapped_column(sa.Integer(), nullable=False)
    species: Mapped[str] = mapped_column(PET_SPECIES, nullable=False)
    created_at = mapped_column(sa.DateTime(), nullable=False, default=utcnow)
    updated_at = mapped_column(sa.DateTime(), nullable=False, default=utcnow, onupdate=utcnow)


class PetCareModel(Base):
    """One care given to a hatched pet (ADR-0061, task #1128).

    Care is free and does not touch growth; the mood and the friendship are worked out from
    these rows. They go with the pet.
    """

    __tablename__ = "pet_cares"
    __table_args__ = (sa.Index("ix_pet_cares_pet_cared", "pet_id", "cared_at"),)

    id: Mapped[int] = mapped_column(BigIntPk, primary_key=True, autoincrement=True)
    pet_id: Mapped[int] = mapped_column(
        BigIntPk, sa.ForeignKey("pet_generations.id", ondelete="CASCADE"), nullable=False
    )
    kind: Mapped[str] = mapped_column(PET_CARE_KIND, nullable=False)
    cared_at = mapped_column(sa.DateTime(), nullable=False)
    # The day under the family's day boundary; friendship counts distinct days
    care_day: Mapped[date] = mapped_column(sa.Date(), nullable=False)
    cared_by_membership_id: Mapped[int | None] = mapped_column(
        BigIntPk, sa.ForeignKey("family_memberships.id", ondelete="SET NULL"), nullable=True
    )


class FamilyInvitationModel(Base):
    __tablename__ = "family_invitations"

    id: Mapped[int] = mapped_column(BigIntPk, primary_key=True, autoincrement=True)
    family_id: Mapped[int] = mapped_column(
        BigIntPk, sa.ForeignKey("families.id", ondelete="CASCADE"), nullable=False, index=True
    )
    # Plaintext is not stored (returned only once at issuance)
    code_hash: Mapped[str] = mapped_column(sa.String(64), unique=True, nullable=False)
    role: Mapped[str] = mapped_column(FAMILY_ROLE, nullable=False)
    # For role = child invitations, points at the member a parent created beforehand
    target_membership_id: Mapped[int | None] = mapped_column(
        BigIntPk, sa.ForeignKey("family_memberships.id", ondelete="CASCADE"), nullable=True
    )
    expires_at = mapped_column(sa.DateTime(), nullable=False)
    used_at = mapped_column(sa.DateTime(), nullable=True)
    created_at = mapped_column(sa.DateTime(), nullable=False, default=utcnow)


__all__ = [
    "FAMILY_ROLE",
    "PET_CARE_KIND",
    "PET_SPECIES",
    "DailyBonusModel",
    "FamilyInvitationModel",
    "FamilyMembershipModel",
    "FamilyModel",
    "GachaDrawModel",
    "GachaModel",
    "GachaPrizeModel",
    "PetCareModel",
    "PetModel",
    "PointLedgerModel",
    "PointTransactionModel",
    "RewardEventModel",
    "RewardEventStickerModel",
]
