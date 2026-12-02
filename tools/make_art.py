#!/usr/bin/env python3
"""
Draws Sweat Break's animated icons, every .anim under src/animations, and the two app icons in src/appmeta.

    python3 tools/make_art.py [--sheets <folder>]
    python3 tools/make_art.py --icons [--preview <png> [--old-back <png>]]    (the app icons only)

Every icon is drawn by this code, pixel by pixel, and loops without a seam. The frames are packed with the BUSY Bar
firmware's own encoder (scripts/seq2anim.py of github.com/busy-app/busybar-firmware), so the script needs those
scripts and Pillow:

    BUSY_FIRMWARE_SCRIPTS=<path to busybar-firmware/scripts> python3 tools/make_art.py

--sheets also writes each animation as one enlarged picture, a frame after another, to look at without a bar.

Why animation files: the firmware plays a .anim by itself, 25 frames a second, while the app only names the file.
Redrawing a picture from the app's JavaScript would cost a request to the bar for every frame.
"""

import json
import math
import os
import sys
import tempfile
import types
from pathlib import Path

from PIL import Image

HERE = Path(__file__).resolve().parent
APP = HERE.parent
ENCODER = Path(os.environ.get("BUSY_FIRMWARE_SCRIPTS", APP.parent / ".tools/firmware-encoder/scripts"))
OUT = APP / "src/animations"

FPS = 25
WIDTH, HEIGHT = 12, 14

CLEAR = (0, 0, 0, 0)
COLORS = {
    "W": "#FFFFFF", "w": "#C8D4E8", "Y": "#FFE040", "y": "#FFA020", "L": "#FFF6B0",
    "B": "#40A0FF", "b": "#2060C0", "M": "#60F0C0", "C": "#80E8FF",
    "T": "#FF6090", "t": "#C03060", "O": "#FFB040", "o": "#C07010",
    "G": "#40E070", "g": "#209040", "K": "#FFD040", "k": "#C08010",
    "S": "#A0B0C0", "s": "#607080",
    "P": "#B080FF", "R": "#FF5050", "r": "#C02020",
    "H": "#FFD0A0", "F": "#506070", "D": "#3070D0",
}


def color(letter):
    h = COLORS[letter].lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), 255)


class Frame:
    """One frame of an icon: a small grid of letters, '.' for nothing."""

    def __init__(self):
        self.cells = [["."] * WIDTH for _ in range(HEIGHT)]

    def dot(self, x, y, letter):
        if 0 <= x < WIDTH and 0 <= y < HEIGHT:
            self.cells[y][x] = letter
        return self

    def rows(self, text, dx=0, dy=0):
        """Paints a picture written as rows of letters; '.' leaves what is there."""
        for y, row in enumerate(text.strip("\n").split("\n")):
            for x, letter in enumerate(row):
                if letter != ".":
                    self.dot(x + dx, y + dy, letter)
        return self

    def image(self):
        im = Image.new("RGBA", (WIDTH, HEIGHT), CLEAR)
        for y, row in enumerate(self.cells):
            for x, letter in enumerate(row):
                if letter != ".":
                    im.putpixel((x, y), color(letter))
        return im


# ---------------------------------------------------------------- figures
#
# An exercise is a small figure in motion. A figure is a pose: where its head, neck and hip are, and its arms and
# legs as (elbow, hand) and (knee, foot). The first arm and the first leg are the near ones, drawn brighter. An
# animation moves the figure from one pose to the next, so the motion is smooth however few the pixels.

FLOOR = 13


def pose(head, neck, hip, arms, legs):
    return {"head": head, "neck": neck, "hip": hip, "arms": arms, "legs": legs}


def blend(a, b, t):
    """The pose a share t of the way from a to b."""
    def point(p, q):
        return (p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t)

    def limbs(xs, ys):
        return [(point(x[0], y[0]), point(x[1], y[1])) for x, y in zip(xs, ys)]

    return pose(point(a["head"], b["head"]), point(a["neck"], b["neck"]), point(a["hip"], b["hip"]),
                limbs(a["arms"], b["arms"]), limbs(a["legs"], b["legs"]))


