"""Download attributed ESC recordings and prepare short, volume matched MP3s."""

import json
import argparse
from array import array
from pathlib import Path
import subprocess
import tempfile
from urllib.parse import quote
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
AUDIO = ROOT / "audio"
RECORDINGS = [
    ("cat", "2-110011-A-5", "tuberatanka", "110011", "CC0"),
    ("cow", "1-16568-A-3", "acclivity", "16568", "CC BY NC"),
    ("sheep", "1-121951-A-8", "odilonmarcenaro", "121951", "CC0"),
    ("rooster", "1-26806-A-1", "jimblodget", "26806", "CC BY"),
    ("hen", "1-18074-A-6", "acclivity", "18074", "CC BY NC"),
    ("plane", "1-11687-A-47", "Bram", "11687", "CC BY"),
    ("helicopter", "1-172649-A-40", "senorstudy", "172649", "CC0"),
    ("bird", "1-100038-A-14", "soundbytez", "100038", "CC BY"),
    ("crow", "1-56233-A-9", "Q.K.", "56233", "CC0"),
    ("bee", "1-73585-A-7", "J.Zazvurek", "73585", "CC BY"),
    ("cricket", "1-57316-A-13", "J - Luc", "57316", "CC BY"),
]
# High quality Freesound previews for sounds without a clean ESC or Commons recording.
FREESOUND = [
    ("truck", "https://cdn.freesound.org/previews/667/667749_1661766-hq.mp3", "felix.blume", "667749", "CC0"),
    ("pig", "https://cdn.freesound.org/previews/233/233179_4056007-hq.mp3", "JarredGibb", "233179", "CC0"),
    ("bicycle", "https://cdn.freesound.org/previews/546/546371_12222745-hq.mp3", "PanosA", "546371", "CC0"),
    # British sounds: two tone "nee naw" siren, Routemaster bell, and a Great Western steam engine.
    ("emergency", "https://cdn.freesound.org/previews/882/882917_19512113-hq.mp3", "Qvantor", "882917", "CC0"),
    ("bus", "https://cdn.freesound.org/previews/475/475211_4592862-hq.mp3", "peteberry007", "475211", "CC0"),
    ("train", "https://cdn.freesound.org/previews/248/248098_1182495-hq.mp3", "Keith Selmes", "248098", "CC BY 4.0"),
    ("goat", "https://cdn.freesound.org/previews/581/581240_2247456-hq.mp3", "Kinoton", "581240", "CC0"),
    ("monkey", "https://cdn.freesound.org/previews/843/843477_15895934-hq.mp3", "TheKingOfGeeks360", "843477", "CC0"),
    ("goose", "https://cdn.freesound.org/previews/879/879223_15895934-hq.mp3", "TheKingOfGeeks360", "879223", "CC0"),
    ("turkey", "https://cdn.freesound.org/previews/608/608325_1648170-hq.mp3", "klankbeeld", "608325", "CC BY-SA 3.0"),
    ("parrot", "https://cdn.freesound.org/previews/879/879960_15895934-hq.mp3", "TheKingOfGeeks360", "879960", "CC0"),
    ("wolf", "https://cdn.freesound.org/previews/398/398430_3862281-hq.mp3", "NaturesTemper", "398430", "CC0"),
]
COMMONS = [
    ("dog", "Barking of a dog 2.ogg", "5/58/Barking_of_a_dog_2.ogg", "Amada44", "CC BY SA 3.0"),
    ("frog", "Single Frog Croak.oga", "9/9f/Single_Frog_Croak.oga", "MichaeltheFox8621", "CC BY SA 4.0"),
    ("horse", "Mares-Prefer-the-Voices-of-Highly-Fertile-Stallions-pone.0118468.s003.oga",
     "0/0c/Mares-Prefer-the-Voices-of-Highly-Fertile-Stallions-pone.0118468.s003.oga",
     "Lemasson A, Remeuf K, Trabalon M, Cuir F, Hausberger M", "CC BY 4.0"),
    ("elephant", "Elephant sound effect.wav", "5/5e/Elephant_sound_effect.wav", "Zagzav12", "CC0"),
    ("lion", "Lion sound effect.wav", "0/0c/Lion_sound_effect.wav", "Zagzav12", "CC0"),
    ("donkey", "157763 felix-blume a-donkey-is-braying-in-his-enclosure-in-south-of-france.wav",
     "2/25/157763_felix-blume_a-donkey-is-braying-in-his-enclosure-in-south-of-france.wav", "felix-blume", "CC0"),
    ("owl", "Strix aluco male.oga", "b/bf/Strix_aluco_male.oga", "Vianney Bajart", "CC BY SA 4.0"),
    ("motorbike", "Yamaha RX-100 accelerates to top speed.ogg", "b/b9/Yamaha_RX-100_accelerates_to_top_speed.ogg",
     "Marianoberna", "CC BY SA 4.0"),
    ("ship", "Cruise ship Albatros ship horn.ogg", "0/07/Cruise_ship_Albatros_ship_horn.ogg",
     "Tvabutzku1234", "CC0"),
    ("duck", "Anas platyrhynchos - Mallard XC112828.mp3", "2/28/Anas_platyrhynchos_-_Mallard_XC112828.mp3",
     "Jonathon Jongsma", "CC BY SA 3.0"),
    ("car", "Car Horn.wav", "8/8c/Car_Horn.wav", "15HPanska_Ruttner_Jan", "CC0"),
]
# Join separate phrases of a call so the excerpt keeps the whole hoot without the long pause.
PHRASES = {
    "owl": [(0.4, 1.55), (4.95, 7.3)],
    "train": [(0.45, 1.5, -18), (13.0, 15.3, 0)],
    "car": [(0.45, 0.85), (1.85, 2.3)],
    "monkey": [(0, 1.1), (0, 1.1), (0, 1.1)],
    "goose": [(0, 0.5), (0, 0.5), (0, 0.5), (0, 0.5)],
    "turkey": [(0, 0.66), (0, 0.66), (0, 0.66), (0, 0.66)],
    "parrot": [(0, 0.63), (0, 0.63), (0, 0.63), (0, 0.63)],
}
CLIP_SECONDS = 3.5
TARGET_LUFS = -20
LICENSE_URLS = {
    "CC0": "https://creativecommons.org/publicdomain/zero/1.0/",
    "CC BY 4.0": "https://creativecommons.org/licenses/by/4.0/",
    "CC BY-SA 3.0": "https://creativecommons.org/licenses/by-sa/3.0/",
}


