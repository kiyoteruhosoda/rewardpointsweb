"""Events (effort cards, ADR-0042).

Create one by setting a goal, the points earned on completion, and the number of completions; each completion
puts one sticker on it. When every square is filled, one line of completion points goes into the ledger.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import update
from sqlalchemy.orm import Session

from bounded_contexts.reward_points.infrastructure.reward_points_models import RewardEventModel
from bounded_contexts.reward_points.presentation.dependencies import resolve_day_boundary
from shared.kernel.timestamps import utcnow
from tests.integration.api.family_support import (
    Account,
    Ledger,
    add_child,
    create_account,
    create_family,
    issue_invitation,
    login,
)


@dataclass(frozen=True, kw_only=True)
class Home:
    """A parent and their child's ledger."""

    parent: Account
    ledger: Ledger
    child_membership_id: int

    @property
    def headers(self) -> dict[str, str]:
        return self.parent.headers


@pytest.fixture
def home(client: TestClient, admin_headers: dict[str, str]) -> Home:
    parent = create_account(client, admin_headers, username="dad", role="member", display_name="おとうさん")
    family_id = create_family(client, parent.headers)
    child = add_child(client, parent.headers, family_id, display_name="たろう")
    return Home(
        parent=parent,
        ledger=Ledger(family_id=family_id, ledger_id=int(str(child["ledger_id"]))),
        child_membership_id=int(str(child["id"])),
    )


def _events_path(ledger: Ledger) -> str:
    return f"{ledger.path()}/events"


def _create(client: TestClient, home: Home, **fields: object) -> dict[str, Any]:
    """Create a card. Omitted fields default to "はみがき", 50 pt, 3 times, no deadline."""
    payload: dict[str, object] = {"title": "はみがき", "reward_points": 50, "goal_count": 3} | fields
    if isinstance(payload.get("deadline"), date):
        payload["deadline"] = str(payload["deadline"])
    response = client.post(_events_path(home.ledger), headers=home.headers, json=payload)
    assert response.status_code == 201, response.text
    body: dict[str, Any] = response.json()
    return body


def _sticker_path(home: Home, event: dict[str, Any], number: int) -> str:
    return f"{_events_path(home.ledger)}/{event['id']}/stickers/{number}"


def _stick(client: TestClient, home: Home, event: dict[str, Any], *, number: int) -> dict[str, Any]:
    response = client.put(_sticker_path(home, event, number), headers=home.headers)
    assert response.status_code == 200, response.text
    body: dict[str, Any] = response.json()
    return body


def _ledger(client: TestClient, home: Home) -> dict[str, Any]:
    response = client.get(home.ledger.path(), headers=home.headers)
    assert response.status_code == 200, response.text
    body: dict[str, Any] = response.json()
    return body


def _child_headers(client: TestClient, home: Home) -> dict[str, str]:
    """Let the child sign in as themselves (invitation code, ADR-0011)."""
    invitation = issue_invitation(
        client, home.headers, home.ledger.family_id, role="child", target_membership_id=home.child_membership_id
    )
    redeemed = client.post(
        "/api/families/invitations/redeem",
        json={"code": invitation["code"], "username": "taro", "password": "taro-pass-123"},
    )
    assert redeemed.status_code == 201, redeemed.text
    return login(client, username="taro", password="taro-pass-123")


# --- Create and view ----------------------------------------------------------------


def test_a_guardian_makes_a_card_with_empty_squares(client: TestClient, home: Home) -> None:
    event = _create(client, home, title="はみがき", reward_points=50, goal_count=10)

    assert event["title"] == "はみがき"
    assert event["reward_points"] == 50
    assert event["goal_count"] == 10
    assert event["stickers"] == []
    assert event["completed_at"] is None


def test_the_board_lists_the_cards_in_the_order_they_were_made(client: TestClient, home: Home) -> None:
    _create(client, home, title="はみがき")
    _create(client, home, title="しゅくだい")

    board = client.get(_events_path(home.ledger), headers=home.headers)

    assert board.status_code == 200, board.text
    body = board.json()
    assert body["display_name"] == "たろう"
    assert body["can_modify"] is True
    assert [event["title"] for event in body["events"]] == ["はみがき", "しゅくだい"]