def mirror(p):
    """The pose facing the other way."""
    def point(q):
        return (11 - q[0], q[1])

    def limbs(xs):
        return [(point(x[0]), point(x[1])) for x in xs]

    return pose((10 - p["head"][0], p["head"][1]), point(p["neck"]), point(p["hip"]), limbs(p["arms"]), limbs(p["legs"]))


def lift(p, dy):
    """The pose moved up by dy pixels (down when negative)."""
    def point(q):
        return (q[0], q[1] - dy)

    def limbs(xs):
        return [(point(x[0]), point(x[1])) for x in xs]

    return pose(point(p["head"]), point(p["neck"]), point(p["hip"]), limbs(p["arms"]), limbs(p["legs"]))


def near(value):
    """The nearest pixel, halves up: Python's round() takes halves to the even number, which would make a limb at
    x.5 jump a pixel from one frame to the next."""
    return math.floor(value + 0.5)


def stroke(frame, a, b, letter):
    steps = max(abs(near(b[0]) - near(a[0])), abs(near(b[1]) - near(a[1])), 1)
    for i in range(steps + 1):
        t = i / steps
        frame.dot(near(a[0] + (b[0] - a[0]) * t), near(a[1] + (b[1] - a[1]) * t), letter)


def figure(frame, p, floor=True):
    if floor:
        for x in range(WIDTH):
            frame.dot(x, FLOOR, "F")
    # The far limbs first, in shade; then the body and the near limbs over them.
    for knee, foot in p["legs"][1:]:
        stroke(frame, p["hip"], knee, "D")
        stroke(frame, knee, foot, "D")
    for elbow, hand in p["arms"][1:]:
        stroke(frame, p["neck"], elbow, "D")
        stroke(frame, elbow, hand, "D")
    stroke(frame, p["neck"], p["hip"], "B")
    for knee, foot in p["legs"][:1]:
        stroke(frame, p["hip"], knee, "B")
        stroke(frame, knee, foot, "B")
    for elbow, hand in p["arms"][:1]:
        stroke(frame, p["neck"], elbow, "B")
        stroke(frame, elbow, hand, "B")
    x, y = near(p["head"][0]), near(p["head"][1])
    for dx in (0, 1):
        for dy in (0, 1):
            frame.dot(x + dx, y + dy, "H")
    return frame


def ease(t):
    return (1 - math.cos(math.pi * t)) / 2


def between(a, b, frames, hold=0, extra=None, floor=True):
    """A loop from pose a to pose b and back, resting `hold` frames at each end."""
    out = []
    half = frames // 2
    for t in range(frames):
        there = t < half
        u = t if there else t - half
        moving = max(1, half - hold)
        share = ease(min(1.0, u / moving))
        f = figure(Frame(), blend(a, b, share if there else 1 - share), floor)
        if extra:
            extra(f, t, share if there else 1 - share)
        out.append(f)
    return out


def through(keys, floor=True, extra=None):
    """A loop through poses: keys are (pose, frames to reach the next one); the last goes back to the first."""
    out = []
    for i, (p, frames) in enumerate(keys):
        q = keys[(i + 1) % len(keys)][0]
        for t in range(frames):
            f = figure(Frame(), blend(p, q, ease(t / frames)), floor)
            if extra:
                extra(f, len(out))
            out.append(f)
    return out


