#!/usr/bin/env python3
"""
Makes Sweat Break's sounds: every .snd under src/sounds.

    python3 tools/make_sounds.py

A .snd file is plain sound samples with no header: 16-bit, little-endian, one channel, 44100 a second (what the
BUSY Bar firmware's own converter, scripts/audio.py, writes). The sounds here are simple tones, so they are
computed outright; nothing else is needed, not even the firmware.

The beep is played three times, at 3, 2 and 1 seconds before a clock runs out; then comes the tone that says what
begins: work, a rest, or the end of the workout. The edge note is soft and low: a turn of the wheel that goes no
further (a clock at its last second, reps or a value at its limit, an exercise moved to an end) or a press that does
nothing there. EDGE_VOLUME puts it in the "soft" range of the BUSY Bar apps, -24 to -17 dBFS at its loudest 100 ms
(check with .tools/sound_levels.py of the contest project).
"""

import math
import struct
from pathlib import Path

RATE = 44100
OUT = Path(__file__).resolve().parent.parent / "src/sounds"

# Notes, in Hz.
BEEP = 880.0
GO = 1318.5
REST_HIGH, REST_LOW = 659.3, 440.0
DONE = (523.3, 659.3, 784.0, 1046.5)
EDGE = 164.8
EDGE_VOLUME = 0.17


def tone(hz, seconds, volume=0.6):
    """A tone with a soft start and end, and a little of its octave so a small speaker carries it."""
    count = int(RATE * seconds)
    fade_in, fade_out = int(RATE * 0.004), int(RATE * 0.03)
    samples = []
    for i in range(count):
        envelope = min(1.0, i / fade_in, (count - i) / fade_out)
        wave = math.sin(2 * math.pi * hz * i / RATE) + 0.25 * math.sin(4 * math.pi * hz * i / RATE)
        samples.append(volume * envelope * wave / 1.25)
    return samples


def silence(seconds):
    return [0.0] * int(RATE * seconds)


def at(parts):
    """Lays sounds on a timeline: parts are (start in seconds, samples)."""
    length = max(int(RATE * start) + len(samples) for start, samples in parts)
    out = [0.0] * length
    for start, samples in parts:
        offset = int(RATE * start)
        for i, value in enumerate(samples):
            out[offset + i] += value
    return out


def go():
    return tone(GO, 0.5)


def rest():
    return at([(0, tone(REST_HIGH, 0.18)), (0.2, tone(REST_LOW, 0.35))])


def done():
    return at([(i * 0.13, tone(hz, 0.5 if i == len(DONE) - 1 else 0.12)) for i, hz in enumerate(DONE)])


def edge():
    """A short low E, quick to fade: a soft knock that says "no further"."""
    return tone(EDGE, 0.09, EDGE_VOLUME)


SOUNDS = {
    "beep": tone(BEEP, 0.12),
    "go": go(),
    "rest": rest(),
    "done": done(),
    "edge": edge(),
}


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for name, samples in SOUNDS.items():
        data = b"".join(struct.pack("<h", int(max(-1.0, min(1.0, value)) * 32767)) for value in samples)
        (OUT / f"{name}.snd").write_bytes(data)
        print(f"  src/sounds/{name}.snd: {len(samples) / RATE:.2f} s, {len(data)} bytes")


if __name__ == "__main__":
    main()
