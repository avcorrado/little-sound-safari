# Little Sound Safari

A free sound board for little explorers, with 24 animals and 10 vehicles.

Tap a picture to hear its sound once, followed by warm recorded narration such
as "It's a cow!" or "It's an elephant!" Picture taps are off until a grown up
turns them on, and an optional question can play first.

Play tour turns the screen into a full screen guessing show modelled on the
format of popular "guess the animal sound" videos:

1. A title card with a photo grid and "GUESS THE ANIMAL SOUNDS".
2. A rainbow "What animal makes this sound?" card.
3. For each round, a "LISTEN CAREFULLY" scene with a cartoon child, floating
   question marks and a stopwatch counting down (10 seconds by default) while
   the sound plays twice.
4. A full screen photo reveal with "it's a cow" and the spoken answer.
5. Colourful stripes of animal stickers sliding across between rounds.
6. "THE END" after every picture in the category has played once.

Play tour opens full screen and asks whether to guess animals, vehicles or
both. The current choice is highlighted and starts by itself after a five
second countdown, so the tour plays without another tap. Both plays all the animals first, then all the vehicles. The listening scene shows
a sunny meadow for animals and a town street for vehicles. Shuffle and tour
music are on by default. Scroll down during a tour for the grown up options;
changing category there restarts the tour. Stop at any time with the Stop
button or Escape. Hiding the page stops everything. Music plays only during
tours. On the home page the controls are above the sound board. Voice volume defaults to 45% of the
main volume and has its own slider. Music uses 55% of the main volume.

The show's artwork, cartoon child, stopwatch and stripes are original. No
footage, characters, music or voices from any video are used.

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

Tests cover single picture taps, the guessing show scenes and countdown, full phrases and articles,
category filtering, tours that end after one pass, shuffle, cancellation, failures,
volume, background music, mobile layout, and decoding all audio and photos.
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
[ESC 50](https://github.com/karolpiczak/ESC-50), Freesound and Wikimedia
Commons. ShareAlike excerpts retain their respective licences. Tour music is
"Life of Riley" Kevin MacLeod (incompetech.com), Licensed under
Creative Commons: By Attribution 4.0 License
(http://creativecommons.org/licenses/by/4.0/). The first minute is used with
fades, mixed beneath the game.
Sound effects use prominent 3.5 second mono excerpts matched to -20 LUFS with
gentle warmth, exported at 192 kbps, so every sound plays at a similar level.
Export quality cannot restore detail missing from an original recording.

To reproduce the included audio, install Python 3 and FFmpeg, then run:

```sh
python3 scripts/prepare-audio.py
python3 scripts/prepare-music.py
```

Narration uses the open [Kokoro 82M](https://huggingface.co/hexgrad/Kokoro-82M)
text to speech model (Apache 2.0) with its Heart voice (af_heart) at 0.78 speed, a slower
pace for toddlers. Clips are generated once, trimmed, loudness matched and
served as static MP3s. To regenerate missing or outdated voice clips:

```sh
npm ci
node scripts/prepare-narration.js
```

The first run downloads the model from Hugging Face. The manifest records the
model, voice, speed and text so unchanged clips are skipped. Playback never
contacts a speech service.

Photos come from Wikimedia Commons and are listed with their authors and
licences in `photos/sources.json` and on the credits page. To reproduce them:

```sh
python3 scripts/prepare-photos.py
```

Use `--only goat monkey goose turkey parrot wolf` to regenerate just the new
animal photos.

Titles use the Fredoka font under the SIL Open Font License (`fonts/OFL.txt`).
