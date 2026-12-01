# Little Sound Safari

A free sound board for little explorers, with 18 animals and 10 vehicles.

Tap a picture to hear a short sound exactly twice, followed by warm recorded narration such
as "It's a cow!" or "It's an elephant!"
Questions say "What animal makes this noise?" or "What vehicle makes this noise?"
and are off by default on picture taps and on during tours, with separate
toggles for each. Choose Animals, Transport, or All sounds. Play tour repeats the chosen
category, with shuffle on by default and three paces. Stop at any time using either
Stop button or Escape. Changing categories stops the tour. Hiding the page
stops everything. Optional playful background music is off by default and runs
only during tours. Manual taps, Stop, Escape, and changing category silence it.
The music toggle remembers its choice for the next tour, without playing by itself.
All controls are above the sound board. Voice volume defaults to 45% of the
main volume and has its own slider.
Music uses 30% of the main volume, with a quieter recording underneath the voice
and animal sounds.

No accounts, adverts, analytics, microphone access, or runtime dependencies.
Sound effects and neural voice recordings are included locally. No device
speech engine, voice download, or external speech service is needed to play.
On iOS, use device volume buttons if the browser ignores the volume slider.
Play tour must be started by tapping the button.

## Run locally

```sh
python3 -m http.server 4173 --bind 127.0.0.1
```

Open http://127.0.0.1:4173. No build step is needed.

## Checks

```sh
npm ci
npx playwright install chromium
npm test
```

Tests cover question then two sounds then answer, full phrases and articles,
category filtering, automatic category loops, shuffle, cancellation, failures,
volume, background music, mobile layout, and decoding all audio assets.
Set `PLAYWRIGHT_CHANNEL=chrome` to use an installed Google Chrome instead of
downloading Chromium.

## GitHub Pages

Live site: https://avcorrado.github.io/little-sound-safari/

Publish the `main` branch at `/` through GitHub Pages. All application paths
are relative, so the site works at a repository Pages URL.

## Sound sources and licences

The application code is MIT licensed. Audio has separate Creative Commons
terms and is intended for noncommercial use. See [the credits](credits.html)
and [the source manifest](audio/sources.json) for creator attribution, links,
licences, and processing details. Real recordings come from
[ESC 50](https://github.com/karolpiczak/ESC-50) and Wikimedia Commons.
ShareAlike excerpts retain their respective licences. The bicycle bell and
upbeat family background music are original and dedicated to CC0. The original
116 BPM loop combines bright bells, plucked chords, bass, and soft percussion.
It does not use or imitate a particular song or YouTube recording.
Sound effects use prominent excerpts with gentle level matching and warmth,
exported at 192 kbps while preserving the original source channels.
Export quality cannot restore detail missing from an original recording.

To reproduce the included audio, install Python 3 and FFmpeg, then run:

```sh
python3 scripts/prepare-audio.py
python3 scripts/prepare-music.py
```

Narration uses Microsoft's brighter Maisie Neural British English voice, with
gently varied pace and pitch across answers and a curious question delivery.
Clips are generated once and served as static MP3s. To regenerate missing or
outdated voice clips:

```sh
npm ci
node scripts/prepare-narration.js
```

Generation needs access to the speech service. The script spaces requests and
backs off if the service is busy. Its manifest records voice, rate, pitch, and
text, and completed clips can be resumed after an interruption. Playback never
contacts that service.
