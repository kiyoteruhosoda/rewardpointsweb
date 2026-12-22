"""Write the app icons (favicon / PWA / iOS) to `frontend/public/`.

The motif is "a family (2 adults and 2 children) and the reward star they have earned". This
script builds both the SVG and the PNGs from the same coordinates, so their shapes always match.
The PNGs are drawn and written with the standard library only (ADR-0070).

    uv run python scripts/generate_app_icons.py

Shape positions are kept as "ratios of the icon's side length, taken as 1" (the `UNIT` constants).
The ratios do not change with size, so 192 / 512 / 180 all produce the same picture.

To change colours or layout, edit the constants here, run it, and commit the 5 files it writes
(editing `favicon.svg` by hand does not carry over to the PNGs).
"""

from __future__ import annotations

import math
import struct
import zlib
from collections.abc import Iterator
from dataclasses import dataclass
from itertools import pairwise
from pathlib import Path
from typing import Protocol

OUT = Path(__file__).resolve().parent.parent / "frontend" / "public"

BLUE = "#1c80fa"  # Background. Keep in sync with theme-color in index.html / theme_color in the manifest
WHITE = "#ffffff"
STAR = "#fecf42"

CORNER = 0.20  # Corner radius (ratio of the side length)
GAP = 0.013  # Background-coloured gap separating overlapping figures
BELOW = 1.08  # Bodies extend past the bottom edge and are clipped by the rounded corners (no feet)

SUPERSAMPLE = 4  # Samples per pixel along each axis; a pixel is their average (smooth edges)
VIEW_BOX = 512  # SVG coordinate system (ratios are multiplied by this when written)


@dataclass(frozen=True)
class Person:
    """A person made of a head (circle) and body (pillar with a semicircular top). All values are ratios of the side."""

    head_x: float
    head_y: float
    head_r: float
    body_x: float
    body_hw: float  # Half the body width (= radius of the shoulder arc)
    body_arc_y: float  # Centre of the shoulder arc. The top is body_hw above this


# Ordered back to front. People in front are drawn later and separated by a background-coloured gap.
FAMILY = (
    Person(0.645, 0.470, 0.107, 0.645, 0.192, 0.747),  # Adult (right, back)
    Person(0.340, 0.429, 0.115, 0.340, 0.207, 0.733),  # Adult (left)
    Person(0.590, 0.748, 0.063, 0.605, 0.078, 0.892),  # Child (right)
    Person(0.396, 0.679, 0.078, 0.395, 0.123, 0.879),  # Child (left, front)
)

STAR_X, STAR_Y, STAR_R = 0.781, 0.207, 0.130
STAR_INNER = 0.50  # Inner radius ratio. Smaller is sharper, larger is fatter
# Sparkle. Two round-capped lines at the upper right of the star.
SPARKS = (((0.886, 0.050), (0.856, 0.100)), ((0.947, 0.100), (0.887, 0.137)))
SPARK_WIDTH = 0.017


def star_points(cx: float, cy: float, radius: float) -> list[tuple[float, float]]:
    points: list[tuple[float, float]] = []
    for i in range(10):
        r = radius if i % 2 == 0 else radius * STAR_INNER
        angle = -math.pi / 2 + i * math.pi / 5
        points.append((cx + r * math.cos(angle), cy + r * math.sin(angle)))
    return points


Span = tuple[float, float]


class Shape(Protocol):
    """An outline, in the same ratios as the constants above."""

    def spans(self, y: float) -> list[Span]:
        """The stretches of x that are inside the outline on the horizontal line at *y*."""
        ...


@dataclass(frozen=True)
class Circle:
    x: float
    y: float
    r: float

    def spans(self, y: float) -> list[Span]:
        reach = self.r**2 - (y - self.y) ** 2
        if reach <= 0:
            return []
        half = math.sqrt(reach)
        return [(self.x - half, self.x + half)]


@dataclass(frozen=True)
class Dome:
    """Body outline: a semicircular top, then a pillar going down without end (no feet at any scale)."""

    x: float
    half_width: float
    arc_y: float

    def spans(self, y: float) -> list[Span]:
        if y < self.arc_y:
            return Circle(self.x, self.arc_y, self.half_width).spans(y)
        return [(self.x - self.half_width, self.x + self.half_width)]


@dataclass(frozen=True)
class Polygon:
    points: tuple[tuple[float, float], ...]

    def spans(self, y: float) -> list[Span]:
        """The outline crosses the line an even number of times; the inside is between each pair."""
        crossings = sorted(
            ax + (y - ay) / (by - ay) * (bx - ax)
            for (ax, ay), (bx, by) in pairwise((*self.points, self.points[0]))
            if (ay > y) != (by > y)
        )
        return list(zip(crossings[::2], crossings[1::2], strict=True))


