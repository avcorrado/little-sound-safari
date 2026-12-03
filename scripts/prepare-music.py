"""Download Kevin MacLeod's "Life of Riley" (CC BY 4.0) and make a one minute tour loop."""

from pathlib import Path
import subprocess
import tempfile
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
URL = "https://incompetech.com/music/royalty-free/mp3-royaltyfree/Life%20of%20Riley.mp3"


def main():
    with tempfile.TemporaryDirectory() as temporary:
        original = Path(temporary) / "original.mp3"
        request = Request(URL, headers={"User-Agent": "LittleSoundSafari/1.1"})
        with urlopen(request, timeout=60) as response:
            original.write_bytes(response.read())
        subprocess.run([
            "ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", str(original), "-t", "60",
            "-af", "afade=t=in:d=1.5,afade=t=out:st=56:d=4,loudnorm=I=-20:TP=-3:LRA=11",
            "-ac", "2", "-ar", "44100", "-b:a", "128k", str(ROOT / "audio" / "music.mp3"),
        ], check=True)
    print("Prepared music.mp3")


if __name__ == "__main__":
    main()
