import { test, expect } from "@playwright/test";

async function fakePlayback(page, { failSound = false, failNarration = false, failMusic = false } = {}) {
  await page.addInitScript(({ failSound, failNarration, failMusic }) => {
    window.__safariTimeScale = 0.002;
    window.playbackEvents = [];
    class FakeAudio extends EventTarget {
      constructor(source = "") { super(); this.src = source; }
      play() {
        const type = this.loop ? "music" : this.src.includes("question-") ? "question" : this.src.includes("/narration/") ? "narration" : "sound";
        window.playbackEvents.push({ type, src: this.src, volume: this.volume });
        if ((type === "sound" && failSound) || (type === "narration" && failNarration) || (type === "music" && failMusic)) {
          return Promise.reject(new Error("Audio blocked"));
        }
        this.active = true;
        if (this.loop) { window.musicAudio = this; return Promise.resolve(); }
        this.dispatchEvent(new Event("play"));
        this.timer = setTimeout(() => {
          this.active = false;
          window.playbackEvents.push({ type: `${type}-ended`, src: this.src });
          this.dispatchEvent(new Event("ended"));
        }, 60);
        return Promise.resolve();
      }
      pause() {
        clearTimeout(this.timer);
        if (this.loop && this.active) window.playbackEvents.push({ type: "music-stopped" });
        this.active = false;
      }
      removeAttribute() { this.src = ""; }
    }
    window.Audio = FakeAudio;
    // Recorded narration must work even when the device has no speech engine.
    Object.defineProperty(window, "speechSynthesis", { value: undefined });
  }, { failSound, failNarration, failMusic });
}

async function startTour(page) {
  // The chooser starts the highlighted category by itself, so no tap is needed.
  await page.locator("#auto-play").click();
}

test("tour chooser starts the highlighted choice automatically when nobody taps", async ({ page }) => {
  await fakePlayback(page);
  await page.addInitScript(() => { window.__safariTimeScale = 0.2; });
  await page.goto("/");
  await page.getByRole("button", { name: "🚗 Transport", exact: true }).click();
  await page.locator("#auto-play").click();
  await expect(page.locator(".scene-choose")).toBeVisible();
  await expect(page.locator(".choose.preset")).toHaveAttribute("data-choice", "transport");
  await expect(page.locator("#choose-auto")).toContainText("Starting Vehicles in");
  await expect(page.locator(".title-panel")).toBeVisible({ timeout: 3000 });
  await expect(page.locator(".title-panel")).toHaveText(/GUESS THE\s*VEHICLE\s*SOUNDS/);
  await page.locator("#show-stop").click();
});

test("tour chooser can be tapped to pick animals, vehicles or both", async ({ page }) => {
  await fakePlayback(page);
  await page.addInitScript(() => { window.__safariTimeScale = 1; });
  await page.goto("/");
  await page.locator("#auto-play").click();
  await expect(page.locator(".choose")).toHaveText(["🐮Animals", "🚂Vehicles", "🐮🚂Both"]);
  await page.locator('.choose[data-choice="animals"]').click();
  await expect(page.locator(".title-panel")).toHaveText(/GUESS THE\s*ANIMAL\s*SOUNDS/);
  await expect(page.locator('.filter[data-category="animals"]')).toHaveAttribute("aria-pressed", "true");
  const titles = await page.locator("#title-grid img").evaluateAll((images) => images.map((image) => image.getAttribute("src").split("/").pop().replace(".jpg", "")));
  const animals = await page.evaluate(async () => (await import("/data.js")).sounds.filter((sound) => sound.category === "animals").map((sound) => sound.id));
  expect(titles.every((id) => animals.includes(id))).toBe(true);
  await page.locator("#show-stop").click();
});

test("starts quietly and a picture tap plays a question, one sound, then the answer", async ({ page }) => {
  await fakePlayback(page);
  await page.goto("/");
  await expect(page.locator(".sound-card")).toHaveCount(34);
  expect(await page.evaluate(() => window.playbackEvents)).toEqual([]);
  await page.getByRole("button", { name: "🐾 Animals", exact: true }).click();
  await expect(page.locator(".sound-card")).toHaveCount(24);
  await page.locator("#manual-questions").check();
  await page.getByRole("button", { name: "Play Dog", exact: true }).click();
  await expect(page.locator("#status")).toContainText("It's a dog! What shall we hear next?");
  const events = await page.evaluate(() => window.playbackEvents);
  expect(events.map((event) => event.type)).toEqual([
    "question", "question-ended", "sound", "sound-ended", "narration", "narration-ended",
  ]);
  expect(events[0].src).toBe("audio/narration/question-animal.mp3");
  expect(events[4].src).toBe("audio/narration/dog.mp3");
  await expect(page.locator('.sound-card[data-id="dog"] img')).toHaveAttribute("src", "photos/small/dog.jpg");
  await page.getByRole("button", { name: "🚗 Transport", exact: true }).click();
  await expect(page.locator(".sound-card")).toHaveCount(10);
  await expect(page.locator("#featured")).toHaveAttribute("aria-label", "Play Car");
});