@dataclass(frozen=True)
class RoundedSquare:
    """The whole icon with its corners rounded."""

    corner: float

    def spans(self, y: float) -> list[Span]:
        into_corner = max(self.corner - y, y - (1 - self.corner), 0.0)
        inset = self.corner - math.sqrt(self.corner**2 - into_corner**2)
        return [(inset, 1 - inset)]


@dataclass(frozen=True)
class Icon:
    """One PNG to write."""

    filename: str
    size: int
    corner: float
    scale: float = 1.0  # Shrinks the whole motif around the centre (to fit the maskable safe zone)


ICONS = (
    # Regular icons. Launchers show them as is, so round the corners.
    Icon("pwa-192x192.png", 192, corner=CORNER),
    Icon("pwa-512x512.png", 512, corner=CORNER),
    # maskable. Launchers crop it to any shape, so fill to the edges and shrink the motif so the
    # heads and star fit the safe zone (inner 80%). Bodies still extend to the bottom edge.
    Icon("pwa-maskable-512x512.png", 512, corner=0.0, scale=0.85),
    # iOS rounds the corners itself and paints transparency black. Hand it no rounding, no transparency.
    Icon("apple-touch-icon.png", 180, corner=0.0, scale=0.94),
)


def _person_shapes(person: Person, *, first: bool) -> Iterator[tuple[Shape, str]]:
    head_gap = Circle(person.head_x, person.head_y, person.head_r + GAP)
    if not first:  # Cut a background-coloured gap where this overlaps the person behind
        yield head_gap, BLUE
        yield Dome(person.body_x, person.body_hw + GAP, person.body_arc_y), BLUE
    yield Dome(person.body_x, person.body_hw, person.body_arc_y), WHITE
    yield head_gap, BLUE
    yield Circle(person.head_x, person.head_y, person.head_r), WHITE


def _spark_shapes(start: tuple[float, float], end: tuple[float, float]) -> Iterator[tuple[Shape, str]]:
    """A line with round caps."""
    (ax, ay), (bx, by) = start, end
    half = SPARK_WIDTH / 2
    length = math.dist(start, end)
    dx, dy = -(by - ay) / length * half, (bx - ax) / length * half  # From the centre line to its edge
    yield Polygon(((ax + dx, ay + dy), (bx + dx, by + dy), (bx - dx, by - dy), (ax - dx, ay - dy))), STAR
    yield Circle(ax, ay, half), STAR
    yield Circle(bx, by, half), STAR


def _motif() -> Iterator[tuple[Shape, str]]:
    """Family (back to front), then the star. Later shapes cover earlier ones."""
    for index, person in enumerate(FAMILY):
        yield from _person_shapes(person, first=index == 0)
    yield Polygon(tuple(star_points(STAR_X, STAR_Y, STAR_R))), STAR
    for start, end in SPARKS:
        yield from _spark_shapes(start, end)


MOTIF = tuple(_motif())
# One sample is one byte: an index into PALETTE, or CLEAR outside the rounded corners.
PALETTE = tuple(bytes.fromhex(color[1:]) for color in (BLUE, WHITE, STAR))
COLOR_INDEX = {BLUE: 0, WHITE: 1, STAR: 2}
CLEAR = len(PALETTE)


def _fill(line: bytearray, span: Span, value: int) -> None:
    """Paint the samples whose centres are inside *span* (0-1 across the line)."""
    count = len(line)
    first, last = (min(max(math.ceil(x * count - 0.5), 0), count) for x in span)
    line[first:last] = bytes([value]) * (last - first)


def _sample_line(icon: Icon, y: float) -> bytearray:
    """The samples along the horizontal line at *y* (0-1 down the icon)."""
    line = bytearray([COLOR_INDEX[BLUE]]) * (icon.size * SUPERSAMPLE)
    for shape, color in MOTIF:
        for span in shape.spans(0.5 + (y - 0.5) / icon.scale):
            left, right = (0.5 + (x - 0.5) * icon.scale for x in span)
            _fill(line, (left, right), COLOR_INDEX[color])
    for left, right in RoundedSquare(icon.corner).spans(y):
        _fill(line, (0.0, left), CLEAR)
        _fill(line, (right, 1.0), CLEAR)
    return line


def _average(samples: bytes) -> bytes:
    """RGBA of one pixel: the mean colour of its visible samples, with their share as the opacity."""
    counts = [samples.count(index) for index in range(len(PALETTE))]
    visible = sum(counts)
    if visible == 0:
        return bytes(4)
    channels = (
        round(sum(count * color[channel] for count, color in zip(counts, PALETTE, strict=True)) / visible)
        for channel in range(3)
    )
    return bytes((*channels, round(255 * visible / len(samples))))