# Side views face right unless the exercise is done lying down, where the head is on the left.
STAND = pose((5, 1), (6, 3.5), (6, 8), [((6.5, 5.5), (6.5, 7.5))], [((6, 10), (6, 12))])
SQUAT_UP = pose((5, 1), (6, 3.5), (6, 8), [((7.5, 5), (9, 5))], [((6, 10), (6, 12))])
SQUAT_DOWN = pose((4, 4), (5, 6.5), (3.5, 10), [((7, 7.5), (9, 7))], [((7, 10), (6, 12))])
AIR = pose((5, 0), (6, 2.5), (6, 6.5), [((7, 1.5), (7.5, 0))], [((6, 8.5), (6, 10.5))])
PUSH_UP = pose((0, 5), (2.5, 7), (7, 8.5), [((2.5, 9.5), (2.5, 12))], [((9, 10), (11, 12))])
PUSH_DOWN = pose((0, 8), (2.5, 10), (7, 10.5), [((4.5, 9), (2.5, 12))], [((9, 11), (11, 12))])
# The front view: both arms and both legs show.
FRONT = pose((5, 1), (5.5, 3.5), (5.5, 8), [((4, 5.5), (3.5, 7.5)), ((7, 5.5), (7.5, 7.5))],
             [((5, 10), (5, 12)), ((6, 10), (6, 12))])


def pushup():
    """Push-ups: down and up."""
    return between(PUSH_UP, PUSH_DOWN, 30, hold=2), []


def plank():
    """Plank: held on the forearms, with the effort showing."""
    hold = pose((0, 7), (2.5, 9), (7, 9.5), [((2.5, 12), (5, 12))], [((9, 10.7), (11, 12))])
    sag = pose((0, 7), (2.5, 9), (7, 10), [((2.5, 12), (5, 12))], [((9, 11), (11, 12))])

    def sweat(f, t, _share):
        drop = (t % 30) // 5
        if drop < 4:
            f.dot(3, 4 + drop, "C")

    return between(hold, sag, 60, hold=10, extra=sweat), []


def squat():
    """Squats: down and up, arms out for balance."""
    return between(SQUAT_UP, SQUAT_DOWN, 32, hold=2), []


def lunge():
    """Lunges: a long step, the back knee to the floor."""
    up = pose((5, 1), (6, 3.5), (6, 8), [((6, 5.5), (6.5, 7.5))], [((7, 10), (8, 12)), ((5, 10), (4, 12))])
    down = pose((5, 3), (6, 5.5), (6, 9.5), [((6, 7.5), (6.5, 9.5))], [((9, 9.5), (9, 12)), ((4, 12), (1.5, 11.5))])
    return between(up, down, 32, hold=2), []


def bridge():
    """Glute bridge: lying down, the hips lifted."""
    down = pose((0, 10), (2.5, 11.5), (6, 11.5), [((4, 12), (6, 12))], [((8.5, 9.5), (10, 12))])
    up = pose((0, 10), (2.5, 11), (6, 8.5), [((4, 12), (6, 12))], [((9, 9), (10, 12))])
    return between(down, up, 36, hold=4), []


def situp():
    """Sit-ups: from lying down to sitting, knees bent."""
    down = pose((0, 10), (2.5, 11.5), (6.5, 12), [((4, 10.5), (5.5, 10))], [((8.5, 9.5), (10.5, 12))])
    up = pose((4, 5.5), (5.5, 8), (6.5, 12), [((7, 8.5), (8.5, 9))], [((8.5, 9.5), (10.5, 12))])
    return between(down, up, 32, hold=2), []


def legraise():
    """Leg raises: lying flat, the legs lifted straight."""
    down = pose((0, 10), (2.5, 11.5), (7, 12), [((4, 12), (6, 12))], [((9, 12), (11, 12))])
    up = pose((0, 10), (2.5, 11.5), (7, 12), [((4, 12), (6, 12))], [((7.5, 9.5), (8, 7))])
    return between(down, up, 34, hold=3), []


def jack():
    """Jumping jacks: arms up and feet apart, then together."""
    wide = pose((5, 0), (5.5, 2.5), (5.5, 7), [((3, 1.5), (1.5, 0)), ((8, 1.5), (9.5, 0))],
                [((3.5, 9.5), (2, 12)), ((7.5, 9.5), (9, 12))])
    return between(FRONT, wide, 20, hold=1), []