@pytest.mark.parametrize(
    "payload",
    [
        {"title": " ", "reward_points": 10, "goal_count": 3},
        {"title": "はみがき", "reward_points": 0, "goal_count": 3},
        {"title": "はみがき", "reward_points": -10, "goal_count": 3},
        {"title": "はみがき", "reward_points": 10, "goal_count": 0},
        {"title": "はみがき", "reward_points": 10, "goal_count": 51},
        {"title": "あ" * 101, "reward_points": 10, "goal_count": 3},
        {"title": "はみがき", "reward_points": 10, "goal_count": 3, "look": "takarabune"},
    ],
)
def test_a_card_that_cannot_be_filled_or_gives_nothing_is_refused(
    client: TestClient, home: Home, payload: dict[str, Any]
) -> None:
    response = client.post(_events_path(home.ledger), headers=home.headers, json=payload)

    assert response.status_code == 422


# --- Look (task #1153) -----------------------------------------------------------


def test_a_card_is_plain_stickers_unless_a_look_is_chosen(client: TestClient, home: Home) -> None:
    event = _create(client, home)

    assert event["look"] == "stickers"


@pytest.mark.parametrize(
    "look",
    [
        "tako",
        "uguisu",
        "chouchou",
        "tsubame",
        "koinobori",
        "kaeru",
        "nagareboshi",
        "kabutomushi",
        "tsukiusagi",
        "obake",
        "risu",
        "santa",
    ],
)
def test_every_visitor_look_can_be_chosen(client: TestClient, home: Home, look: str) -> None:
    event = _create(client, home, look=look)

    assert event["look"] == look


def test_a_santa_card_keeps_its_look_and_fills_like_any_other(client: TestClient, home: Home) -> None:
    event = _create(client, home, look="santa", goal_count=2, reward_points=30)
    _stick(client, home, event, number=1)
    _stick(client, home, event, number=2)

    page = client.get(f"{_events_path(home.ledger)}/{event['id']}", headers=home.headers).json()
    board = client.get(_events_path(home.ledger), headers=home.headers).json()

    assert page["event"]["look"] == "santa"
    assert page["event"]["completed_at"] is not None
    assert [card["look"] for card in board["events"]] == ["santa"]
    assert _ledger(client, home)["balance"] == 30


# --- Stickers --------------------------------------------------------------------


def test_each_achievement_sticks_one_sticker(client: TestClient, home: Home) -> None:
    event = _create(client, home, goal_count=3)

    first = _stick(client, home, event, number=1)
    second = _stick(client, home, event, number=2)

    assert [sticker["number"] for sticker in first["stickers"]] == [1]
    assert [sticker["number"] for sticker in second["stickers"]] == [1, 2]
    assert second["completed_at"] is None
    # Not filled yet, so the ledger does not move
    assert _ledger(client, home)["balance"] == 0


def test_filling_the_last_square_adds_the_reward_once(client: TestClient, home: Home) -> None:
    event = _create(client, home, title="はみがき", reward_points=50, goal_count=2)
    _stick(client, home, event, number=1)

    completed = _stick(client, home, event, number=2)

    assert completed["completed_at"] is not None
    ledger = _ledger(client, home)
    assert ledger["balance"] == 50
    [entry] = ledger["transactions"]
    assert entry["reason"] == "はみがき"
    assert entry["amount"] == 50
    assert entry["granted_by"] == "おとうさん"


def test_sending_the_same_sticker_twice_sticks_it_once(client: TestClient, home: Home) -> None:
    """A double tap or a resend does not make two stickers (the number is the idempotency key)."""
    event = _create(client, home, goal_count=2)

    _stick(client, home, event, number=1)
    again = _stick(client, home, event, number=1)

    assert [sticker["number"] for sticker in again["stickers"]] == [1]


def test_resending_the_last_sticker_does_not_pay_twice(client: TestClient, home: Home) -> None:
    event = _create(client, home, reward_points=30, goal_count=1)

    _stick(client, home, event, number=1)
    again = _stick(client, home, event, number=1)

    assert again["completed_at"] is not None
    assert _ledger(client, home)["balance"] == 30


def test_skipping_a_number_is_refused(client: TestClient, home: Home) -> None:
    """The screen is looking at a stale state. Reloading tells it the next number."""
    event = _create(client, home, goal_count=3)

    response = client.put(_sticker_path(home, event, 2), headers=home.headers)

    assert response.status_code == 409
    assert response.json()["detail"]["error"] == "sticker_out_of_order"


