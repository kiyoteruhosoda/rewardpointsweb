"""Wiring for ``Depends()``.

Building concrete repositories and injecting them into use cases is this layer's job
(wiring happens at the outermost layer). Router bodies only "call a use case once".
"""

from __future__ import annotations

import logging
from datetime import UTC, timedelta
from typing import Annotated
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import Depends
from sqlalchemy.orm import Session

from bounded_contexts.reward_points.application.family_access_resolver import FamilyAccessResolver
from bounded_contexts.reward_points.application.family_archive_writer import FamilyArchiveWriter
from bounded_contexts.reward_points.application.family_overview_builder import FamilyOverviewBuilder
from bounded_contexts.reward_points.application.invitation_binder import InvitationBinder
from bounded_contexts.reward_points.application.pet_reader import PetReader
from bounded_contexts.reward_points.application.use_cases.accept_invitation import AcceptInvitationUseCase
from bounded_contexts.reward_points.application.use_cases.add_child_membership import (
    AddChildMembershipUseCase,
)
from bounded_contexts.reward_points.application.use_cases.approve_independence import (
    ApproveIndependenceUseCase,
)
from bounded_contexts.reward_points.application.use_cases.configure_daily_bonus import (
    ConfigureDailyBonusUseCase,
    StopDailyBonusUseCase,
)
from bounded_contexts.reward_points.application.use_cases.correct_point_transaction import (
    CorrectPointTransactionUseCase,
)
from bounded_contexts.reward_points.application.use_cases.create_family import CreateFamilyUseCase
from bounded_contexts.reward_points.application.use_cases.dissolve_family import DissolveFamilyUseCase
from bounded_contexts.reward_points.application.use_cases.edit_family_rules import EditFamilyRulesUseCase
from bounded_contexts.reward_points.application.use_cases.ensure_user_can_be_deleted import (
    EnsureUserCanBeDeletedUseCase,
)
from bounded_contexts.reward_points.application.use_cases.export_family import ExportFamilyUseCase
from bounded_contexts.reward_points.application.use_cases.import_family import ImportFamilyUseCase
from bounded_contexts.reward_points.application.use_cases.issue_invitation import IssueInvitationUseCase
from bounded_contexts.reward_points.application.use_cases.leave_family import LeaveFamilyUseCase
from bounded_contexts.reward_points.application.use_cases.list_families import ListFamiliesUseCase
from bounded_contexts.reward_points.application.use_cases.list_invitations import ListInvitationsUseCase
from bounded_contexts.reward_points.application.use_cases.manage_displays import DisplayRoster
from bounded_contexts.reward_points.application.use_cases.manage_reward_events import (
    ChangeRewardEventDeadlineUseCase,
    CreateRewardEventUseCase,
    DeleteRewardEventUseCase,
    PeelRewardEventStickerUseCase,
    StickRewardEventStickerUseCase,
    ViewRewardEventUseCase,
    ViewRewardEventsUseCase,
)
from bounded_contexts.reward_points.application.use_cases.propose_independence import (
    ProposeIndependenceUseCase,
    RevokeIndependenceProposalUseCase,
)
from bounded_contexts.reward_points.application.use_cases.record_point_transaction import (
    RecordPointTransactionUseCase,
)
from bounded_contexts.reward_points.application.use_cases.redeem_invitation import RedeemInvitationUseCase
from bounded_contexts.reward_points.application.use_cases.remove_membership import RemoveMembershipUseCase
from bounded_contexts.reward_points.application.use_cases.rename_family import RenameFamilyUseCase
from bounded_contexts.reward_points.application.use_cases.reorder_members import ReorderMembersUseCase
from bounded_contexts.reward_points.application.use_cases.reset_child_password import (
    ResetChildPasswordUseCase,
)
from bounded_contexts.reward_points.application.use_cases.reverse_point_transaction import (
    ReversePointTransactionUseCase,
)
from bounded_contexts.reward_points.application.use_cases.revoke_invitation import RevokeInvitationUseCase
from bounded_contexts.reward_points.application.use_cases.suggest_transaction_reasons import (
    SuggestTransactionReasonsUseCase,
)
from bounded_contexts.reward_points.application.use_cases.view_family import ViewFamilyUseCase
from bounded_contexts.reward_points.application.use_cases.view_point_ledger import ViewPointLedgerUseCase
from bounded_contexts.reward_points.domain.services.day_boundary import DayBoundary
from bounded_contexts.reward_points.infrastructure.sql_account_directory import (
    SqlAccountDirectory,
    SqlAccountProvisioning,
)
from bounded_contexts.reward_points.infrastructure.sql_daily_bonus_repository import (
    SqlDailyBonusRepository,
)
from bounded_contexts.reward_points.infrastructure.sql_family_invitation_repository import (
    SqlFamilyInvitationRepository,
)
from bounded_contexts.reward_points.infrastructure.sql_family_membership_repository import (
    SqlFamilyMembershipRepository,
)
from bounded_contexts.reward_points.infrastructure.sql_family_repository import SqlFamilyRepository
from bounded_contexts.reward_points.infrastructure.sql_pet_care_repository import SqlPetCareRepository
from bounded_contexts.reward_points.infrastructure.sql_pet_repository import SqlPetRepository
from bounded_contexts.reward_points.infrastructure.sql_point_ledger_repository import (
    SqlPointLedgerRepository,
)
from bounded_contexts.reward_points.infrastructure.sql_point_transaction_repository import (
    SqlPointTransactionRepository,
)
from bounded_contexts.reward_points.infrastructure.sql_reward_event_repository import (
    SqlRewardEventRepository,
)
from shared.kernel.database.session import get_db
from shared.kernel.settings.settings import settings

