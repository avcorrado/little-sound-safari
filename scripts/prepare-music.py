"""Create a quiet original pentatonic music loop, dedicated to CC0."""

import math
from pathlib import Path
import struct
import subprocess
import tempfile
import wave

ROOT = Path(__file__).resolve().parents[1]
RATE = 44100
BEAT = 0.45
MELODY = [72, 76, 79, 81, 79, 76, 74, 72, 74, 76, 79, 76, 74, 72, 69, 67,
          72, 74, 76, 79, 81, 79, 76, 74, 76, 74, 72, 69, 67, 69, 72, 67]
CHORDS = [(48, 55, 60), (45, 52, 57), (53, 60, 65), (55, 62, 67)]


def frequency(note):
    return 440 * 2 ** ((note - 69) / 12)


def main():
    duration = len(MELODY) * BEAT
    frames = round(duration * RATE)
    signal = [0.0] * frames
    for step, note in enumerate(MELODY):
        start = round(step * BEAT * RATE)
        tone = frequency(note)
        for index in range(round(1.7 * RATE)):
            age = index / RATE
            envelope = min(age / 0.015, 1) * math.exp(-age * 3.8)
            sample = math.sin(2 * math.pi * tone * age) + 0.25 * math.sin(4 * math.pi * tone * age)
            signal[(start + index) % frames] += sample * envelope * 0.13
    for bar in range(4):
        start = round(bar * BEAT * 8 * RATE)
        for note in CHORDS[bar]:
            tone = frequency(note)
            for index in range(round(BEAT * 8 * RATE)):
                age = index / RATE
                envelope = math.sin(math.pi * age / (BEAT * 8)) ** 2
                signal[start + index] += math.sin(2 * math.pi * tone * age) * envelope * 0.018
    for step in range(len(MELODY)):
        start = round(step * BEAT * RATE)
        for index in range(round(0.18 * RATE)):
            age = index / RATE
            # Soft woodblock rhythm and a rounded bass pulse, with no sharp hiss.
            signal[(start + index) % frames] += (
                math.sin(2 * math.pi * 900 * age) * math.exp(-age * 55) * 0.035
                + math.sin(2 * math.pi * 100 * age) * math.exp(-age * 22) * 0.045
            ) * min(age / 0.003, 1)
    with tempfile.TemporaryDirectory() as temporary:
        source = Path(temporary) / "music.wav"
        with wave.open(str(source), "wb") as output:
            output.setparams((1, 2, RATE, 0, "NONE", "not compressed"))
            output.writeframes(b"".join(struct.pack("<h", round(value * 32767)) for value in signal))
        subprocess.run([
            "ffmpeg", "-hide_banner", "-loglevel", "error", "-y",
            "-i", str(source), "-af", "loudnorm=I=-24:TP=-6:LRA=4",
            "-ar", "44100", "-codec:a", "libmp3lame", "-b:a", "192k",
            "-map_metadata", "-1", str(ROOT / "audio" / "music.mp3"),
        ], check=True)
    print("Created original quiet music loop", flush=True)


if __name__ == "__main__":
    main()