def render_row(icon: Icon, row: int) -> bytes:
    """RGBA bytes of one row of pixels."""
    height = icon.size * SUPERSAMPLE
    lines = [_sample_line(icon, (row * SUPERSAMPLE + i + 0.5) / height) for i in range(SUPERSAMPLE)]
    return b"".join(
        _average(b"".join(line[start : start + SUPERSAMPLE] for line in lines))
        for start in range(0, height, SUPERSAMPLE)
    )


def _png_chunk(kind: bytes, payload: bytes) -> bytes:
    body = kind + payload
    return struct.pack(">I", len(payload)) + body + struct.pack(">I", zlib.crc32(body))


def png(icon: Icon) -> bytes:
    """Draw *icon* and encode it as an 8-bit RGBA PNG."""
    header = struct.pack(">IIBBBBB", icon.size, icon.size, 8, 6, 0, 0, 0)
    # The leading zero of each row is its filter type (none)
    rows = b"".join(b"\x00" + render_row(icon, row) for row in range(icon.size))
    return (
        b"\x89PNG\r\n\x1a\n"
        + _png_chunk(b"IHDR", header)
        + _png_chunk(b"IDAT", zlib.compress(rows, 9))
        + _png_chunk(b"IEND", b"")
    )


def _svg_dome(person: Person, grow: float) -> str:
    left, right = person.body_x - person.body_hw - grow, person.body_x + person.body_hw + grow
    radius = person.body_hw + grow
    return (
        f"M{left:.1f} {BELOW * VIEW_BOX:.0f} L{left:.1f} {person.body_arc_y:.1f}"
        f" A{radius:.1f} {radius:.1f} 0 0 1 {right:.1f} {person.body_arc_y:.1f}"
        f" L{right:.1f} {BELOW * VIEW_BOX:.0f} Z"
    )


def _svg_person(person: Person, gap: float, *, first: bool) -> list[str]:
    head = f'<circle cx="{person.head_x:.1f}" cy="{person.head_y:.1f}"'
    lines: list[str] = []
    if not first:  # Cut a background-coloured gap where this overlaps the person behind
        lines.append(f'{head} r="{person.head_r + gap:.1f}" fill="{BLUE}"/>')
        lines.append(f'<path d="{_svg_dome(person, gap)}" fill="{BLUE}"/>')
    lines.append(f'<path d="{_svg_dome(person, 0.0)}" fill="{WHITE}"/>')
    lines.append(f'{head} r="{person.head_r + gap:.1f}" fill="{BLUE}"/>')
    lines.append(f'{head} r="{person.head_r:.1f}" fill="{WHITE}"/>')
    return lines


def svg() -> str:
    """An SVG of the same shapes as the PNGs (for the favicon; kept as vector since tabs scale it)."""
    view = float(VIEW_BOX)
    scaled = [
        Person(
            p.head_x * view,
            p.head_y * view,
            p.head_r * view,
            p.body_x * view,
            p.body_hw * view,
            p.body_arc_y * view,
        )
        for p in FAMILY
    ]
    body_lines: list[str] = []
    for index, person in enumerate(scaled):
        body_lines += ["  " + line for line in _svg_person(person, GAP * view, first=index == 0)]

    star = " ".join(f"{x * view:.1f},{y * view:.1f}" for x, y in star_points(STAR_X, STAR_Y, STAR_R))
    sparks = "\n".join(
        f'  <line x1="{a[0] * view:.1f}" y1="{a[1] * view:.1f}" x2="{b[0] * view:.1f}" y2="{b[1] * view:.1f}"'
        f' stroke="{STAR}" stroke-width="{SPARK_WIDTH * view:.1f}" stroke-linecap="round"/>'
        for a, b in SPARKS
    )
    people = "\n".join(body_lines)
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {VIEW_BOX} {VIEW_BOX}">\n'
        "  <defs>\n"
        f'    <clipPath id="frame"><rect width="{VIEW_BOX}" height="{VIEW_BOX}" rx="{CORNER * view:.0f}"/></clipPath>\n'
        "  </defs>\n"
        '  <g clip-path="url(#frame)">\n'
        f'  <rect width="{VIEW_BOX}" height="{VIEW_BOX}" fill="{BLUE}"/>\n'
        f"{people}\n"
        f'  <polygon points="{star}" fill="{STAR}"/>\n'
        f"{sparks}\n"
        "  </g>\n"
        "</svg>\n"
    )


def main() -> None:
    for icon in ICONS:
        (OUT / icon.filename).write_bytes(png(icon))
    (OUT / "favicon.svg").write_text(svg(), encoding="utf-8")
    print(f"wrote icons into {OUT}")


if __name__ == "__main__":
    main()
