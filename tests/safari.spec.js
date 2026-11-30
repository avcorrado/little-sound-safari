import { test, expect } from "@playwright/test";

async function fakePlayback(page, { failSound = false, failNarration = false, failMusic = false } = {}) {
  await page.addInitScript(({ failSound, failNarration, failMusic }) => {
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
        if (this.loop) return Promise.resolve();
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

test("starts quietly and plays a question, two sounds, then the answer", async ({ page }) => {
  await fakePlayback(page);
  await page.goto("/");
  await expect(page.locator(".sound-card")).toHaveCount(28);
  expect(await page.evaluate(() => window.playbackEvents)).toEqual([]);
  await page.getByRole("button", { name: "🐾 Animals", exact: true }).click();
  await expect(page.locator(".sound-card")).toHaveCount(18);
  await page.getByRole("button", { name: "Play Dog", exact: true }).click();
  await expect(page.locator("#status")).toContainText("It's a dog! What shall we hear next?");
  const events = await page.evaluate(() => window.playbackEvents);
  expect(events.map((event) => event.type)).toEqual([
    "question", "question-ended", "sound", "sound-ended", "sound", "sound-ended", "narration", "narration-ended",
  ]);
  expect(events[0].src).toBe("audio/narration/question-animal.mp3");
  expect(events[6].src).toBe("audio/narration/dog.mp3");
  await page.getByRole("button", { name: "🚗 Transport", exact: true }).click();
  await expect(page.locator(".sound-card")).toHaveCount(10);
  await expect(page.locator("#featured")).toHaveAttribute("aria-label", "Play Car");
});

test("vowel names use an and transport has its own opening question", async ({ page }) => {
  await fakePlayback(page);
  await page.goto("/");
  await page.locator('.sound-card[data-id="elephant"]').click();
  await expect(page.locator("#status")).toContainText("It's an elephant! What shall we hear next?");
  const events = await page.evaluate(() => window.playbackEvents);
  expect(events.filter((event) => event.type === "sound")).toHaveLength(2);
  expect(events.filter((event) => event.type === "narration")).toHaveLength(1);
  await page.evaluate(() => { window.playbackEvents = []; });
  await page.locator('.sound-card[data-id="plane"]').click();
  await expect(page.locator("#status")).toContainText("It's an aeroplane! What shall we hear next?");
  expect(await page.evaluate(() => window.playbackEvents[0].src)).toBe("audio/narration/question-vehicle.mp3");
});

test("tour loops only the selected category and stops without queued sounds", async ({ page }) => {
  await fakePlayback(page);
  await page.goto("/");
  await page.getByRole("button", { name: "🚗 Transport", exact: true }).click();
  await page.locator("#pace option:checked").evaluate((option) => { option.value = "5"; });
  await page.locator("#auto-play").click();
  await expect.poll(async () => page.evaluate(() => window.playbackEvents.filter((event) => event.type === "narration").length), { timeout: 25000 }).toBeGreaterThanOrEqual(11);
  await page.locator("#auto-play").click();
  const events = await page.evaluate(() => window.playbackEvents);
  const files = events.filter((event) => event.type === "narration").map((event) => event.src.split("/").pop());
  expect(files.slice(0, 11)).toEqual(["car.mp3", "train.mp3", "plane.mp3", "helicopter.mp3", "emergency.mp3", "bicycle.mp3", "motorbike.mp3", "truck.mp3", "bus.mp3", "ship.mp3", "car.mp3"]);
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => window.playbackEvents)).toEqual(events);
  await expect(page.locator("#auto-play")).toHaveAttribute("aria-pressed", "false");
});

test("rapid taps replace playback, and category changes and Escape cancel repeats", async ({ page }) => {
  await fakePlayback(page);
  await page.goto("/");
  await page.locator('.sound-card[data-id="cow"]').click();
  await page.locator('.sound-card[data-id="cat"]').click();
  await expect(page.locator("#status")).toContainText("It's a cat! What shall we hear next?");
  expect(await page.evaluate(() => window.playbackEvents.filter((event) => event.type === "narration").map((event) => event.src))).toEqual(["audio/narration/cat.mp3"]);
  await page.locator("#auto-play").click();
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
  await page.locator("#shuffle").check();
  await page.locator("#pace option:checked").evaluate((option) => { option.value = "5"; });
  await page.locator("#auto-play").click();
  await expect.poll(async () => page.evaluate(() => window.playbackEvents.filter((event) => event.type === "narration").length), { timeout: 10000 }).toBeGreaterThanOrEqual(3);
  await page.locator("#auto-play").click();
  const events = await page.evaluate(() => window.playbackEvents);
  expect(events.filter((event) => event.type === "sound" || event.type === "narration").every((event) => event.volume === 0.3)).toBe(true);
  const files = events.filter((event) => event.type === "narration").map((event) => event.src);
  expect(files[0]).not.toBe(files[1]);
  expect(files[1]).not.toBe(files[2]);
});

test("hiding the page cancels playback and never resumes it automatically", async ({ page }) => {
  await fakePlayback(page);
  await page.goto("/");
  await page.locator("#auto-play").click();
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, value: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(page.locator("#auto-play")).toHaveAttribute("aria-pressed", "false");
  const events = await page.evaluate(() => window.playbackEvents);
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, value: false });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => window.playbackEvents)).toEqual(events);
});