test("vowel names use an and transport has its own opening question", async ({ page }) => {
  await fakePlayback(page);
  await page.goto("/");
  await page.locator("#manual-questions").check();
  await page.locator('.sound-card[data-id="elephant"]').click();
  await expect(page.locator("#status")).toContainText("It's an elephant! What shall we hear next?");
  const events = await page.evaluate(() => window.playbackEvents);
  expect(events.filter((event) => event.type === "sound")).toHaveLength(1);
  expect(events.filter((event) => event.type === "narration")).toHaveLength(1);
  await page.evaluate(() => { window.playbackEvents = []; });
  await page.locator('.sound-card[data-id="plane"]').click();
  await expect(page.locator("#status")).toContainText("It's an aeroplane! What shall we hear next?");
  expect(await page.evaluate(() => window.playbackEvents[0].src)).toBe("audio/narration/question-vehicle.mp3");
});

test("questions default off on manual taps and can also be disabled for tours", async ({ page }) => {
  await fakePlayback(page);
  await page.goto("/");
  await expect(page.locator("#manual-questions")).not.toBeChecked();
  await expect(page.locator("#shuffle")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#auto-play")).toHaveText("▶ Play tour");
  await page.locator('.sound-card[data-id="dog"]').click();
  await expect(page.locator("#status")).toContainText("What shall we hear next?");
  expect(await page.evaluate(() => window.playbackEvents.map(event => event.type))).toEqual([
    "sound", "sound-ended", "narration", "narration-ended",
  ]);
  await page.evaluate(() => { window.playbackEvents = []; });
  await page.locator("#questions").uncheck();
  await startTour(page);
  await expect.poll(() => page.evaluate(() => window.playbackEvents.some(event => event.type === "narration"))).toBe(true);
  await page.locator("#show-stop").click();
  expect(await page.evaluate(() => window.playbackEvents.some(event => event.type === "question"))).toBe(false);
});

test("tour is a guessing show that plays each transport twice, reveals it, then ends", async ({ page }) => {
  await fakePlayback(page);
  await page.goto("/");
  await page.getByRole("button", { name: "🚗 Transport", exact: true }).click();
  await page.locator("#shuffle").click();
  await page.locator("#pace option:checked").evaluate((option) => { option.value = "5"; });
  await page.evaluate(() => {
    window.scenes = [];
    window.reveals = [];
    new MutationObserver(() => {
      const scene = document.querySelector("#show").dataset.scene;
      if (scene && window.scenes.at(-1) !== scene) {
        window.scenes.push(scene);
        const photo = document.querySelector("#reveal-photo");
        if (scene === "reveal") window.reveals.push({ src: photo.getAttribute("src"), complete: photo.complete && photo.naturalWidth > 0, theme: document.querySelector(".scene-listen").dataset.theme });
      }
    }).observe(document.querySelector("#show"), { attributes: true });
  });
  await startTour(page);
  await expect(page.locator("#show")).toBeVisible();
  await expect(page.locator(".title-panel")).toHaveText(/GUESS THE\s*VEHICLE\s*SOUNDS/);
  await expect(page.locator("#show-options .grownup-panel")).toHaveCount(1);
  await expect(page.locator("#show-options .filters")).toHaveCount(1);
  await expect(page.locator("#show")).toBeHidden({ timeout: 25000 });
  await expect(page.locator("#status")).toContainText("That's the end!");
  const events = await page.evaluate(() => window.playbackEvents);
  const files = events.filter((event) => event.type === "narration").map((event) => event.src.split("/").pop());
  expect(files).toEqual(["car.mp3", "train.mp3", "plane.mp3", "helicopter.mp3", "emergency.mp3", "bicycle.mp3", "motorbike.mp3", "truck.mp3", "bus.mp3", "ship.mp3"]);
  expect(events.filter((event) => event.type === "sound")).toHaveLength(20);
  expect(events.filter((event) => event.type === "question").every((event) => event.src.endsWith("question-vehicle.mp3"))).toBe(true);
  const scenes = await page.evaluate(() => window.scenes);
  expect(scenes.slice(0, 6)).toEqual(["choose", "title", "question", "listen", "reveal", "stripes"]);
  expect(scenes.at(-1)).toBe("end");
  expect(scenes.filter((scene) => scene === "reveal")).toHaveLength(10);
  const reveals = await page.evaluate(() => window.reveals);
  expect(reveals.map((reveal) => reveal.src)).toEqual(files.map((file) => `photos/${file.replace(".mp3", ".jpg")}`));
  expect(reveals.every((reveal) => reveal.complete && reveal.theme === "transport")).toBe(true);
  await expect(page.locator("#show-options .grownup-panel")).toHaveCount(0);
  expect(await page.evaluate(() => document.querySelector(".grownup-panel").nextElementSibling.classList.contains("sound-board"))).toBe(true);
  await expect(page.locator("#reveal-photo")).toHaveAttribute("src", "photos/ship.jpg");
  await expect(page.locator("#reveal-text")).toHaveText("it's a ship");
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.playbackEvents)).toEqual(events);
  await expect(page.locator("#auto-play")).toHaveAttribute("aria-pressed", "false");
});