def download(url, target):
    request = Request(url, headers={"User-Agent": "LittleSoundSafari/1.1 (https://github.com/avcorrado/little-sound-safari)"})
    with urlopen(request, timeout=60) as response:
        target.write_bytes(response.read())


def loudness(path):
    report = subprocess.run([
        "ffmpeg", "-hide_banner", "-nostats", "-i", str(path), "-af", "ebur128", "-f", "null", "-",
    ], check=True, capture_output=True, text=True).stderr
    summary = report[report.rindex("Integrated loudness"):]
    return float(summary.split("I:")[1].split("LUFS")[0])


def join_phrases(name, original, temporary):
    if name not in PHRASES:
        return original
    joined = temporary / f"{name}-phrases.wav"
    # An optional third value adjusts that phrase in dB so quiet and loud parts sit together.
    parts = "".join(f"[0:a]atrim={phrase[0]}:{phrase[1]},asetpts=PTS-STARTPTS,volume={phrase[2] if len(phrase) > 2 else 0}dB[p{index}];"
                    for index, phrase in enumerate(PHRASES[name]))
    gaps = "".join(f"[p{index}]apad=pad_dur=0.15[g{index}];" for index in range(len(PHRASES[name])))
    joined_inputs = "".join(f"[g{index}]" for index in range(len(PHRASES[name])))
    subprocess.run([
        "ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", str(original),
        "-filter_complex", f"{parts}{gaps}{joined_inputs}concat=n={len(PHRASES[name])}:v=0:a=1",
        str(joined),
    ], check=True)
    return joined


