"""Download attributed ESC recordings and prepare short, volume matched MP3s."""

import json
import math
from array import array
from pathlib import Path
import struct
import subprocess
import tempfile
from urllib.parse import quote
from urllib.request import Request, urlopen
import wave

ROOT = Path(__file__).resolve().parents[1]
AUDIO = ROOT / "audio"
RECORDINGS = [
    ("dog", "1-100032-A-0", "nfrae", "100032", "CC0"),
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
    ("bird", "1-100038-A-14", "soundbytez", "100038", "CC BY"),
    ("crow", "1-56233-A-9", "Q.K.", "56233", "CC0"),
    ("bee", "1-73585-A-7", "J.Zazvurek", "73585", "CC BY"),
    ("cricket", "1-57316-A-13", "J - Luc", "57316", "CC BY"),
    ("truck", "1-18527-A-44", "Corsica_S", "18527", "CC BY"),
]
COMMONS = [
    ("cat", "Meow of a Siamese cat - freemaster2.wav", "8/81/Meow_of_a_Siamese_cat_-_freemaster2.wav",
     "freemaster2", "CC0"),
    ("horse", "Wiehern.ogg", "d/db/Wiehern.ogg", "Hü", "Public domain"),
    ("elephant", "Elephant voice - trumpeting.ogg", "4/40/Elephant_voice_-_trumpeting.ogg", "தகவலுழவன்", "CC0"),
    ("lion", "Lion sound effect.wav", "0/0c/Lion_sound_effect.wav", "Zagzav12", "CC0"),
    ("donkey", "157763 felix-blume a-donkey-is-braying-in-his-enclosure-in-south-of-france.wav",
     "2/25/157763_felix-blume_a-donkey-is-braying-in-his-enclosure-in-south-of-france.wav", "felix-blume", "CC0"),
    ("owl", "Strix aluco - Tawny Owl XC563348.mp3", "6/64/Strix_aluco_-_Tawny_Owl_XC563348.mp3",
     "Alvaro Ortiz Troncoso", "CC BY SA 4.0"),
    ("motorbike", "Yamaha RX-100 accelerates to top speed.ogg", "b/b9/Yamaha_RX-100_accelerates_to_top_speed.ogg",
     "Marianoberna", "CC BY SA 4.0"),
    ("ship", "Cruise ship Albatros ship horn.ogg", "0/07/Cruise_ship_Albatros_ship_horn.ogg",
     "Tvabutzku1234", "CC0"),
    ("duck", "Anas platyrhynchos - Mallard XC112828.mp3", "2/28/Anas_platyrhynchos_-_Mallard_XC112828.mp3",
     "Jonathon Jongsma", "CC BY SA 3.0"),
    ("bus", "Merced The Bus Gillig engine start.ogg", "4/4c/Merced_The_Bus_Gillig_engine_start.ogg",
     "Evan0512", "CC BY SA 4.0"),
]


def download(url, target):
    request = Request(url, headers={"User-Agent": "LittleSoundSafari/1.1 (https://github.com/avcorrado/little-sound-safari)"})
    with urlopen(request, timeout=60) as response:
        target.write_bytes(response.read())


def convert(source, target):
    preview = subprocess.run([
        "ffmpeg", "-hide_banner", "-loglevel", "error", "-i", str(source),
        "-f", "f32le", "-ac", "1", "-ar", "8000", "-",
    ], check=True, capture_output=True).stdout
    samples = array("f")
    samples.frombytes(preview)
    window = min(20000, len(samples))
    if not window:
        raise ValueError(f"No audio in {source}")
    energy = sum(value * value for value in samples[:window])
    best_energy, best_start = energy, 0
    # Select a prominent event rather than exporting quiet background at the start.
    for offset in range(1, len(samples) - window + 1):
        energy += samples[offset + window - 1] ** 2 - samples[offset - 1] ** 2
        if energy > best_energy:
            best_energy, best_start = energy, offset
    start = max(0, best_start / 8000 - 0.08)
    subprocess.run([
        "ffmpeg", "-hide_banner", "-loglevel", "error", "-y",
        "-ss", str(start), "-i", str(source), "-af",
        "silenceremove=start_periods=1:start_duration=0.03:start_threshold=-38dB,"
        "atrim=duration=2.5,highpass=f=35,bass=g=1.5:f=180,"
        "loudnorm=I=-20:TP=-3:LRA=7,"
        "afade=t=in:d=0.04,afade=t=out:st=2.3:d=0.2",
        "-ar", "44100", "-codec:a", "libmp3lame",
        "-b:a", "192k", "-map_metadata", "-1", str(target),
    ], check=True)


def main():
    AUDIO.mkdir(exist_ok=True)
    sources = []
    with tempfile.TemporaryDirectory() as temporary:
        temporary = Path(temporary)
        for name, recording, author, source_id, license_name in RECORDINGS:
            url = f"https://raw.githubusercontent.com/karolpiczak/ESC-50/master/audio/{recording}.wav"
            original = temporary / f"{name}.wav"
            download(url, original)
            convert(original, AUDIO / f"{name}.mp3")
            sources.append({
                "id": name, "author": author, "originalLicense": license_name,
                "source": f"https://freesound.org/s/{source_id}/",
                "datasetFile": f"{recording}.wav", "download": url,
                "changes": "Prominent short excerpt, opening silence trimmed, gentle low frequency warmth, volume matched, gentle edge fades, 192 kbps MP3 preserving source channels.",
            })
            print(f"Prepared {name}", flush=True)

        for name, title, path, author, license_name in COMMONS:
            url = f"https://upload.wikimedia.org/wikipedia/commons/{path}"
            original = temporary / f"{name}{Path(title).suffix}"
            download(url, original)
            convert(original, AUDIO / f"{name}.mp3")
            sources.append({
                "id": name, "author": author, "originalLicense": license_name,
                "source": f"https://commons.wikimedia.org/wiki/File:{quote(title)}",
                "download": url,
                "changes": "Prominent short excerpt, opening silence trimmed, gentle low frequency warmth, volume matched, gentle edge fades, 192 kbps MP3 preserving source channels. ShareAlike excerpts retain their original licence.",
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
