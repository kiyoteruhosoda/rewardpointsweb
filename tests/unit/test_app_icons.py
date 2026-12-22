"""The committed app icons are what ``scripts/generate_app_icons.py`` draws (ADR-0070)."""

from __future__ import annotations

import struct
import zlib

import pytest

from scripts import generate_app_icons as icons


def _png_rows(png: bytes) -> list[bytes]:
    """Rows of an RGBA PNG written by the script (one IDAT chunk, no row filters)."""
    width, height = struct.unpack(">II", png[16:24])
    (length,) = struct.unpack(">I", png[33:37])
    assert png[37:41] == b"IDAT", "not written by generate_app_icons.py"
    raw = zlib.decompress(png[41 : 41 + length])
    stride = 1 + width * 4
    assert len(raw) == stride * height
    return [raw[start + 1 : start + stride] for start in range(0, len(raw), stride)]


@pytest.mark.parametrize("icon", icons.ICONS, ids=lambda icon: icon.filename)
def test_committed_png_matches_the_script(icon: icons.Icon) -> None:
    rows = _png_rows((icons.OUT / icon.filename).read_bytes())
    assert len(rows) == icon.size
    different = [row for row in range(icon.size) if rows[row] != icons.render_row(icon, row)]
    assert not different, "run scripts/generate_app_icons.py and commit the outputs"


def test_committed_favicon_matches_the_script() -> None:
    assert (icons.OUT / "favicon.svg").read_text(encoding="utf-8") == icons.svg()