def test_a_full_card_takes_no_more_stickers(client: TestClient, home: Home) -> None:
    event = _create(client, home, goal_count=1)
    _stick(client, home, event, number=1)

    response = client.put(_sticker_path(home, event, 2), headers=home.headers)

    assert response.status_code == 409
    assert response.json()["detail"]["error"] == "reward_event_already_completed"


# --- Peel off --------------------------------------------------------------------


def test_the_last_sticker_can_be_peeled_off(client: TestClient, home: Home) -> None:
    """Undo a mistaken tap."""
    event = _create(client, home, goal_count=3)
    _stick(client, home, event, number=1)
    _stick(client, home, event, number=2)

    response = client.delete(_sticker_path(home, event, 2), headers=home.headers)

    assert response.status_code == 200, response.text
    assert [sticker["number"] for sticker in response.json()["stickers"]] == [1]


def test_only_the_last_sticker_can_be_peeled_off(client: TestClient, home: Home) -> None:
    event = _create(client, home, goal_count=3)
    _stick(client, home, event, number=1)
    _stick(client, home, event, number=2)

    response = client.delete(_sticker_path(home, event, 1), headers=home.headers)

    assert response.status_code == 409
    assert response.json()["detail"]["error"] == "sticker_out_of_order"


def test_peeling_a_sticker_that_is_already_gone_succeeds(client: TestClient, home: Home) -> None:
    event = _create(client, home, goal_count=3)

    response = client.delete(_sticker_path(home, event, 1), headers=home.headers)

    assert response.status_code == 200, response.text
    assert response.json()["stickers"] == []


def test_a_completed_card_cannot_be_peeled(client: TestClient, home: Home) -> None:
    """The points are already in the ledger. To undo, cancel the ledger record."""
    event = _create(client, home, goal_count=1)
    _stick(client, home, event, number=1)

    response = client.delete(_sticker_path(home, event, 1), headers=home.headers)

    assert response.status_code == 409
    assert response.json()["detail"]["error"] == "reward_event_already_completed"


# --- Delete ----------------------------------------------------------------------


def test_deleting_a_completed_card_keeps_the_points(client: TestClient, home: Home) -> None:
    event = _create(client, home, reward_points=40, goal_count=1)
    _stick(client, home, event, number=1)

    response = client.delete(f"{_events_path(home.ledger)}/{event['id']}", headers=home.headers)

    assert response.status_code == 204
    assert client.get(_events_path(home.ledger), headers=home.headers).json()["events"] == []
    assert _ledger(client, home)["balance"] == 40


def test_deleting_a_card_that_is_already_gone_succeeds(client: TestClient, home: Home) -> None:
    response = client.delete(f"{_events_path(home.ledger)}/999999", headers=home.headers)

    assert response.status_code == 204


# --- Who can reach it ------------------------------------------------------------------


def test_a_child_sees_their_own_cards_but_cannot_stick(client: TestClient, home: Home) -> None:
    """Adding a sticker puts points into the ledger, so only those who can record (parents) can add one."""
    event = _create(client, home, goal_count=2)
    child_headers = _child_headers(client, home)

    board = client.get(_events_path(home.ledger), headers=child_headers)
    stick = client.put(_sticker_path(home, event, 1), headers=child_headers)
    create = client.post(
        _events_path(home.ledger),
        headers=child_headers,
        json={"title": "じぶんで", "reward_points": 1000, "goal_count": 1},
    )

    assert board.status_code == 200, board.text
    assert board.json()["can_modify"] is False
    assert [card["title"] for card in board.json()["events"]] == ["はみがき"]
    assert stick.status_code == 403
    assert create.status_code == 403


def test_a_card_on_another_ledger_is_not_found(client: TestClient, home: Home) -> None:
    event = _create(client, home)
    sibling = add_child(client, home.headers, home.ledger.family_id, display_name="はなこ")
    theirs = Ledger(family_id=home.ledger.family_id, ledger_id=int(str(sibling["ledger_id"])))

    response = client.put(f"{_events_path(theirs)}/{event['id']}/stickers/1", headers=home.headers)

    assert response.status_code == 404
    assert response.json()["detail"]["error"] == "reward_event_not_found"


