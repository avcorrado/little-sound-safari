import { sounds, narrationText, questionText } from "./data.js";
import { SoundPlayer, wait } from "./player.js";

const grid = document.querySelector("#sound-grid");
const status = document.querySelector("#status");
const error = document.querySelector("#error");
const autoButton = document.querySelector("#auto-play");
const stopButton = document.querySelector("#stop");
let category = "all";
let session;
let automatic = false;
let selected = null;
const musicButton = document.querySelector("#music");
const music = new Audio("audio/music.mp3");
music.loop = true;
music.preload = "none";
let musicEnabled = true;
let musicGeneration = 0;
let shuffled = true;
const shuffleButton = document.querySelector("#shuffle");
const show = document.querySelector("#show");
const timeScale = window.__safariTimeScale ?? 1;
const shirts = ["#e53935", "#1e88e5", "#43a047", "#fb8c00", "#8e24aa", "#00acc1"];
const wordColours = ["#ff8a00", "#ff4fa0", "#8d5524", "#29b6f6", "#7cb342", "#ab47bc"];
let stopwatchTimer;
const panel = document.querySelector(".grownup-panel");
const filters = document.querySelector(".filters");
const homes = [panel, filters].map((element) => [element, element.parentElement, element.nextElementSibling]);

const player = new SoundPlayer((stage, item, repeat, total) => {
  if (stage === "question") status.textContent = questionText(item);
  else if (stage === "sound") status.textContent = `Listen carefully! ${item.sound} (${repeat} of ${total})`;
  else status.textContent = narrationText(item);
});

let ducked = false;
let duckTimer;
let fadeTimer;

function musicTarget() {
  return Number(document.querySelector("#volume").value) * 0.55 * (ducked ? 0.25 : 1);
}

function updateMusicLevel() {
  clearInterval(fadeTimer);
  music.volume = musicTarget();
}

function fadeMusic() {
  clearInterval(fadeTimer);
  fadeTimer = setInterval(() => {
    const target = musicTarget();
    const next = music.volume + Math.sign(target - music.volume) * Math.min(0.03, Math.abs(target - music.volume));
    music.volume = Math.max(0, Math.min(1, next));
    if (music.volume === target) clearInterval(fadeTimer);
  }, 20);
}

// Music dips while a voice or sound plays, then rises again after a short quiet spell.
function duck(on) {
  clearTimeout(duckTimer);
  if (on) {
    if (!ducked) { ducked = true; fadeMusic(); }
  } else {
    duckTimer = setTimeout(() => { ducked = false; fadeMusic(); }, 900);
  }
}
player.audio.addEventListener("play", () => duck(true));
for (const type of ["ended", "pause", "error"]) player.audio.addEventListener(type, () => duck(false));

function stopMusic() {
  musicGeneration++;
  music.pause();
  music.currentTime = 0;
}

function musicError(cause) {
  musicEnabled = false;
  musicButton.setAttribute("aria-pressed", "false");
  musicButton.textContent = "🎵 Tour music: off";
  stopMusic();
  error.textContent = "The background music could not play. Tap the music button to try again.";
  error.hidden = false;
  console.error("Background music failed:", cause);
}

async function startMusic() {
  if (!musicEnabled || !automatic) return;
  const generation = ++musicGeneration;
  updateMusicLevel();
  try {
    await music.play();
  } catch (cause) {
    if (generation === musicGeneration) musicError(cause);
  }
}
musicButton.addEventListener("click", () => {
  musicEnabled = !musicEnabled;
  musicButton.setAttribute("aria-pressed", String(musicEnabled));
  musicButton.textContent = musicEnabled ? "🎶 Tour music: on" : "🎵 Tour music: off";
  error.hidden = true;
  if (musicEnabled) startMusic();
  else stopMusic();
});
shuffleButton.addEventListener("click", () => {
  shuffled = !shuffled;
  shuffleButton.setAttribute("aria-pressed", String(shuffled));
  shuffleButton.textContent = shuffled ? "🔀 Shuffle: on" : "🔀 Shuffle: off";
});
music.addEventListener("error", (event) => {
  if (musicEnabled) musicError(event);
});

function visibleSounds() {
  return sounds.filter((sound) => category === "all" || sound.category === category);
}