test("the show counts down from the chosen guess time", async ({ page }) => {
  await fakePlayback(page);
  await page.addInitScript(() => { window.__safariTimeScale = 1; });
  await page.goto("/");
  await startTour(page);
  await expect(page.locator(".scene-listen")).toBeVisible({ timeout: 16000 });
  await expect(page.locator(".listen-title")).toHaveText("LISTEN CAREFULLY");
  await expect(page.locator("#stopwatch-count")).toHaveText("10");
  await expect(page.locator("#stopwatch-count")).toHaveText("8", { timeout: 4000 });
  await expect(page.locator(".scene-listen")).toHaveCSS("background-image", /gradient/);
  await page.locator("#show-options").getByRole("button", { name: "🐾 Animals", exact: true }).click();
  await expect(page.locator("#show")).toBeVisible();
  await expect(page.locator(".title-panel")).toHaveText(/GUESS THE\s*ANIMAL\s*SOUNDS/);
  await expect(page.locator("#auto-play")).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");
  await expect(page.locator("#show")).toBeHidden();
});

test("rapid taps replace playback, and category changes and Escape cancel repeats", async ({ page }) => {
  await fakePlayback(page);
  await page.goto("/");
  await page.locator('.sound-card[data-id="cow"]').click();
  await page.locator('.sound-card[data-id="cat"]').click();
  await expect(page.locator("#status")).toContainText("It's a cat! What shall we hear next?");
  expect(await page.evaluate(() => window.playbackEvents.filter((event) => event.type === "narration").map((event) => event.src))).toEqual(["audio/narration/cat.mp3"]);
  await startTour(page);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "🚗 Transport", exact: true }).click();
  const count = await page.evaluate(() => window.playbackEvents.length);
  await page.waitForTimeout(600);
  expect(await page.evaluate(() => window.playbackEvents.length)).toBe(count);
  await page.locator('.sound-card[data-id="car"]').click();
  await page.keyboard.press("Escape");
  await expect(page.locator(".playing")).toHaveCount(0);
  await expect(page.locator("#stop")).toBeHidden();
});

test("volume reaches recordings and narration, and shuffle does not immediately repeat", async ({ page }) => {
  await fakePlayback(page);
  await page.goto("/");
  await page.locator("#volume").fill("0.3");
  await page.locator("#pace option:checked").evaluate((option) => { option.value = "5"; });
  await startTour(page);
  await expect.poll(async () => page.evaluate(() => window.playbackEvents.filter((event) => event.type === "narration").length), { timeout: 10000 }).toBeGreaterThanOrEqual(3);
  await page.locator("#show-stop").click();
  const events = await page.evaluate(() => window.playbackEvents);
  expect(events.filter((event) => event.type === "sound").every((event) => event.volume === 0.3)).toBe(true);
  expect(events.filter((event) => event.type === "narration").every((event) => event.volume === 0.3 * 0.45)).toBe(true);
  const files = events.filter((event) => event.type === "narration").map((event) => event.src);
  const animals = await page.evaluate(async () => (await import("/data.js")).sounds.filter((sound) => sound.category === "animals").map((sound) => `audio/narration/${sound.id}.mp3`));
  expect(files.every((file) => animals.includes(file))).toBe(true);
  expect(files[0]).not.toBe(files[1]);
  expect(files[1]).not.toBe(files[2]);
});