logger = logging.getLogger(__name__)

DbDep = Annotated[Session, Depends(get_db)]


def resolve_day_boundary() -> DayBoundary:
    """Split days by the configured time zone (ADR-0024).

    An unreadable zone name (typo, or no tzdata in the OS) does not stop startup. Fall
    back to UTC and log one line — the day boundary may be off by a day, but that is
    easier to fix than the bonus stopping.
    """
    name = settings.daily_bonus_time_zone
    try:
        return DayBoundary(ZoneInfo(name))
    except (ZoneInfoNotFoundError, ValueError):
        logger.warning("daily_bonus_time_zone_unknown", extra={"time_zone": name})
        return DayBoundary(UTC)


# --- Repositories ------------------------------------------------------------


def get_family_repository(db: DbDep) -> SqlFamilyRepository:
    return SqlFamilyRepository(db)


def get_membership_repository(db: DbDep) -> SqlFamilyMembershipRepository:
    return SqlFamilyMembershipRepository(db)


def get_ledger_repository(db: DbDep) -> SqlPointLedgerRepository:
    return SqlPointLedgerRepository(db)


def get_transaction_repository(db: DbDep) -> SqlPointTransactionRepository:
    return SqlPointTransactionRepository(db)


def get_invitation_repository(db: DbDep) -> SqlFamilyInvitationRepository:
    return SqlFamilyInvitationRepository(db)


def get_daily_bonus_repository(db: DbDep) -> SqlDailyBonusRepository:
    return SqlDailyBonusRepository(db)


def get_reward_event_repository(db: DbDep) -> SqlRewardEventRepository:
    return SqlRewardEventRepository(db)


def get_account_directory(db: DbDep) -> SqlAccountDirectory:
    return SqlAccountDirectory(db)


def get_account_provisioning(db: DbDep) -> SqlAccountProvisioning:
    return SqlAccountProvisioning(db)


FamilyRepoDep = Annotated[SqlFamilyRepository, Depends(get_family_repository)]
MembershipRepoDep = Annotated[SqlFamilyMembershipRepository, Depends(get_membership_repository)]
LedgerRepoDep = Annotated[SqlPointLedgerRepository, Depends(get_ledger_repository)]
TransactionRepoDep = Annotated[SqlPointTransactionRepository, Depends(get_transaction_repository)]
InvitationRepoDep = Annotated[SqlFamilyInvitationRepository, Depends(get_invitation_repository)]
DailyBonusRepoDep = Annotated[SqlDailyBonusRepository, Depends(get_daily_bonus_repository)]
RewardEventRepoDep = Annotated[SqlRewardEventRepository, Depends(get_reward_event_repository)]
DirectoryDep = Annotated[SqlAccountDirectory, Depends(get_account_directory)]
ProvisioningDep = Annotated[SqlAccountProvisioning, Depends(get_account_provisioning)]


# --- Assembled collaborators -------------------------------------------------


def get_access_resolver(memberships: MembershipRepoDep, ledgers: LedgerRepoDep) -> FamilyAccessResolver:
    return FamilyAccessResolver(memberships, ledgers)


AccessDep = Annotated[FamilyAccessResolver, Depends(get_access_resolver)]