function renderCards() {
  grid.replaceChildren(...visibleSounds().map((item) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `sound-card ${item.color}`;
    button.dataset.id = item.id;
    button.setAttribute("aria-label", `Play ${item.name}`);
    button.setAttribute("aria-pressed", "false");
    button.innerHTML = `<span class="card-play" aria-hidden="true">▶</span><img class="card-photo" src="photos/small/${item.id}.jpg" alt="" loading="lazy" decoding="async"><span class="card-name">${item.name}</span><span class="card-sound" aria-hidden="true">${item.sound}</span><span class="equalizer" aria-hidden="true"><i></i><i></i><i></i><i></i></span>`;
    button.addEventListener("click", () => start(item, false));
    return button;
  }));
  document.querySelector("#sound-count").textContent = `${visibleSounds().length} little discoveries`;
}

function highlight(item) {
  selected = item;
  for (const card of grid.children) {
    const active = card.dataset.id === item?.id;
    card.classList.toggle("playing", active);
    card.setAttribute("aria-pressed", String(active));
  }
  document.body.classList.toggle("is-playing", Boolean(item));
  updateMusicLevel();
  if (!item) return;
  document.querySelector("#featured-emoji").textContent = item.emoji;
  document.querySelector("#featured-caption").textContent = `Hello, ${item.name.toLowerCase()}!`;
  document.querySelector("#featured").setAttribute("aria-label", `Play ${item.name}`);
}

function stop(message = "Pick a picture. A little discovery is waiting!") {
  session?.abort();
  session = null;
  player.stop();
  stopMusic();
  automatic = false;
  autoButton.innerHTML = '<span aria-hidden="true">▶</span> Play tour';
  autoButton.setAttribute("aria-pressed", "false");
  stopButton.hidden = true;
  closeShow();
  highlight(null);
  status.textContent = message;
}

function quiet(message) {
  stopMusic();
  stop(message);
}

function rainbow(element, text) {
  element.replaceChildren(...[...text].map((letter) => {
    const span = document.createElement("span");
    span.textContent = letter === " " ? "\u00a0" : letter;
    return span;
  }));
}

function scene(name) {
  show.dataset.scene = name;
}

function closeShow() {
  clearInterval(stopwatchTimer);
  show.hidden = true;
  delete show.dataset.scene;
  for (const [element, parent, next] of homes) parent.insertBefore(element, next);
  if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
}

const stripeEmoji = {
  animals: ["🐶🐱🐷🐮🐸", "🦁🐵🐰🐻🐔", "🐼🐯🐨🦊🐤", "🐴🐑🐘🦉🐙"],
  transport: ["🚗🚌🚒🚑🚓", "🚂🚁✈️🚢🚲", "🚜🚚🏍️🚀🚤", "🚕🚎🛵🚛🚃"],
};

function openShow() {
  document.querySelector("#show-options").append(filters, panel);
  show.hidden = false;
  show.scrollTop = 0;
}

function choose(signal) {
  rainbow(document.querySelector("#choose-title"), "What shall we guess?");
  scene("choose");
  const buttons = [...document.querySelectorAll(".choose")];
  const preset = buttons.find((button) => button.dataset.choice === category) ?? buttons.at(-1);
  for (const button of buttons) button.classList.toggle("preset", button === preset);
  preset.focus();
  const note = document.querySelector("#choose-auto");
  const label = preset.textContent.replace(/\p{Extended_Pictographic}/gu, "").trim();
  const seconds = 5;
  return new Promise((resolve, reject) => {
    let left = seconds;
    const tick = () => { note.textContent = `Starting ${label} in ${left}…`; left--; };
    tick();
    const timer = setInterval(() => { if (left > 0) tick(); }, 1000 * timeScale);
    const auto = setTimeout(() => { cleanup(); resolve(preset.dataset.choice); }, seconds * 1000 * timeScale);
    const picked = (event) => { cleanup(); resolve(event.currentTarget.dataset.choice); };
    const aborted = () => { cleanup(); reject(new DOMException("Aborted", "AbortError")); };
    const cleanup = () => {
      clearInterval(timer);
      clearTimeout(auto);
      for (const button of buttons) button.removeEventListener("click", picked);
      signal.removeEventListener("abort", aborted);
    };
    for (const button of buttons) button.addEventListener("click", picked);
    signal.addEventListener("abort", aborted);
  });
}