def burpee():
    """Burpees: down to the floor, out to a plank, back in and up into a jump."""
    crouch = pose((5, 6), (6, 8), (3.5, 10.5), [((7.5, 10), (8, 12))], [((6.5, 10), (5.5, 12))])
    out = mirror(PUSH_UP)
    return through([(STAND, 6), (crouch, 6), (out, 8), (crouch, 6), (AIR, 6), (STAND, 4)]), []


def run():
    """High knees, butt kicks and running in place: the knees up in turn, the arms pumping."""
    one = pose((5, 1), (6, 3.5), (6, 8), [((7.5, 5.5), (8.5, 4)), ((4.5, 5.5), (4, 7))],
               [((8.5, 8), (8, 10.5)), ((6, 10), (5.5, 12))])
    two = pose((5, 1), (6, 3.5), (6, 8), [((4.5, 5.5), (4, 7)), ((7.5, 5.5), (8.5, 4))],
               [((6, 10), (5.5, 12)), ((8.5, 8), (8, 10.5))])
    return between(one, two, 14), []


def pike():
    """Pike push-ups: hips high, the head lowered to the floor between the hands and pushed back up."""
    up = pose((1, 8), (3.5, 8.5), (6.5, 4), [((3.2, 10.2), (3, 12))], [((8.3, 8), (10, 12))])
    down = pose((1, 10), (3.5, 10.5), (6.5, 4.5), [((5, 10.2), (3, 12))], [((8.3, 8.2), (10, 12))])
    return between(up, down, 32, hold=2), []


def backraise():
    """Back raise: lying face down, the arms and the legs lifted off the floor and held."""
    flat = pose((2, 9.5), (4.5, 11.5), (8, 12), [((2.5, 12), (0.5, 12))], [((9.7, 12), (11, 12))])
    lifted = pose((2, 7.5), (4.5, 10), (8, 12), [((2.5, 9), (0.5, 8))], [((9.7, 10.5), (11, 9))])
    return between(flat, lifted, 40, hold=6), []


def toetouch():
    """Toe touch: from standing, folded forward with the hands down to the feet."""
    stand = pose((5, 1), (6, 3.5), (6, 8), [((6.5, 5.5), (6.5, 7.5))], [((6, 10), (6, 12))])
    folded = pose((8, 9), (8.5, 8.5), (4.5, 7), [((8.5, 10.5), (8, 12))], [((5.2, 9.5), (6, 12))])
    return between(stand, folded, 60, hold=10), []


def cobra():
    """Cobra stretch: lying face down, the chest pushed up on straight arms, the legs left on the floor."""
    flat = pose((0, 9.5), (3, 11.5), (7, 12), [((4, 12), (3, 12))], [((9, 12), (11, 12))])
    lifted = pose((1, 5), (3, 7.5), (7, 11.5), [((3, 10), (3, 12))], [((9, 12), (11, 12))])
    return between(flat, lifted, 60, hold=10), []


def breaths():
    """Deep breaths: standing, the arms raised overhead on the way in and lowered on the way out."""
    low = pose((5, 1), (5.5, 3.5), (5.5, 8), [((4, 5.5), (3.5, 7.5)), ((7, 5.5), (7.5, 7.5))],
               [((5, 10), (5, 12)), ((6, 10), (6, 12))])
    out = pose((5, 1), (5.5, 3.5), (5.5, 8), [((3, 3.5), (1, 3.5)), ((8, 3.5), (10, 3.5))],
               [((5, 10), (5, 12)), ((6, 10), (6, 12))])
    high = pose((5, 1), (5.5, 3.5), (5.5, 8), [((4, 1.5), (4, 0)), ((7, 1.5), (7, 0))],
                [((5, 10), (5, 12)), ((6, 10), (6, 12))])
    # In through the arms out wide and up, a hold, and out the same way: slow enough to breathe with.
    return through([(low, 25), (out, 25), (high, 12), (high, 25), (out, 25), (low, 12)]), []