def get_overview_builder(
    *,
    memberships: MembershipRepoDep,
    ledgers: LedgerRepoDep,
    transactions: TransactionRepoDep,
    bonuses: DailyBonusRepoDep,
    directory: DirectoryDep,
) -> FamilyOverviewBuilder:
    return FamilyOverviewBuilder(
        memberships=memberships,
        ledgers=ledgers,
        transactions=transactions,
        bonuses=bonuses,
        accounts=directory,
    )


OverviewDep = Annotated[FamilyOverviewBuilder, Depends(get_overview_builder)]


def get_archive_writer(
    *,
    families: FamilyRepoDep,
    memberships: MembershipRepoDep,
    ledgers: LedgerRepoDep,
    transactions: TransactionRepoDep,
    bonuses: DailyBonusRepoDep,
) -> FamilyArchiveWriter:
    return FamilyArchiveWriter(
        families=families,
        memberships=memberships,
        ledgers=ledgers,
        transactions=transactions,
        bonuses=bonuses,
    )


ArchiveWriterDep = Annotated[FamilyArchiveWriter, Depends(get_archive_writer)]


def get_invitation_binder(
    invitations: InvitationRepoDep,
    memberships: MembershipRepoDep,
    ledgers: LedgerRepoDep,
) -> InvitationBinder:
    return InvitationBinder(invitations, memberships, ledgers)


BinderDep = Annotated[InvitationBinder, Depends(get_invitation_binder)]


# --- Use cases ---------------------------------------------------------------


def get_list_families_use_case(families: FamilyRepoDep, memberships: MembershipRepoDep) -> ListFamiliesUseCase:
    return ListFamiliesUseCase(families, memberships)


def get_create_family_use_case(families: FamilyRepoDep, memberships: MembershipRepoDep) -> CreateFamilyUseCase:
    return CreateFamilyUseCase(families, memberships)


def get_view_family_use_case(access: AccessDep, families: FamilyRepoDep, overview: OverviewDep) -> ViewFamilyUseCase:
    return ViewFamilyUseCase(access, families, overview)


def get_rename_family_use_case(
    access: AccessDep, families: FamilyRepoDep, overview: OverviewDep
) -> RenameFamilyUseCase:
    return RenameFamilyUseCase(access, families, overview)


def get_edit_family_rules_use_case(
    access: AccessDep, families: FamilyRepoDep, overview: OverviewDep
) -> EditFamilyRulesUseCase:
    return EditFamilyRulesUseCase(access, families, overview)


def get_leave_family_use_case(access: AccessDep, memberships: MembershipRepoDep) -> LeaveFamilyUseCase:
    return LeaveFamilyUseCase(access, memberships)


def get_dissolve_family_use_case(
    access: AccessDep, families: FamilyRepoDep, memberships: MembershipRepoDep
) -> DissolveFamilyUseCase:
    return DissolveFamilyUseCase(access, families, memberships)


def get_export_family_use_case(access: AccessDep, writer: ArchiveWriterDep) -> ExportFamilyUseCase:
    return ExportFamilyUseCase(access, writer)


def get_import_family_use_case(
    *,
    families: FamilyRepoDep,
    memberships: MembershipRepoDep,
    ledgers: LedgerRepoDep,
    transactions: TransactionRepoDep,
    bonuses: DailyBonusRepoDep,
) -> ImportFamilyUseCase:
    return ImportFamilyUseCase(
        families=families,
        memberships=memberships,
        ledgers=ledgers,
        transactions=transactions,
        bonuses=bonuses,
    )


def get_propose_independence_use_case(access: AccessDep, memberships: MembershipRepoDep) -> ProposeIndependenceUseCase:
    return ProposeIndependenceUseCase(access, memberships)


def get_revoke_independence_use_case(
    access: AccessDep, memberships: MembershipRepoDep
) -> RevokeIndependenceProposalUseCase:
    return RevokeIndependenceProposalUseCase(access, memberships)


def get_approve_independence_use_case(
    *,
    access: AccessDep,
    memberships: MembershipRepoDep,
    ledgers: LedgerRepoDep,
    transactions: TransactionRepoDep,
    provisioning: ProvisioningDep,
) -> ApproveIndependenceUseCase:
    return ApproveIndependenceUseCase(
        access=access,
        memberships=memberships,
        ledgers=ledgers,
        transactions=transactions,
        provisioning=provisioning,
    )