function prepareShow(items) {
  const kind = category === "animals" ? "ANIMAL" : category === "transport" ? "VEHICLE" : "ANIMAL & VEHICLE";
  document.querySelector("#title-kind").textContent = kind;
  const animals = items.filter((item) => item.category === "animals");
  const vehicles = items.filter((item) => item.category === "transport");
  const mixed = animals.flatMap((item, index) => [item, vehicles[index]]).filter(Boolean);
  const pool = animals.length && vehicles.length ? mixed : items;
  const pictures = Array.from({ length: 12 }, (_, index) => pool[index % pool.length]);
  document.querySelector("#title-grid").replaceChildren(...pictures.map((item) => {
    const image = document.createElement("img");
    image.src = `photos/small/${item.id}.jpg`;
    image.alt = "";
    return image;
  }));
  rainbow(document.querySelector("#question-card"), category === "transport" ? "What vehicle makes this sound?"
    : category === "animals" ? "What animal makes this sound?" : "What makes this sound?");
  const groups = category === "all" ? ["animals", "transport", "animals", "transport"] : Array(4).fill(category);
  document.querySelectorAll(".stripe").forEach((stripe, index) => {
    stripe.replaceChildren(...[...new Intl.Segmenter().segment(stripeEmoji[groups[index]][index])].map(({ segment }) => {
      const span = document.createElement("span");
      span.textContent = segment;
      return span;
    }));
  });
  document.querySelector("#end-photo").src = `photos/${category === "transport" ? "train" : "pig"}.jpg`;
  document.querySelector("#show-stop").focus();
}

function startStopwatch(duration) {
  clearInterval(stopwatchTimer);
  const face = document.querySelector(".stopwatch-face");
  const count = document.querySelector("#stopwatch-count");
  const seconds = Math.round(duration / timeScale / 1000);
  const began = performance.now();
  const tick = () => {
    const progress = Math.min(1, (performance.now() - began) / duration);
    face.style.setProperty("--progress", progress.toFixed(3));
    count.textContent = String(Math.ceil(seconds * (1 - progress)));
    if (progress >= 1) clearInterval(stopwatchTimer);
  };
  tick();
  stopwatchTimer = setInterval(tick, 100);
}

function mix(items) {
  if (!shuffled) return items;
  for (let index = items.length - 1; index > 0; index--) {
    const swap = Math.floor(Math.random() * (index + 1));
    [items[index], items[swap]] = [items[swap], items[index]];
  }
  return items;
}

function deck() {
  const items = visibleSounds();
  return ["animals", "transport"].flatMap((group) => mix(items.filter((item) => item.category === group)));
}

async function playRound(item, round, signal) {
  const guess = Number(document.querySelector("#guess-time").value) * timeScale;
  await player.sequence(async (step) => {
    const photo = document.querySelector("#reveal-photo");
    photo.src = `photos/${item.id}.jpg`;
    const ready = photo.decode().catch(() => {});
    document.querySelector(".scene-listen").dataset.theme = item.category;
    scene("listen");
    document.querySelector("#kid").style.setProperty("--shirt", shirts[round % shirts.length]);
    startStopwatch(guess);
    const countdown = wait(guess, step);
    countdown.catch(() => {});
    if (document.querySelector("#questions").checked) {
      await player.playQuestion(item, step);
      await wait(500 * timeScale, step);
    }
    await player.playSound(item, 2, step);
    await countdown;
    clearInterval(stopwatchTimer);
    const reveal = document.querySelector("#reveal-text");
    await ready;
    reveal.textContent = narrationText(item).replace("It's", "it's").replace("!", "");
    reveal.style.setProperty("--word", wordColours[round % wordColours.length]);
    scene("reveal");
    await wait(400 * timeScale, step);
    await player.playName(item, step);
  });
  status.textContent = `${narrationText(item)} Ready for another?`;
  await wait(Number(document.querySelector("#pace").value), signal);
}

