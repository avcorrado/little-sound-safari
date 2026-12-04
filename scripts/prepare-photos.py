#!/usr/bin/env python3
"""Download openly licensed Wikimedia Commons photos and crop them to 16:9."""
import html
import argparse
import json
import re
import subprocess
import tempfile
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PHOTOS = ROOT / "photos"
AGENT = {"User-Agent": "LittleSoundSafari/1.0 (https://github.com/avcorrado/little-sound-safari)"}

# id, Commons file, vertical focus (0 top, 0.5 centre, 1 bottom) used when cropping to 16:9.
FILES = [
    ("cow", "Cow (Fleckvieh breed) Oeschinensee Slaunger 2009-07-07.jpg", 0.5),
    ("dog", "Beagle in Viroinval (DSC04556).jpg", 0.3),
    ("cat", "Felis catus, Gračac (HR) -- 2022 -- 0025.jpg", 0.4),
    ("sheep", "06 Ewe with her two lambs in Wester Ross by Romaniviatores.jpg", 0.5),
    ("pig", "Standing piglet at golden hour in Don Det Laos.jpg", 0.5),
    ("frog", "European Common Frog Rana temporaria.jpg", 0.5),
    ("rooster", "Coq (5).jpg", 0.3),
    ("hen", "Portrait of a Hen (Unsplash).jpg", 0.4),
    ("duck", "Anas platyrhynchos male female quadrat.jpg", 0.5),
    ("horse", "Piebald horse in the Cotswolds.jpg", 0.55),
    ("lion", "020 The lion king Snyggve in the Serengeti National Park Photo by Giles Laurent.jpg", 0.45),
    ("elephant", "178 Male African bush elephant in Etosha National Park Photo by Giles Laurent.jpg", 0.45),
    ("donkey", "Donkey (Equus africanus asinus) at Devín Castle (Bratislava, Slovakia) julesvernex2.jpg", 0.45),
    ("owl", "Сова сіра.jpg", 0.4),
    ("bird", "Erithacus rubecula with cocked head.jpg", 0.4),
    ("crow", "Carrion crow 2022 04 05 05 02.jpg", 0.45),
    ("bee", "Apis mellifera Western honey bee.jpg", 0.5),
    ("cricket", "Acheta domesticus.jpg", 0.5),
    ("goat", "Domestic Goat Portrait (aka).jpg", 0.0),
    ("monkey", "Cercopiteco verde (Chlorocebus pygerythrus), parque nacional del lago Nakuru, Kenia, 2024-05-18, DD 25.jpg", 0.5),
    ("goose", "Graugans Anser Anser.jpg", 0.5),
    ("turkey", "Male wild turkey (Meleagris gallopavo) strutting.jpg", 0.45),
    ("parrot", "Blue and Gold Macaw. (14345430528).jpg", 0.5),
    ("wolf", "Front view of a resting Canis lupus ssp.jpg", 0.5),
    ("car", "White Toyota Corolla sedan in San Jose California dllu.jpg", 0.55),
    ("train", "Number 4468 Mallard in York.jpg", 0.5),
    ("plane", "United A320 N405UA at BOS (33787222465).jpg", 0.5),
    ("helicopter", "VH-SUF Taking Off.jpg", 0.5),
    ("emergency", "Stockholm, ambulans, 2014, 21.jpg", 0.55),
    ("bicycle", "Left side of Flying Pigeon.jpg", 0.55),
    ("motorbike", "Ktm motorcycle side view 114275 3840x2160.jpg", 0.55),
    ("truck", "ERF ECX tractor unit 2001.jpg", 0.55),
    ("bus", "Abellio LT157 (LTZ1157) Holborn Viaduct 20.01.2024.jpg", 0.45),
    ("ship", "Icon of the Seas Puerto Rico 2025 (cropped).jpg", 0.5),
]


def fetch(url):
    for attempt in range(5):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=AGENT), timeout=90) as response:
                return response.read()
        except urllib.error.HTTPError as error:
            if error.code != 429 or attempt == 4:
                raise
            time.sleep(10 * (attempt + 1))


def plain(value):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", "", value or ""))).strip()


def metadata(files):
    info = {}
    titles = [f"File:{name}" for _, name, _ in files]
    for index in range(0, len(titles), 25):
        query = urllib.parse.urlencode({
            "format": "json", "formatversion": "2", "action": "query", "prop": "imageinfo",
            "iiprop": "url|user|extmetadata", "iiurlwidth": "2560", "titles": "|".join(titles[index:index + 25]),
        })
        for page in json.loads(fetch(f"https://commons.wikimedia.org/w/api.php?{query}"))["query"]["pages"]:
            info[page["title"]] = page["imageinfo"][0]
    return info


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--only", nargs="+", help="Regenerate only selected photos.")
    selected = parser.parse_args().only
    files = [entry for entry in FILES if selected is None or entry[0] in selected]
    (PHOTOS / "small").mkdir(parents=True, exist_ok=True)
    info = metadata(files)
    sources = json.loads((PHOTOS / "sources.json").read_text()) if selected else []
    if selected:
        sources = [source for source in sources if source["id"] not in selected]
    with tempfile.TemporaryDirectory() as temporary:
        for name, title, focus in files:
            image = info[f"File:{title}"]
            meta = image["extmetadata"]
            original = Path(temporary) / f"{name}{Path(title).suffix}"
            original.write_bytes(fetch(image["thumburl"]))
            subprocess.run([
                "ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", str(original), "-vf",
                "scale=1920:1080:force_original_aspect_ratio=increase:flags=lanczos,"
                f"crop=1920:1080:(iw-1920)/2:(ih-1080)*{focus}",
                "-q:v", "3", "-map_metadata", "-1", str(PHOTOS / f"{name}.jpg"),
            ], check=True)
            subprocess.run([
                "ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", str(PHOTOS / f"{name}.jpg"),
                "-vf", "scale=480:270:flags=lanczos", "-q:v", "5", str(PHOTOS / "small" / f"{name}.jpg"),
            ], check=True)
            sources.append({
                "id": name,
                "author": plain(meta.get("Artist", {}).get("value")) or f"{image['user']} (Commons uploader)",
                "originalLicense": meta.get("LicenseShortName", {}).get("value", ""),
                "licenseUrl": meta.get("LicenseUrl", {}).get("value", ""),
                "source": image["descriptionurl"],
                "changes": "Resized and cropped to 1920 by 1080 pixels, plus a 480 by 270 copy.",
            })
            print(f"Prepared {name}", flush=True)
    by_id = {source["id"]: source for source in sources}
    sources = [by_id[name] for name, _, _ in FILES if name in by_id]
    (PHOTOS / "sources.json").write_text(json.dumps(sources, indent=2, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    main()
