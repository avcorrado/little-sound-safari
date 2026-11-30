"""Download attributed ESC recordings and prepare short, volume matched MP3s."""

import json
import math
from pathlib import Path
import struct
import subprocess
import tempfile
from urllib.request import urlretrieve
import wave

ROOT = Path(__file__).resolve().parents[1]
AUDIO = ROOT / "audio"
RECORDINGS = [
    ("dog", "1-100032-A-0", "nfrae", "100032", "CC0"),
    ("cat", "1-34094-A-5", "sazman", "34094", "CC BY"),
    ("cow", "1-16568-A-3", "acclivity", "16568", "CC BY NC"),
    ("sheep", "1-121951-A-8", "odilonmarcenaro", "121951", "CC0"),
    ("pig", "1-208757-A-2", "felix.blume", "208757", "CC0"),
    ("frog", "1-15689-A-4", "reinsamba", "15689", "CC BY"),
    ("rooster", "1-26806-A-1", "jimblodget", "26806", "CC BY"),
    ("hen", "1-18074-A-6", "acclivity", "18074", "CC BY NC"),
    ("car", "1-17124-A-43", "cognito perceptu", "17124", "CC0"),
    ("train", "1-119125-A-45", "Benboncan", "119125", "CC BY"),
    ("plane", "1-11687-A-47", "Bram", "11687", "CC BY"),
    ("helicopter", "1-172649-A-40", "senorstudy", "172649", "CC0"),
    ("emergency", "1-31482-A-42", "dobroide", "31482", "CC BY"),
]


def convert(source, target):
    subprocess.run([
        "ffmpeg", "-hide_banner", "-loglevel", "error", "-y",
        "-i", str(source), "-t", "5", "-af",
        "loudnorm=I=-20:TP=-3:LRA=7,afade=t=in:d=0.04,afade=t=out:st=4.8:d=0.2",
        "-ac", "1", "-ar", "44100", "-codec:a", "libmp3lame",
        "-b:a", "96k", "-map_metadata", "-1", str(target),
    ], check=True)


def main():
    AUDIO.mkdir(exist_ok=True)
    sources = []
    with tempfile.TemporaryDirectory() as temporary:
        temporary = Path(temporary)
        for name, recording, author, source_id, license_name in RECORDINGS:
            url = f"https://raw.githubusercontent.com/karolpiczak/ESC-50/master/audio/{recording}.wav"
            original = temporary / f"{name}.wav"
            urlretrieve(url, original)
            convert(original, AUDIO / f"{name}.mp3")
            sources.append({
                "id": name, "author": author, "originalLicense": license_name,
                "source": f"https://freesound.org/s/{source_id}/",
                "datasetFile": f"{recording}.wav", "download": url,
                "changes": "Converted to mono MP3, volume matched, with gentle edge fades.",
            })
            print(f"Prepared {name}", flush=True)

        bell = temporary / "bicycle.wav"
        rate = 44100
        with wave.open(str(bell), "wb") as output:
            output.setparams((1, 2, rate, 0, "NONE", "not compressed"))
            samples = []
            for index in range(rate * 3):
                time = index / rate
                value = 0
                for onset in (0.12, 0.9):
                    age = time - onset
                    if age >= 0:
                        envelope = min(age / 0.006, 1) * math.exp(-age * 5)
                        value += envelope * (math.sin(2 * math.pi * 1400 * age)
                                             + 0.4 * math.sin(2 * math.pi * 2160 * age))
                samples.append(struct.pack("<h", round(value * 11000)))
            output.writeframes(b"".join(samples))
        convert(bell, AUDIO / "bicycle.mp3")
    sources.append({
        "id": "bicycle", "author": "Little Sound Safari",
        "originalLicense": "CC0", "source": None,
        "changes": "Original synthesised bicycle bell, released under CC0 1.0.",
    })
    (AUDIO / "sources.json").write_text(json.dumps(sources, indent=2) + "\n")


if __name__ == "__main__":
    main()