async function start(item, tour, chosen = false) {
  stop();
  error.hidden = true;
  const controller = new AbortController();
  session = controller;
  automatic = tour;
  autoButton.setAttribute("aria-pressed", String(tour));
  if (tour) autoButton.innerHTML = '<span aria-hidden="true">■</span> Stop the tour';
  stopButton.hidden = false;
  try {
    if (!tour) {
      highlight(item);
      await player.play(item, { question: document.querySelector("#manual-questions").checked, repeats: 1 });
      if (!controller.signal.aborted) stop(`${narrationText(item)} What shall we hear next?`);
      return;
    }
    openShow();
    startMusic();
    if (!chosen) {
      setCategory(await choose(controller.signal));
    }
    const items = deck();
    prepareShow(items);
    scene("title");
    status.textContent = "Guess the sounds!";
    await wait(3500 * timeScale, controller.signal);
    scene("question");
    await wait(3000 * timeScale, controller.signal);
    for (const [round, current] of items.entries()) {
      highlight(current);
      await playRound(current, round, controller.signal);
      if (round < items.length - 1) {
        scene("stripes");
        await wait(1400 * timeScale, controller.signal);
      }
    }
    scene("end");
    status.textContent = "The end!";
    await wait(4500 * timeScale, controller.signal);
    quiet("That's the end! Press Play tour to play again.");
  } catch (cause) {
    if (controller.signal.aborted) return;
    quiet("Let's try that again.");
    error.textContent = cause.message;
    error.hidden = false;
    console.error("Sound playback failed:", cause);
  }
}

function setCategory(value) {
  category = value;
  for (const button of document.querySelectorAll(".filter")) {
    const active = button.dataset.category === value;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  }
  rainbow(document.querySelector(".end-title"), "THE END");
  renderCards();
  const item = visibleSounds()[0];
  document.querySelector("#featured-emoji").textContent = item.emoji;
  document.querySelector("#featured-caption").textContent = `Meet the ${item.name.toLowerCase()}!`;
  document.querySelector("#featured").setAttribute("aria-label", `Play ${item.name}`);
  selected = null;
}

for (const filter of document.querySelectorAll(".filter")) {
  filter.addEventListener("click", () => {
    const restart = automatic;
    stop();
    error.hidden = true;
    setCategory(filter.dataset.category);
    if (restart) start(null, true, true);
  });
}

autoButton.addEventListener("click", () => {
  if (automatic) quiet("Tour stopped. Tap a picture to explore.");
  else {
    start(null, true);
  }
});
stopButton.addEventListener("click", () => quiet("All quiet. Tap a picture when you're ready."));
document.querySelector("#show-stop").addEventListener("click", () => {
  quiet("Tour stopped. Tap a picture to explore.");
  autoButton.focus();
});
document.querySelector("#featured").addEventListener("click", () => {
  const name = document.querySelector("#featured").getAttribute("aria-label");
  start(selected || visibleSounds().find((item) => `Play ${item.name}` === name) || visibleSounds()[0], false);
});
document.querySelector("#volume").addEventListener("input", (event) => {
  const volume = Number(event.target.value);
  player.setVolume(volume);
  updateMusicLevel();
  document.querySelector("#volume-value").textContent = `${Math.round(volume * 100)}%`;
});
document.querySelector("#voice-volume").addEventListener("input", (event) => {
  const volume = Number(event.target.value);
  player.setVoiceVolume(volume);
  document.querySelector("#voice-value").textContent = `${Math.round(volume * 100)}%`;
});
const fullButton = document.querySelector("#show-fullscreen");
fullButton.hidden = !document.documentElement.requestFullscreen;
fullButton.addEventListener("click", () => {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  else document.documentElement.requestFullscreen().catch(() => {});
});
document.addEventListener("fullscreenchange", () => {
  fullButton.textContent = document.fullscreenElement ? "⤡ Exit full screen" : "⛶ Full screen";
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") quiet("All quiet. Tap a picture when you're ready.");
});
document.addEventListener("visibilitychange", () => {
  // A running tour keeps playing in a background tab; single taps still go quiet.
  if (document.hidden && !automatic) quiet("Welcome back! Tap a picture to start again.");
});
window.addEventListener("pagehide", () => quiet());
rainbow(document.querySelector(".end-title"), "THE END");
renderCards();