test("music is optional, stays quiet under the game, and Stop silences everything", async ({ page }) => {
  await fakePlayback(page);
  await page.goto("/");
  await expect(page.locator("#music")).toHaveAttribute("aria-pressed", "false");
  await page.locator("#music").click();
  await expect(page.locator("#music")).toHaveAttribute("aria-pressed", "true");
  await page.locator('.sound-card[data-id="cow"]').click();
  await expect(page.locator("#status")).toContainText("It's a cow! What shall we hear next?");
  await expect(page.locator("#music")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#stop")).toBeVisible();
  const music = await page.evaluate(() => window.playbackEvents.find((event) => event.type === "music"));
  expect(music.volume).toBeLessThan(0.65);
  await page.locator("#stop").click();
  await expect(page.locator("#music")).toHaveAttribute("aria-pressed", "false");
  expect(await page.evaluate(() => window.playbackEvents.at(-1).type)).toBe("music-stopped");
  await expect(page.locator("#stop")).toBeHidden();
});

test("music can be toggled off and is also stopped when the page is hidden", async ({ page }) => {
  await fakePlayback(page);
  await page.goto("/");
  await page.locator("#music").click();
  await page.locator("#music").click();
  await expect(page.locator("#music")).toHaveAttribute("aria-pressed", "false");
  await page.locator("#music").click();
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, value: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(page.locator("#music")).toHaveAttribute("aria-pressed", "false");
});

test("music loading failures are shown explicitly", async ({ page }) => {
  await fakePlayback(page, { failMusic: true });
  await page.goto("/");
  await page.locator("#music").click();
  await expect(page.getByRole("alert")).toContainText("background music could not play");
  await expect(page.locator("#music")).toHaveAttribute("aria-pressed", "false");
});

for (const options of [{ failSound: true }, { failNarration: true }]) {
  test(`playback failures are visible and stop the tour ${JSON.stringify(options)}`, async ({ page }) => {
    await fakePlayback(page, options);
    await page.goto("/");
    await page.locator("#auto-play").click();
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
        return { id, duration: audio.duration, peak: samples.reduce((max, value) => Math.max(max, Math.abs(value)), 0) };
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
  expect(result.clips).toHaveLength(59);
  expect(result.phrasesMatch).toBe(true);
  expect(result.vowelPhrases).toEqual(["It's an elephant!", "It's an owl!", "It's an aeroplane!", "It's an emergency vehicle!"]);
  expect(result.questions).toEqual(["What is this animal?", "What is this vehicle?"]);
  expect(result.sourceManifest.find((entry) => entry.id === "cat").author).toBe("freemaster2");
  for (const clip of result.clips) {
    expect(clip.duration, clip.id).toBeGreaterThan(0.25);
    expect(clip.duration, clip.id).toBeLessThan(clip.id === "music" ? 25 : 5);
    expect(clip.peak, clip.id).toBeGreaterThan(0.01);
    expect(clip.peak, clip.id).toBeLessThan(clip.id === "music" ? 0.25 : 0.95);
  }
  await page.goto("/credits.html");
  await expect(page.locator("tbody tr")).toHaveCount(28);
  await expect(page.locator("#credits-error")).toBeHidden();
});

test("mobile layout fits and cards remain generous touch targets", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  for (const card of await page.locator(".sound-card").all()) {
    const box = await card.boundingBox();
    expect(box.width).toBeGreaterThan(140);
    expect(box.height).toBeGreaterThan(150);
  }
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(await page.locator(".sound-card").first().evaluate((element) => getComputedStyle(element).transitionDuration)).toBe("0s");
});