def convert(source, target):
    duration = CLIP_SECONDS
    preview = subprocess.run([
        "ffmpeg", "-hide_banner", "-loglevel", "error", "-i", str(source),
        "-f", "f32le", "-ac", "1", "-ar", "8000", "-",
    ], check=True, capture_output=True).stdout
    samples = array("f")
    samples.frombytes(preview)
    window = min(round(duration * 8000), len(samples))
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
    shaped = target.with_suffix(".shaped.wav")
    # Every clip gets the same length, mono mix, tone shaping and fades so none stands out.
    subprocess.run([
        "ffmpeg", "-hide_banner", "-loglevel", "error", "-y",
        "-ss", str(start), "-i", str(source), "-ac", "1", "-af",
        "silenceremove=start_periods=1:start_duration=0.03:start_threshold=-38dB,"
        f"apad=whole_dur={duration},atrim=duration={duration},"
        "highpass=f=45,bass=g=1.5:f=180,lowpass=f=14000,"
        f"afade=t=in:d=0.04,afade=t=out:st={duration - 0.25}:d=0.25",
        "-ar", "44100", str(shaped),
    ], check=True)
    gain = TARGET_LUFS - loudness(shaped)
    subprocess.run([
        "ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", str(shaped),
        "-af", f"volume={gain:.2f}dB,alimiter=limit=0.7:attack=2:release=60:level=false",
        "-ar", "44100", "-codec:a", "libmp3lame", "-b:a", "192k", "-map_metadata", "-1", str(target),
    ], check=True)
    shaped.unlink()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--only", nargs="+", help="Regenerate only selected sounds.")
    selected = parser.parse_args().only
    AUDIO.mkdir(exist_ok=True)
    sources = json.loads((AUDIO / "sources.json").read_text()) if selected else []
    if selected:
        sources = [source for source in sources if source["id"] not in selected]
    with tempfile.TemporaryDirectory() as temporary:
        temporary = Path(temporary)
        for name, recording, author, source_id, license_name in RECORDINGS:
            if selected and name not in selected:
                continue
            url = f"https://raw.githubusercontent.com/karolpiczak/ESC-50/master/audio/{recording}.wav"
            original = temporary / f"{name}.wav"
            download(url, original)
            convert(original, AUDIO / f"{name}.mp3")
            sources.append({
                "id": name, "author": author, "originalLicense": license_name,
                "source": f"https://freesound.org/s/{source_id}/",
                "datasetFile": f"{recording}.wav", "download": url,
                "changes": "Prominent 3.5 second excerpt, opening silence trimmed, mixed to mono, gentle low frequency warmth, matched to -20 LUFS, gentle edge fades, 192 kbps MP3.",
            })
            print(f"Prepared {name}", flush=True)

        for name, url, author, source_id, license_name in FREESOUND:
            if selected and name not in selected:
                continue
            original = temporary / f"{name}.mp3"
            download(url, original)
            original = join_phrases(name, original, temporary)
            convert(original, AUDIO / f"{name}.mp3")
            changes = "Prominent 3.5 second excerpt of the high quality preview, opening silence trimmed, mixed to mono, gentle low frequency warmth, matched to -20 LUFS, gentle edge fades, 192 kbps MP3."
            if "BY-SA" in license_name:
                changes += f" Distributed under {license_name}."
            sources.append({
                "id": name, "author": author, "originalLicense": license_name,
                "licenseUrl": LICENSE_URLS.get(license_name, ""),
                "source": f"https://freesound.org/s/{source_id}/", "download": url,
                "changes": changes,
            })
            print(f"Prepared {name}", flush=True)

        for name, title, path, author, license_name in COMMONS:
            if selected and name not in selected:
                continue
            url = f"https://upload.wikimedia.org/wikipedia/commons/{path}"
            original = temporary / f"{name}{Path(title).suffix}"
            download(url, original)
            original = join_phrases(name, original, temporary)
            convert(original, AUDIO / f"{name}.mp3")
            sources.append({
                "id": name, "author": author, "originalLicense": license_name,
                "source": f"https://commons.wikimedia.org/wiki/File:{quote(title)}",
                "download": url,
                "changes": "Prominent 3.5 second excerpt, opening silence trimmed, mixed to mono, gentle low frequency warmth, matched to -20 LUFS, gentle edge fades, 192 kbps MP3. ShareAlike excerpts retain their original licence.",
            })
            print(f"Prepared {name}", flush=True)

    (AUDIO / "sources.json").write_text(json.dumps(sources, indent=2) + "\n")


if __name__ == "__main__":
    main()