def get_add_child_use_case(
    access: AccessDep, memberships: MembershipRepoDep, ledgers: LedgerRepoDep
) -> AddChildMembershipUseCase:
    return AddChildMembershipUseCase(access, memberships, ledgers)


def get_remove_membership_use_case(
    *,
    access: AccessDep,
    memberships: MembershipRepoDep,
    ledgers: LedgerRepoDep,
    transactions: TransactionRepoDep,
    provisioning: ProvisioningDep,
) -> RemoveMembershipUseCase:
    return RemoveMembershipUseCase(
        access=access,
        memberships=memberships,
        ledgers=ledgers,
        transactions=transactions,
        provisioning=provisioning,
    )


def get_reorder_members_use_case(
    *,
    access: AccessDep,
    memberships: MembershipRepoDep,
    families: FamilyRepoDep,
    overview: OverviewDep,
) -> ReorderMembersUseCase:
    return ReorderMembersUseCase(access=access, memberships=memberships, families=families, overview=overview)


def get_issue_invitation_use_case(
    access: AccessDep, invitations: InvitationRepoDep, memberships: MembershipRepoDep
) -> IssueInvitationUseCase:
    return IssueInvitationUseCase(
        access=access,
        invitations=invitations,
        memberships=memberships,
        ttl=timedelta(seconds=settings.family_invitation_ttl_seconds),
    )


def get_list_invitations_use_case(
    access: AccessDep, invitations: InvitationRepoDep, memberships: MembershipRepoDep
) -> ListInvitationsUseCase:
    return ListInvitationsUseCase(access, invitations, memberships)


def get_revoke_invitation_use_case(access: AccessDep, invitations: InvitationRepoDep) -> RevokeInvitationUseCase:
    return RevokeInvitationUseCase(access, invitations)


def get_accept_invitation_use_case(binder: BinderDep, families: FamilyRepoDep) -> AcceptInvitationUseCase:
    return AcceptInvitationUseCase(binder, families)


def get_redeem_invitation_use_case(
    *,
    binder: BinderDep,
    invitations: InvitationRepoDep,
    families: FamilyRepoDep,
    provisioning: ProvisioningDep,
) -> RedeemInvitationUseCase:
    return RedeemInvitationUseCase(
        binder=binder,
        invitations=invitations,
        families=families,
        provisioning=provisioning,
        # Same condition as showing the SSO button on the sign-in screen (ADR-0048)
        adults_sign_in_through_idp=settings.oidc_enabled,
    )


def get_reset_child_password_use_case(
    *,
    access: AccessDep,
    memberships: MembershipRepoDep,
    provisioning: ProvisioningDep,
    directory: DirectoryDep,
) -> ResetChildPasswordUseCase:
    return ResetChildPasswordUseCase(
        access=access, memberships=memberships, provisioning=provisioning, accounts=directory
    )


def get_pet_repository(db: DbDep) -> SqlPetRepository:
    return SqlPetRepository(db)


PetRepoDep = Annotated[SqlPetRepository, Depends(get_pet_repository)]


def get_pet_care_repository(db: DbDep) -> SqlPetCareRepository:
    return SqlPetCareRepository(db)


PetCareRepoDep = Annotated[SqlPetCareRepository, Depends(get_pet_care_repository)]


def get_pet_reader(pets: PetRepoDep, cares: PetCareRepoDep) -> PetReader:
    return PetReader(pets, cares)


PetReaderDep = Annotated[PetReader, Depends(get_pet_reader)]


def get_view_ledger_use_case(
    *,
    access: AccessDep,
    transactions: TransactionRepoDep,
    memberships: MembershipRepoDep,
    bonuses: DailyBonusRepoDep,
    pets: PetReaderDep,
) -> ViewPointLedgerUseCase:
    return ViewPointLedgerUseCase(
        access=access, transactions=transactions, memberships=memberships, bonuses=bonuses, pets=pets
    )


def get_configure_daily_bonus_use_case(access: AccessDep, bonuses: DailyBonusRepoDep) -> ConfigureDailyBonusUseCase:
    return ConfigureDailyBonusUseCase(access, bonuses, resolve_day_boundary())


def get_stop_daily_bonus_use_case(access: AccessDep, bonuses: DailyBonusRepoDep) -> StopDailyBonusUseCase:
    return StopDailyBonusUseCase(access, bonuses)


def get_view_reward_events_use_case(
    access: AccessDep, events: RewardEventRepoDep, memberships: MembershipRepoDep
) -> ViewRewardEventsUseCase:
    return ViewRewardEventsUseCase(
        access=access, events=events, memberships=memberships, boundary=resolve_day_boundary()
    )