def test_another_familys_cards_are_out_of_reach(client: TestClient, home: Home, admin_headers: dict[str, str]) -> None:
    _create(client, home)
    outsider = create_account(client, admin_headers, username="mom", role="member")
    create_family(client, outsider.headers, name="よその家")

    response = client.get(_events_path(home.ledger), headers=outsider.headers)

    assert response.status_code == 403


# --- One event on its own page (task #1144) ----------------------------------------


def test_one_card_can_be_opened_on_its_own(client: TestClient, home: Home) -> None:
    _create(client, home, title="ほかの")
    event = _create(client, home, goal_count=2)
    _stick(client, home, event, number=1)

    response = client.get(f"{_events_path(home.ledger)}/{event['id']}", headers=home.headers)

    assert response.status_code == 200, response.text
    body = response.json()
    assert body["display_name"] == "たろう"
    assert body["can_modify"] is True
    assert body["event"]["id"] == event["id"]
    assert [sticker["number"] for sticker in body["event"]["stickers"]] == [1]


def test_a_child_can_open_their_own_card_but_not_modify_it(client: TestClient, home: Home) -> None:
    event = _create(client, home)

    response = client.get(f"{_events_path(home.ledger)}/{event['id']}", headers=_child_headers(client, home))

    assert response.status_code == 200, response.text
    assert response.json()["can_modify"] is False


def test_a_deleted_card_is_not_found_on_its_own_page(client: TestClient, home: Home) -> None:
    event = _create(client, home)
    assert client.delete(f"{_events_path(home.ledger)}/{event['id']}", headers=home.headers).status_code == 204

    response = client.get(f"{_events_path(home.ledger)}/{event['id']}", headers=home.headers)

    assert response.status_code == 404
    assert response.json()["detail"]["error"] == "reward_event_not_found"


def test_a_card_opened_under_another_ledger_is_not_found(client: TestClient, home: Home) -> None:
    event = _create(client, home)
    sibling = add_child(client, home.headers, home.ledger.family_id, display_name="はなこ")
    theirs = Ledger(family_id=home.ledger.family_id, ledger_id=int(str(sibling["ledger_id"])))

    response = client.get(f"{_events_path(theirs)}/{event['id']}", headers=home.headers)

    assert response.status_code == 404
    assert response.json()["detail"]["error"] == "reward_event_not_found"


def test_another_familys_card_page_is_out_of_reach(
    client: TestClient, home: Home, admin_headers: dict[str, str]
) -> None:
    event = _create(client, home)
    outsider = create_account(client, admin_headers, username="mom", role="member")
    create_family(client, outsider.headers, name="よその家")

    response = client.get(f"{_events_path(home.ledger)}/{event['id']}", headers=outsider.headers)

    assert response.status_code == 403
    assert response.json()["detail"]["error"] == "family_access_denied"


def test_removing_the_child_takes_the_cards_with_them(client: TestClient, home: Home) -> None:
    """A child with no records can be deleted. Cards and stickers go away together with the ledger."""
    event = _create(client, home, goal_count=3)
    _stick(client, home, event, number=1)

    removed = client.delete(
        f"/api/families/{home.ledger.family_id}/memberships/{home.child_membership_id}", headers=home.headers
    )

    assert removed.status_code == 204, removed.text
    assert client.get(_events_path(home.ledger), headers=home.headers).status_code == 404


def test_independence_takes_completed_cards_with_the_ledger(client: TestClient, home: Home) -> None:
    """On becoming independent the ledger lines are deleted first.

    A card pointing at a completion line does not block the deletion order.
    """
    event = _create(client, home, goal_count=1)
    _stick(client, home, event, number=1)
    child_headers = _child_headers(client, home)
    proposed = client.post(
        f"/api/families/{home.ledger.family_id}/memberships/{home.child_membership_id}/independence-proposal",
        headers=home.headers,
    )
    assert proposed.status_code in {200, 201}, proposed.text

    approved = client.post(f"/api/families/{home.ledger.family_id}/independence", headers=child_headers)

    assert approved.status_code == 204, approved.text
    assert client.get(_events_path(home.ledger), headers=home.headers).status_code == 404


# --- Deadline (ADR-0043) ---------------------------------------------------------


def _today() -> date:
    """Today by the family's day boundary (decided the same way as the server)."""
    return resolve_day_boundary().day_of(utcnow())