def heart():
    """Rest: a heart, beating."""
    frames = []
    for t in range(30):
        big = t % 30 < 6 or 10 <= t % 30 < 14
        f = Frame()
        if big:
            f.rows("""
.RRR...RRR.
RRRRR.RRRRR
RRRRRRRRRRR
RRRRRRRRRRR
.RRRRRRRRR.
..RRRRRRR..
...RRRRR...
....RRR....
.....R.....
""", 0, 2)
        else:
            f.rows("""
.RR...RR.
RRRR.RRRR
RRRRRRRRR
.RRRRRRR.
..RRRRR..
...RRR...
....R....
""", 1, 4)
        f.dot(2 if big else 3, 4 if big else 5, "L")
        frames.append(f)
    return frames, []


# Arms up in a V for the finish: the figure bounces on its toes, arms rising higher at the top of each bounce.
CHEER_LOW = pose((5, 2), (5.5, 4.5), (5.5, 8.5), [((3.5, 3.5), (1.5, 2)), ((7.5, 3.5), (9.5, 2))],
                 [((4.5, 10.5), (4, 12)), ((6.5, 10.5), (7, 12))])
CHEER_HIGH = lift(pose((5, 2), (5.5, 4.5), (5.5, 8.5), [((3.5, 2.5), (2, 0.5)), ((7.5, 2.5), (9, 0.5))],
                       [((5, 10.5), (4.5, 12)), ((6, 10.5), (6.5, 12))]), 1)

# Confetti: (column, where in its fall it starts, colour). Each piece falls a pixel every two frames and comes
# round again after FALL pixels, so the 48-frame loop has no seam.
CONFETTI = ((0, 0, "K"), (2, 13, "T"), (4, 6, "M"), (7, 19, "Y"), (9, 3, "C"), (11, 10, "G"), (1, 21, "P"), (10, 16, "O"))
FALL = 24