def get_view_reward_event_use_case(
    access: AccessDep, events: RewardEventRepoDep, memberships: MembershipRepoDep
) -> ViewRewardEventUseCase:
    return ViewRewardEventUseCase(
        access=access, events=events, memberships=memberships, boundary=resolve_day_boundary()
    )


def get_create_reward_event_use_case(access: AccessDep, events: RewardEventRepoDep) -> CreateRewardEventUseCase:
    return CreateRewardEventUseCase(access, events, resolve_day_boundary())


def get_change_reward_event_deadline_use_case(
    access: AccessDep, events: RewardEventRepoDep
) -> ChangeRewardEventDeadlineUseCase:
    return ChangeRewardEventDeadlineUseCase(access, events, resolve_day_boundary())


def get_stick_reward_event_sticker_use_case(
    access: AccessDep, events: RewardEventRepoDep, transactions: TransactionRepoDep
) -> StickRewardEventStickerUseCase:
    return StickRewardEventStickerUseCase(
        access=access, events=events, transactions=transactions, boundary=resolve_day_boundary()
    )


def get_peel_reward_event_sticker_use_case(
    access: AccessDep, events: RewardEventRepoDep
) -> PeelRewardEventStickerUseCase:
    return PeelRewardEventStickerUseCase(access, events, resolve_day_boundary())


def get_delete_reward_event_use_case(access: AccessDep, events: RewardEventRepoDep) -> DeleteRewardEventUseCase:
    return DeleteRewardEventUseCase(access, events)


def get_record_transaction_use_case(
    access: AccessDep, transactions: TransactionRepoDep
) -> RecordPointTransactionUseCase:
    return RecordPointTransactionUseCase(access, transactions)


def get_reverse_transaction_use_case(
    access: AccessDep, transactions: TransactionRepoDep
) -> ReversePointTransactionUseCase:
    return ReversePointTransactionUseCase(access, transactions)


def get_correct_transaction_use_case(
    access: AccessDep, transactions: TransactionRepoDep
) -> CorrectPointTransactionUseCase:
    return CorrectPointTransactionUseCase(access, transactions)


def get_suggest_reasons_use_case(
    access: AccessDep, transactions: TransactionRepoDep
) -> SuggestTransactionReasonsUseCase:
    return SuggestTransactionReasonsUseCase(access, transactions)


def get_ensure_user_can_be_deleted_use_case(families: FamilyRepoDep) -> EnsureUserCanBeDeletedUseCase:
    return EnsureUserCanBeDeletedUseCase(families)


def get_display_roster(
    families: FamilyRepoDep, memberships: MembershipRepoDep, provisioning: ProvisioningDep
) -> DisplayRoster:
    return DisplayRoster(families=families, memberships=memberships, provisioning=provisioning)


