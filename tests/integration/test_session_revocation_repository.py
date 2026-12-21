"""Which logins a revocation record stops (ADR-0032, ADR-0069 §3)."""

from __future__ import annotations

from datetime import timedelta

import pytest
from sqlalchemy.orm import Session

from bounded_contexts.identity_federation.domain.entities.session_revocation import SessionRevocation
from bounded_contexts.identity_federation.domain.value_objects.federated_login import FederatedLogin
from bounded_contexts.identity_federation.domain.value_objects.federated_session import FederatedSession
from bounded_contexts.identity_federation.infrastructure.sql_session_revocation_repository import (
    SqlSessionRevocationRepository,
)
from shared.kernel.timestamps import utcnow

ISSUER = "https://idp.example"
SUBJECT = "idp-subject-1"


def _login(session_id: str | None, *, subject: str = SUBJECT) -> FederatedLogin:
    return FederatedLogin(
        session=FederatedSession(issuer=ISSUER, subject=subject, session_id=session_id),
        started_at=utcnow() - timedelta(minutes=5),
    )


def _record(db_session: Session, *, subject: str, session_id: str | None) -> SqlSessionRevocationRepository:
    repository = SqlSessionRevocationRepository(db_session)
    now = utcnow()
    repository.record(
        SessionRevocation(
            jti="delivery-1",
            session=FederatedSession(issuer=ISSUER, subject=subject, session_id=session_id),
            revoked_at=now,
            expires_at=now + timedelta(hours=1),
        )
    )
    return repository


def test_a_notice_naming_the_session_alone_stops_that_session(db_session: Session) -> None:
    """``sid`` without ``sub`` is a valid notice (Back-Channel Logout 1.0 §2.4); it used to stop
    nothing because the match asked for the subject (ADR-0069 §3)."""
    repository = _record(db_session, subject="", session_id="session-1")

    assert repository.is_revoked(_login("session-1")) is True


@pytest.mark.parametrize("session_id", ["session-2", None])
def test_a_notice_naming_another_session_alone_stops_nothing(db_session: Session, session_id: str | None) -> None:
    repository = _record(db_session, subject="", session_id="session-1")

    assert repository.is_revoked(_login(session_id)) is False


def test_a_notice_naming_the_user_still_matches_by_subject(db_session: Session) -> None:
    repository = _record(db_session, subject=SUBJECT, session_id="session-1")

    assert repository.is_revoked(_login("session-1")) is True
    assert repository.is_revoked(_login("session-1", subject="someone-else")) is False