def cheer():
    """All done: a figure cheering, arms up, under falling confetti."""
    frames = []
    bounce = 24
    for t in range(2 * bounce):
        u = t % bounce
        share = ease(u / (bounce / 2)) if u < bounce // 2 else ease(1 - (u - bounce // 2) / (bounce / 2))
        f = figure(Frame(), blend(CHEER_LOW, CHEER_HIGH, share))
        for x, start, letter in CONFETTI:
            y = (start + t // 2) % FALL - 6
            # Behind the figure: a piece shows only where nothing else is drawn.
            if 0 <= y < FLOOR and f.cells[y][x] == ".":
                f.dot(x, y, letter)
        frames.append(f)
    return frames, []


def plus():
    """Add an exercise: a plus that pulses."""
    frames = []
    for t in range(30):
        reach = 4 if t % 30 < 15 else 3
        f = Frame()
        for d in range(-reach, reach + 1):
            for w in (0, 1):
                f.dot(5 + d + (1 if d >= 0 else 0), 6 + w, "G")
                f.dot(5 + w, 6 + d + (1 if d >= 0 else 0), "G")
        frames.append(f)
    return frames, []


def cross():
    """Remove or delete: a cross that pulses."""
    frames = []
    for t in range(30):
        reach = 4 if t % 30 < 15 else 3
        f = Frame()
        for d in range(-reach, reach + 1):
            for w in (0, 1):
                f.dot(5 + d + w, 7 + d, "R")
                f.dot(5 + d + w, 7 - d, "R")
        frames.append(f)
    return frames, []


def rounds():
    """Rounds: two arrows going round."""
    frames = []
    ring = [(5, 2), (6, 2), (7, 3), (8, 4), (9, 5), (9, 6), (9, 7), (9, 8), (8, 9), (7, 10), (6, 11), (5, 11),
            (4, 10), (3, 9), (2, 8), (2, 7), (2, 6), (2, 5), (3, 4), (4, 3)]
    for t in range(40):
        f = Frame()
        turn = t // 2
        for i, (x, y) in enumerate(ring):
            lit = (i - turn) % len(ring)
            f.dot(x, y, "G" if lit < 7 or 10 <= lit < 17 else "g")
        frames.append(f)
    return frames, []


def pencil():
    """Name a workout: a pencil writes a line, which grows and starts again."""
    frames = []
    for t in range(36):
        jig = 1 if t % 6 < 3 else 0
        along = t // 6
        f = Frame().rows("""
.......TT
......TTt
.....YYt.
....YYy..
...YYy...
..YYy....
.oYy.....
.oo......
s........
""", 1 + along // 2, 1 - jig)
        for x in range(0, 2 + along):
            f.dot(x, 11, "s")
        frames.append(f)
    return frames, []


ICONS = {
    "pushup": pushup, "plank": plank, "squat": squat, "lunge": lunge, "bridge": bridge, "situp": situp,
    "legraise": legraise, "jack": jack, "burpee": burpee, "run": run,
    "pike": pike, "backraise": backraise, "toetouch": toetouch, "cobra": cobra, "breaths": breaths,
    "heart": heart, "cheer": cheer, "plus": plus, "cross": cross, "rounds": rounds,
    "pencil": pencil,
}

# ---------------------------------------------------------------- packing


def encoder():
    """The firmware's converter. Its command line part wants colorlog, which the converter itself does not use."""
    sys.modules.setdefault("colorlog", types.ModuleType("colorlog"))
    sys.path.insert(0, str(ENCODER))
    try:
        from seq2anim import BSBAnimConverter
    except ImportError as e:
        raise SystemExit(f"The firmware's encoder was not found in {ENCODER} ({e}). Set BUSY_FIRMWARE_SCRIPTS.")
    return BSBAnimConverter()


def save_anim(convert, name, frames, sections):
    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / f"{name}.anim"
    with tempfile.TemporaryDirectory(prefix="sets-art-") as tmp:
        folder = Path(tmp)
        for i, frame in enumerate(frames):
            frame.image().save(folder / f"frame_{i}.png")
        meta = {"fps": FPS, "color_mode": "argb8888", "sections": [{"name": n, "start": a, "end": b} for n, a, b in sections]}
        (folder / "meta.json").write_text(json.dumps(meta))
        convert.convert_dir(folder, path)
    print(f"  {path.relative_to(APP)}: {len(frames)} frames, {path.stat().st_size} bytes")


def save_sheet(folder, name, frames, scale=8, step=2):
    """Every `step`-th frame side by side on black, enlarged."""
    shown = frames[::step]
    per_row = 12
    rows = math.ceil(len(shown) / per_row)
    sheet = Image.new("RGBA", (per_row * (WIDTH + 1) * scale, rows * (HEIGHT + 1) * scale), (0, 0, 0, 255))
    for i, frame in enumerate(shown):
        im = frame.image().resize((WIDTH * scale, HEIGHT * scale), Image.NEAREST)
        sheet.alpha_composite(im, ((i % per_row) * (WIDTH + 1) * scale, (i // per_row) * (HEIGHT + 1) * scale))
    folder.mkdir(parents=True, exist_ok=True)
    sheet.save(folder / f"{name}.png")


def save_overview(folder, drawn, scale=6, shown=6):
    """Every icon on one sheet: a row each, `shown` frames spread over its loop."""
    sheet = Image.new("RGBA", (shown * (WIDTH + 1) * scale, len(drawn) * (HEIGHT + 1) * scale), (0, 0, 0, 255))
    for row, frames in enumerate(drawn.values()):
        for i in range(shown):
            im = frames[i * len(frames) // shown].image().resize((WIDTH * scale, HEIGHT * scale), Image.NEAREST)
            sheet.alpha_composite(im, (i * (WIDTH + 1) * scale, row * (HEIGHT + 1) * scale))
    folder.mkdir(parents=True, exist_ok=True)
    sheet.save(folder / "overview.png")


# ---------------------------------------------------------------- the app icons
#
# A trainer seen from the side, toe to the right, chosen over a stopwatch and a water bottle. Front,
# 8x8: three materials (a red upper, white laces and toe cap, a grey sole), each in three tones lit from the top
# right, so the heel on the left is in shade. Back, 11x11: the same shoe in the one gray BUSY asks for, the sole
# set apart by a clear row.

ICON_TONES = {
    # red upper: light, base, shade
    "R": (0xFF, 0x80, 0x70), "r": (0xE8, 0x40, 0x38), "q": (0x98, 0x20, 0x20),
    # white laces and toe cap
    "W": (0xFF, 0xFF, 0xFF), "w": (0xD8, 0xDC, 0xE4), "u": (0xA8, 0xB0, 0xBC),
    # grey sole
    "V": (0xD0, 0xD4, 0xDC), "v": (0x98, 0xA0, 0xAC), "x": (0x60, 0x68, 0x74),
}

ICON_FRONT = (
    "........",
    ".rR.....",
    ".rRW....",
    "qrRwW...",
    "qrRRwWR.",
    "qrrRRRRW",
    "xvvvvvVV",
    "........",
)

ICON_BACK = (
    "...........",
    "..##.......",
    "..###......",
    ".####......",
    ".######....",
    ".########..",
    ".#########.",
    "###########",
    "...........",
    "###########",
    "...........",
)

OLD_ICON_FRONT = ("B..HH..B", ".B.HH.B.", "..BBBB..", "...BB...", "...BB...", "..L..L..", ".L....L.", "L......L")
OLD_TONES = {"H": (0xFF, 0xD0, 0xA0), "B": (0x40, 0xA0, 0xFF), "L": (0x30, 0x70, 0xD0)}


def icon_image(rows, tones):
    im = Image.new("RGBA", (len(rows[0]), len(rows)), CLEAR)
    for y, row in enumerate(rows):
        for x, mark in enumerate(row):
            if mark in tones:
                im.putpixel((x, y), (*tones[mark], 255))
    return im


def save_icons(preview=None):
    """Writes src/appmeta's two icons: the front in color, the back in gray with full or no opacity."""
    meta = APP / "src/appmeta"
    icon_image(ICON_FRONT, ICON_TONES).save(meta / "icon_front_8x8.png")
    back = Image.new("LA", (11, 11), (0, 0))
    for y, row in enumerate(ICON_BACK):
        for x, mark in enumerate(row):
            if mark == "#":
                back.putpixel((x, y), (0x88, 255))
    back.save(meta / "icon_back_11x11.png")
    print("  src/appmeta/icon_front_8x8.png, src/appmeta/icon_back_11x11.png")
    if preview:
        old_back = Image.open(preview["old_back"]).convert("RGBA") if preview.get("old_back") else None
        scale, pad = 8, 16
        tiles = [
            ("old front", icon_image(OLD_ICON_FRONT, OLD_TONES)),
            ("new front", icon_image(ICON_FRONT, ICON_TONES)),
            ("old back", old_back),
            ("new back", back.convert("RGBA")),
        ]
        sheet = Image.new("RGBA", (pad + len(tiles) * (11 * scale + pad), 11 * scale + 2 * pad), (0, 0, 0, 255))
        for i, (_label, im) in enumerate(tiles):
            if im is None:
                continue
            big = im.resize((im.width * scale, im.height * scale), Image.NEAREST)
            sheet.alpha_composite(big, (pad + i * (11 * scale + pad), pad + (11 - im.height) * scale // 2))
        sheet.save(preview["path"])
        print(f"  {preview['path']}")


def main():
    args = sys.argv[1:]
    if "--icons" in args:
        # Only the app icons; with --preview <png> [--old-back <png>], also a sheet of the old and new side by side.
        preview = None
        if "--preview" in args:
            preview = {"path": args[args.index("--preview") + 1]}
            if "--old-back" in args:
                preview["old_back"] = args[args.index("--old-back") + 1]
        save_icons(preview)
        return
    sheets = Path(args[args.index("--sheets") + 1]) if "--sheets" in args else None
    save_icons()
    convert = encoder()
    drawn = {}
    for name, draw in ICONS.items():
        frames, sections = draw()
        drawn[name] = frames
        save_anim(convert, name, frames, sections)
        if sheets:
            save_sheet(sheets, name, frames)
    if sheets:
        save_overview(sheets, drawn)


if __name__ == "__main__":
    main()