def _deadline_path(home: Home, event: dict[str, Any]) -> str:
    return f"{_events_path(home.ledger)}/{event['id']}/deadline"


def _expire(db_session: Session, event: dict[str, Any]) -> None:
    """Move the deadline to yesterday (same as the date having changed)."""
    db_session.execute(
        update(RewardEventModel).where(RewardEventModel.id == event["id"]).values(deadline=_today() - timedelta(days=1))
    )
    db_session.commit()


def test_a_card_can_have_a_deadline(client: TestClient, home: Home) -> None:
    deadline = _today() + timedelta(days=7)

    event = _create(client, home, deadline=deadline)

    assert event["deadline"] == deadline.isoformat()
    assert event["is_expired"] is False


def test_a_card_without_a_deadline_never_expires(client: TestClient, home: Home) -> None:
    event = _create(client, home)

    assert event["deadline"] is None
    assert event["is_expired"] is False


def test_today_can_be_the_deadline(client: TestClient, home: Home) -> None:
    event = _create(client, home, deadline=_today(), goal_count=2)

    assert _stick(client, home, event, number=1)["is_expired"] is False


def test_a_deadline_in_the_past_is_refused(client: TestClient, home: Home) -> None:
    response = client.post(
        _events_path(home.ledger),
        headers=home.headers,
        json={
            "title": "はみがき",
            "reward_points": 10,
            "goal_count": 3,
            "deadline": (_today() - timedelta(days=1)).isoformat(),
        },
    )

    assert response.status_code == 400
    assert response.json()["detail"]["error"] == "reward_event_deadline_passed"


def test_an_expired_card_takes_no_stickers_and_pays_nothing(
    client: TestClient, home: Home, db_session: Session
) -> None:
    event = _create(client, home, goal_count=1, deadline=_today())
    _expire(db_session, event)

    response = client.put(_sticker_path(home, event, 1), headers=home.headers)
    board = client.get(_events_path(home.ledger), headers=home.headers).json()

    assert response.status_code == 409
    assert response.json()["detail"]["error"] == "reward_event_expired"
    assert board["events"][0]["is_expired"] is True
    assert _ledger(client, home)["balance"] == 0


def test_extending_the_deadline_reopens_the_card(client: TestClient, home: Home, db_session: Session) -> None:
    event = _create(client, home, goal_count=1, reward_points=20, deadline=_today())
    _expire(db_session, event)

    extended = client.put(
        _deadline_path(home, event),
        headers=home.headers,
        json={"deadline": (_today() + timedelta(days=3)).isoformat()},
    )

    assert extended.status_code == 200, extended.text
    assert extended.json()["is_expired"] is False
    assert _stick(client, home, event, number=1)["completed_at"] is not None
    assert _ledger(client, home)["balance"] == 20


def test_the_deadline_can_be_removed(client: TestClient, home: Home, db_session: Session) -> None:
    event = _create(client, home, deadline=_today())
    _expire(db_session, event)

    cleared = client.put(_deadline_path(home, event), headers=home.headers, json={"deadline": None})

    assert cleared.status_code == 200, cleared.text
    assert cleared.json()["deadline"] is None
    assert cleared.json()["is_expired"] is False


def test_the_deadline_cannot_be_moved_into_the_past(client: TestClient, home: Home) -> None:
    event = _create(client, home)

    response = client.put(
        _deadline_path(home, event),
        headers=home.headers,
        json={"deadline": (_today() - timedelta(days=1)).isoformat()},
    )

    assert response.status_code == 400
    assert response.json()["detail"]["error"] == "reward_event_deadline_passed"


def test_a_completed_cards_deadline_does_not_move(client: TestClient, home: Home) -> None:
    event = _create(client, home, goal_count=1)
    _stick(client, home, event, number=1)

    response = client.put(_deadline_path(home, event), headers=home.headers, json={"deadline": None})

    assert response.status_code == 409
    assert response.json()["detail"]["error"] == "reward_event_already_completed"


def test_a_child_cannot_change_the_deadline(client: TestClient, home: Home) -> None:
    event = _create(client, home, deadline=_today())
    child_headers = _child_headers(client, home)

    response = client.put(
        _deadline_path(home, event),
        headers=child_headers,
        json={"deadline": (_today() + timedelta(days=30)).isoformat()},
    )

    assert response.status_code == 403