test("a tour keeps playing in a background tab, but hiding cancels a single tap", async ({ page }) => {
  await fakePlayback(page);
  await page.goto("/");
  await startTour(page);
  const hide = (hidden) => page.evaluate((value) => {
    Object.defineProperty(document, "hidden", { configurable: true, value });
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);
  await hide(true);
  await expect(page.locator("#auto-play")).toHaveAttribute("aria-pressed", "true");
  await hide(false);
  await page.locator("#show-stop").click();
  await page.locator('.sound-card[data-id="cow"]').click();
  await hide(true);
  await expect(page.locator("#stop")).toBeHidden();
  const events = await page.evaluate(() => window.playbackEvents);
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, value: false });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => window.playbackEvents)).toEqual(events);
});

test("music runs only during a tour and stops on manual taps", async ({ page }) => {
  await fakePlayback(page);
  await page.goto("/");
  await expect(page.locator("#music")).toHaveAttribute("aria-pressed", "true");
  expect(await page.evaluate(() => window.playbackEvents)).toEqual([]);
  await startTour(page);
  await expect.poll(() => page.evaluate(() => window.playbackEvents.filter(event => event.type === "music").length)).toBe(1);
  await page.locator("#show-stop").click();
  await page.locator('.sound-card[data-id="cow"]').click();
  await expect(page.locator("#status")).toContainText("It's a cow! What shall we hear next?");
  await expect(page.locator("#music")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#stop")).toBeHidden();
  const music = await page.evaluate(() => window.playbackEvents.find((event) => event.type === "music"));
  expect(music.volume).toBeLessThanOrEqual(0.4);
  expect(await page.evaluate(() => window.playbackEvents.some(event => event.type === "music-stopped"))).toBe(true);
  await startTour(page);
  await page.locator("#show-stop").click();
  await expect(page.locator("#music")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#stop")).toBeHidden();
});

test("music can be toggled off and keeps playing with the tour in a background tab", async ({ page }) => {
  await fakePlayback(page);
  await page.goto("/");
  await startTour(page);
  await page.locator("#show-stop").click();
  await page.locator("#music").click();
  await expect(page.locator("#music")).toHaveAttribute("aria-pressed", "false");
  await page.locator("#music").click();
  await startTour(page);
  const stops = () => page.evaluate(() => window.playbackEvents.filter((event) => event.type === "music-stopped").length);
  const before = await stops();
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, value: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(page.locator("#auto-play")).toHaveAttribute("aria-pressed", "true");
  expect(await stops()).toBe(before);
});

test("music dips while voices and sounds play, then comes back up", async ({ page }) => {
  await fakePlayback(page);
  await page.goto("/");
  await startTour(page);
  await expect.poll(() => page.evaluate(() => window.musicAudio?.volume ?? 1)).toBeLessThan(0.15);
  await page.locator("#show-stop").click();
  await expect.poll(() => page.evaluate(() => window.musicAudio.volume), { timeout: 5000 }).toBeCloseTo(0.65 * 0.55, 2);
});

test("music loading failures are shown explicitly", async ({ page }) => {
  await fakePlayback(page, { failMusic: true });
  await page.goto("/");
  await startTour(page);
  await expect(page.getByRole("alert")).toContainText("background music could not play");
  await expect(page.locator("#music")).toHaveAttribute("aria-pressed", "false");
});

for (const options of [{ failSound: true }, { failNarration: true }]) {
  test(`playback failures are visible and stop the tour ${JSON.stringify(options)}`, async ({ page }) => {
    await fakePlayback(page, options);
    await page.goto("/");
    await startTour(page);
    await expect(page.getByRole("alert")).toBeVisible();
    await expect(page.locator("#auto-play")).toHaveAttribute("aria-pressed", "false");
    await expect(page.locator(".playing")).toHaveCount(0);
  });
}

test("all shipped sounds and voice phrases decode and every sound is attributed", async ({ page }) => {
  await page.goto("/");
  const result = await page.evaluate(async () => {
    const { sounds, narrationText } = await import("/data.js");
    const manifest = await (await fetch("/audio/narration/manifest.json")).json();
    const context = new AudioContext();
    try {
      const files = [
        ...sounds.flatMap((sound) => ["", "narration/"].map((folder) => `${folder}${sound.id}`)),
        "narration/question-animal", "narration/question-vehicle", "music",
      ];
      const clips = await Promise.all(files.map(async (id) => {
        const response = await fetch(`audio/${id}.mp3`);
        if (!response.ok) throw new Error(`Missing ${id}`);
        const audio = await context.decodeAudioData(await response.arrayBuffer());
        const samples = audio.getChannelData(0);
        const rms = Math.sqrt(samples.reduce((sum, value) => sum + value * value, 0) / samples.length);
        return { id, duration: audio.duration, rms, peak: samples.reduce((max, value) => Math.max(max, Math.abs(value)), 0) };
      }));
      return {
        clips,
        phrasesMatch: sounds.every((sound) => manifest.find((entry) => entry.id === sound.id)?.text === narrationText(sound)),
        vowelPhrases: sounds.filter((sound) => ["owl", "elephant", "plane", "emergency"].includes(sound.id)).map(narrationText),
        questions: manifest.filter((entry) => entry.id.startsWith("question-")).map((entry) => entry.text),
        sourceManifest: await (await fetch("/audio/sources.json")).json(),
      };
    } finally { await context.close(); }
  });
  expect(result.clips).toHaveLength(71);
  expect(result.phrasesMatch).toBe(true);
  expect(result.vowelPhrases).toEqual(["It's an elephant!", "It's an owl!", "It's an aeroplane!", "It's an emergency vehicle!"]);
  expect(result.questions).toEqual(["What animal makes this sound?", "What vehicle makes this sound?"]);
  expect(result.clips.find((clip) => clip.id === "music").rms).toBeLessThan(0.12);
  expect(result.sourceManifest.find((entry) => entry.id === "cat").author).toBe("tuberatanka");
  expect(result.sourceManifest.find((entry) => entry.id === "pig").author).toBe("JarredGibb");
  expect(result.sourceManifest.find((entry) => entry.id === "train").author).toBe("Keith Selmes");
  expect(result.sourceManifest.find((entry) => entry.id === "goat").author).toBe("Kinoton");
  expect(result.sourceManifest.find((entry) => entry.id === "monkey").author).toBe("TheKingOfGeeks360");
  expect(result.sourceManifest.find((entry) => entry.id === "goose").author).toBe("TheKingOfGeeks360");
  expect(result.sourceManifest.find((entry) => entry.id === "turkey").author).toBe("klankbeeld");
  expect(result.sourceManifest.find((entry) => entry.id === "parrot").author).toBe("TheKingOfGeeks360");
  expect(result.sourceManifest.find((entry) => entry.id === "wolf").author).toBe("NaturesTemper");
  expect(result.clips.find((clip) => clip.id === "pig").duration).toBeGreaterThan(2);
  expect(result.clips.find(clip => clip.id === "elephant").duration).toBeGreaterThan(2.5);
  expect(result.clips.find(clip => clip.id === "horse").duration).toBeGreaterThan(2.5);
  for (const clip of result.clips) {
    expect(clip.duration, clip.id).toBeGreaterThan(0.25);
    expect(clip.duration, clip.id).toBeLessThan(clip.id === "music" ? 65 : 5.2);
    expect(clip.peak, clip.id).toBeGreaterThan(0.01);
    expect(clip.peak, clip.id).toBeLessThan(0.95);
  }
  const photos = await page.evaluate(async () => {
    const { sounds } = await import("/data.js");
    return Promise.all(sounds.flatMap((sound) => [`photos/${sound.id}.jpg`, `photos/small/${sound.id}.jpg`]).map(async (src) => {
      const image = new Image();
      image.src = src;
      await image.decode();
      return `${image.naturalWidth}x${image.naturalHeight}`;
    }));
  });
  expect(photos).toHaveLength(68);
  expect(new Set(photos)).toEqual(new Set(["1920x1080", "480x270"]));
  await page.goto("/credits.html");
  await expect(page.locator("#credits-body tr")).toHaveCount(34);
  await expect(page.locator("#photo-credits-body tr")).toHaveCount(34);
  await expect(page.locator("#credits-error")).toBeHidden();
  await expect(page.locator("#photo-credits-error")).toBeHidden();
});

test("mobile layout fits and cards remain generous touch targets", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  expect(await page.evaluate(() => document.querySelector(".grownup-panel").compareDocumentPosition(document.querySelector(".sound-board")) & Node.DOCUMENT_POSITION_FOLLOWING)).toBeTruthy();
  for (const card of await page.locator(".sound-card").all()) {
    const box = await card.boundingBox();
    expect(box.width).toBeGreaterThan(140);
    expect(box.height).toBeGreaterThan(150);
  }
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(await page.locator(".sound-card").first().evaluate((element) => getComputedStyle(element).transitionDuration)).toBe("0s");
});
