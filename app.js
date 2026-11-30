import { sounds, narrationText } from "./data.js";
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

const player = new SoundPlayer((stage, item, repeat, total) => {
  status.textContent = stage === "sound" ? `Listen to the ${item.name.toLowerCase()}! ${item.sound} (${repeat} of ${total})` : narrationText(item);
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
    button.innerHTML = `<span class="card-play" aria-hidden="true">▶</span><span class="card-emoji" aria-hidden="true">${item.emoji}</span><span class="card-name">${item.name}</span><span class="card-sound" aria-hidden="true">${item.sound}</span><span class="equalizer" aria-hidden="true"><i></i><i></i><i></i><i></i></span>`;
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
  if (!item) return;
  document.querySelector("#featured-emoji").textContent = item.emoji;
  document.querySelector("#featured-caption").textContent = `Hello, ${item.name.toLowerCase()}!`;
  document.querySelector("#featured").setAttribute("aria-label", `Play ${item.name}`);
}

function stop(message = "Pick a picture. A little discovery is waiting!") {
  session?.abort();
  session = null;
  player.stop();
  automatic = false;
  autoButton.innerHTML = '<span aria-hidden="true">▶</span> Play automatically';
  autoButton.setAttribute("aria-pressed", "false");
  stopButton.hidden = true;
  highlight(null);
  status.textContent = message;
}

function nextItem(current) {
  const items = visibleSounds();
  if (document.querySelector("#shuffle").checked) {
    const choices = items.filter((item) => item.id !== current.id);
    return choices[Math.floor(Math.random() * choices.length)] || current;
  }
  return items[(items.findIndex((item) => item.id === current.id) + 1) % items.length];
}

async function start(item, tour) {
  stop();
  error.hidden = true;
  const controller = new AbortController();
  session = controller;
  automatic = tour;
  autoButton.setAttribute("aria-pressed", String(tour));
  if (tour) autoButton.innerHTML = '<span aria-hidden="true">■</span> Stop the tour';
  stopButton.hidden = false;
  try {
    do {
      highlight(item);
      await player.play(item, Number(document.querySelector("#repeats").value));
      if (controller.signal.aborted) return;
      if (!tour) {
        stop(`${narrationText(item)} What shall we hear next?`);
        return;
      }
      status.textContent = `${narrationText(item)} Ready for another?`;
      await wait(Number(document.querySelector("#pace").value), controller.signal);
      item = nextItem(item);
    } while (!controller.signal.aborted);
  } catch (cause) {
    if (controller.signal.aborted) return;
    stop("Let's try that again.");
    error.textContent = cause.message;
    error.hidden = false;
    console.error("Sound playback failed:", cause);
  }
}

for (const filter of document.querySelectorAll(".filter")) {
  filter.addEventListener("click", () => {
    stop();
    error.hidden = true;
    category = filter.dataset.category;
    for (const button of document.querySelectorAll(".filter")) {
      const active = button === filter;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    }
    renderCards();
    const item = visibleSounds()[0];
    document.querySelector("#featured-emoji").textContent = item.emoji;
    document.querySelector("#featured-caption").textContent = `Meet the ${item.name.toLowerCase()}!`;
    document.querySelector("#featured").setAttribute("aria-label", `Play ${item.name}`);
    selected = null;
  });
}

autoButton.addEventListener("click", () => {
  if (automatic) stop("Tour stopped. Tap a picture to explore.");
  else start(visibleSounds()[0], true);
});
stopButton.addEventListener("click", () => stop("All quiet. Tap a picture when you're ready."));
document.querySelector("#featured").addEventListener("click", () => {
  const name = document.querySelector("#featured").getAttribute("aria-label");
  start(selected || visibleSounds().find((item) => `Play ${item.name}` === name) || visibleSounds()[0], false);
});
document.querySelector("#volume").addEventListener("input", (event) => {
  const volume = Number(event.target.value);
  player.setVolume(volume);
  document.querySelector("#volume-value").textContent = `${Math.round(volume * 100)}%`;
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") stop("All quiet. Tap a picture when you're ready.");
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) stop("Welcome back! Tap a picture to start again.");
});
window.addEventListener("pagehide", () => stop());
renderCards();
