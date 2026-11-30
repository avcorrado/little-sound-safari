# Little Sound Safari

A free sound board for little explorers, with 8 animals and 6 vehicles.

Tap a picture to hear its recording followed by its spoken English name.
Choose Animals, Transport, or All sounds. Automatic play repeats the chosen
category, with optional shuffle and three paces. Stop at any time using either
Stop button or Escape. Changing categories or hiding the page stops playback.

No accounts, adverts, analytics, microphone access, or runtime dependencies.
Recordings are included locally. Names use the browser's speech synthesis,
which needs an available English voice. Some device voices require a network.
On iOS, use device volume buttons if the browser ignores the volume slider.
Automatic play must be started by tapping the button.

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

Tests cover sound before speech, category filtering, automatic category loops,
shuffle, cancellation, failures, volume, mobile layout, and real asset decoding.
Set `PLAYWRIGHT_CHANNEL=chrome` to use an installed Google Chrome instead of
downloading Chromium.

## GitHub Pages

Publish the `main` branch at `/` through GitHub Pages. All application paths
are relative, so the site works at a repository Pages URL.

## Sound sources and licences

The application code is MIT licensed. Audio has separate Creative Commons
terms and is intended for noncommercial use. See [the credits](credits.html)
and [the source manifest](audio/sources.json) for creator attribution, links,
licences, and processing details. Thirteen real recordings come from
[ESC 50](https://github.com/karolpiczak/ESC-50); the bicycle bell is original.

To reproduce the included audio, install Python 3 and FFmpeg, then run:

```sh
python3 scripts/prepare-audio.py
```
