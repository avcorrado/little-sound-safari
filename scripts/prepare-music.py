"""Compose an original upbeat family music loop, dedicated to CC0."""

import math
from pathlib import Path
import random
import struct
import subprocess
import tempfile
import wave

ROOT = Path(__file__).resolve().parents[1]
RATE = 44100
BEAT = 60 / 116
CHORDS = [(60, 64, 67, 72), (55, 59, 62, 67), (57, 60, 64, 69), (53, 57, 60, 65)]
MELODY = [
    76, 79, 81, 79, 76, 72, 74, None,
    74, 79, 83, 81, 79, 74, 71, None,
    72, 76, 81, 79, 76, 72, 69, None,
    72, 77, 76, 74, 72, None, 69, 72,
    76, 79, 84, None, 83, 81, 79, 76,
    74, 79, 83, 81, 79, None, 74, 71,
    72, 76, 81, 79, 76, 72, 69, 72,
    77, 76, 74, 72, 69, 67, 71, 74,
]


def frequency(note):
    return 440 * 2 ** ((note - 69) / 12)


def main():
    frames = round(32 * BEAT * RATE)
    signal = [0.0] * frames
    randomizer = random.Random(12)

    def tone(at, note, duration, level, instrument):
        start = round(at * RATE)
        fundamental = frequency(note)
        for index in range(round(duration * RATE)):
            age = index / RATE
            phase = 2 * math.pi * fundamental * age
            if instrument == "pluck":
                envelope = min(age / 0.004, 1) * math.exp(-age * 9)
                sample = sum(math.sin(phase * harmonic) / harmonic ** 1.7 for harmonic in range(1, 7))
            elif instrument == "bell":
                envelope = min(age / 0.006, 1) * math.exp(-age * 8)
                sample = math.sin(phase) + 0.2 * math.sin(phase * 2.76) * math.exp(-age * 9)
            else:
                envelope = min(age / 0.012, 1) * math.exp(-age * 7)
                sample = math.sin(phase) + 0.15 * math.sin(phase * 2)
            signal[(start + index) % frames] += sample * envelope * level

    for step, note in enumerate(MELODY):
        if note is not None:
            tone(step * BEAT / 2, note, 0.5, 0.075, "bell")
    for bar in range(8):
        chord = CHORDS[bar % 4]
        for beat in range(4):
            at = (bar * 4 + beat) * BEAT
            for string, note in enumerate(chord):
                tone(at + string * 0.009, note, 0.65, 0.028, "pluck")
            for string, note in enumerate(reversed(chord)):
                tone(at + BEAT * 0.65 + string * 0.006, note, 0.35, 0.012, "pluck")
            tone(at, chord[0] - 24 if beat % 2 == 0 else chord[2] - 24, 0.4, 0.07, "bass")
            for index in range(round(0.13 * RATE)):
                age = index / RATE
                attack = min(age / 0.003, 1)
                # Rounded kick and handclap keep the rhythm soft at toddler volumes.
                kick = math.sin(2 * math.pi * (68 * age + 1.5 * (1 - math.exp(-age * 24))))
                clap = randomizer.uniform(-1, 1) * 0.045 if beat % 2 else 0
                value = kick * math.exp(-age * 32) * 0.05 + clap * math.exp(-age * 42)
                signal[(round(at * RATE) + index) % frames] += value * attack

    with tempfile.TemporaryDirectory() as temporary:
        source = Path(temporary) / "music.wav"
        with wave.open(str(source), "wb") as output:
            output.setparams((1, 2, RATE, 0, "NONE", "not compressed"))
            output.writeframes(b"".join(struct.pack("<h", round(value * 32767)) for value in signal))
        subprocess.run([
            "ffmpeg", "-hide_banner", "-loglevel", "error", "-y",
            "-i", str(source), "-af", "lowpass=f=6500,loudnorm=I=-27:TP=-8:LRA=4",
            "-ar", "44100", "-codec:a", "libmp3lame", "-b:a", "192k",
            "-map_metadata", "-1", str(ROOT / "audio" / "music.mp3"),
        ], check=True)
    print("Created original 116 BPM family music loop with plucked chords, bells, bass, and percussion")


if __name__ == "__main__":
    main()