ListFamiliesDep = Annotated[ListFamiliesUseCase, Depends(get_list_families_use_case)]
CreateFamilyDep = Annotated[CreateFamilyUseCase, Depends(get_create_family_use_case)]
ViewFamilyDep = Annotated[ViewFamilyUseCase, Depends(get_view_family_use_case)]
RenameFamilyDep = Annotated[RenameFamilyUseCase, Depends(get_rename_family_use_case)]
EditFamilyRulesDep = Annotated[EditFamilyRulesUseCase, Depends(get_edit_family_rules_use_case)]
LeaveFamilyDep = Annotated[LeaveFamilyUseCase, Depends(get_leave_family_use_case)]
DissolveFamilyDep = Annotated[DissolveFamilyUseCase, Depends(get_dissolve_family_use_case)]
ExportFamilyDep = Annotated[ExportFamilyUseCase, Depends(get_export_family_use_case)]
ImportFamilyDep = Annotated[ImportFamilyUseCase, Depends(get_import_family_use_case)]
ProposeIndependenceDep = Annotated[ProposeIndependenceUseCase, Depends(get_propose_independence_use_case)]
RevokeIndependenceDep = Annotated[RevokeIndependenceProposalUseCase, Depends(get_revoke_independence_use_case)]
ApproveIndependenceDep = Annotated[ApproveIndependenceUseCase, Depends(get_approve_independence_use_case)]
AddChildDep = Annotated[AddChildMembershipUseCase, Depends(get_add_child_use_case)]
RemoveMembershipDep = Annotated[RemoveMembershipUseCase, Depends(get_remove_membership_use_case)]
ReorderMembersDep = Annotated[ReorderMembersUseCase, Depends(get_reorder_members_use_case)]
IssueInvitationDep = Annotated[IssueInvitationUseCase, Depends(get_issue_invitation_use_case)]
ListInvitationsDep = Annotated[ListInvitationsUseCase, Depends(get_list_invitations_use_case)]
RevokeInvitationDep = Annotated[RevokeInvitationUseCase, Depends(get_revoke_invitation_use_case)]
AcceptInvitationDep = Annotated[AcceptInvitationUseCase, Depends(get_accept_invitation_use_case)]
RedeemInvitationDep = Annotated[RedeemInvitationUseCase, Depends(get_redeem_invitation_use_case)]
ResetChildPasswordDep = Annotated[ResetChildPasswordUseCase, Depends(get_reset_child_password_use_case)]
ViewLedgerDep = Annotated[ViewPointLedgerUseCase, Depends(get_view_ledger_use_case)]
RecordTransactionDep = Annotated[RecordPointTransactionUseCase, Depends(get_record_transaction_use_case)]
ReverseTransactionDep = Annotated[ReversePointTransactionUseCase, Depends(get_reverse_transaction_use_case)]
CorrectTransactionDep = Annotated[CorrectPointTransactionUseCase, Depends(get_correct_transaction_use_case)]
SuggestReasonsDep = Annotated[SuggestTransactionReasonsUseCase, Depends(get_suggest_reasons_use_case)]
ConfigureDailyBonusDep = Annotated[ConfigureDailyBonusUseCase, Depends(get_configure_daily_bonus_use_case)]
StopDailyBonusDep = Annotated[StopDailyBonusUseCase, Depends(get_stop_daily_bonus_use_case)]
ViewRewardEventDep = Annotated[ViewRewardEventUseCase, Depends(get_view_reward_event_use_case)]
ViewRewardEventsDep = Annotated[ViewRewardEventsUseCase, Depends(get_view_reward_events_use_case)]
ChangeRewardEventDeadlineDep = Annotated[
    ChangeRewardEventDeadlineUseCase, Depends(get_change_reward_event_deadline_use_case)
]
CreateRewardEventDep = Annotated[CreateRewardEventUseCase, Depends(get_create_reward_event_use_case)]
StickRewardEventStickerDep = Annotated[StickRewardEventStickerUseCase, Depends(get_stick_reward_event_sticker_use_case)]
PeelRewardEventStickerDep = Annotated[PeelRewardEventStickerUseCase, Depends(get_peel_reward_event_sticker_use_case)]
DeleteRewardEventDep = Annotated[DeleteRewardEventUseCase, Depends(get_delete_reward_event_use_case)]
DisplayRosterDep = Annotated[DisplayRoster, Depends(get_display_roster)]


__all__ = [
    "AcceptInvitationDep",
    "AccessDep",
    "AddChildDep",
    "ApproveIndependenceDep",
    "ArchiveWriterDep",
    "ChangeRewardEventDeadlineDep",
    "ConfigureDailyBonusDep",
    "CorrectTransactionDep",
    "CreateFamilyDep",
    "CreateRewardEventDep",
    "DbDep",
    "DeleteRewardEventDep",
    "DisplayRosterDep",
    "DissolveFamilyDep",
    "EditFamilyRulesDep",
    "ExportFamilyDep",
    "ImportFamilyDep",
    "IssueInvitationDep",
    "LeaveFamilyDep",
    "ListFamiliesDep",
    "ListInvitationsDep",
    "MembershipRepoDep",
    "PeelRewardEventStickerDep",
    "PetCareRepoDep",
    "PetReaderDep",
    "PetRepoDep",
    "ProposeIndependenceDep",
    "RecordTransactionDep",
    "RedeemInvitationDep",
    "RemoveMembershipDep",
    "RenameFamilyDep",
    "ReorderMembersDep",
    "ResetChildPasswordDep",
    "ReverseTransactionDep",
    "RevokeIndependenceDep",
    "RevokeInvitationDep",
    "StickRewardEventStickerDep",
    "StopDailyBonusDep",
    "SuggestReasonsDep",
    "TransactionRepoDep",
    "ViewFamilyDep",
    "ViewLedgerDep",
    "ViewRewardEventDep",
    "ViewRewardEventsDep",
    "get_display_roster",
    "get_ensure_user_can_be_deleted_use_case",
    "resolve_day_boundary",
]
