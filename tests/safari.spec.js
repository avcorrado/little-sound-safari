import { test, expect } from "@playwright/test";

async function fakePlayback(page, { failSound = false, failNarration = false } = {}) {
  await page.addInitScript(({ failSound, failNarration }) => {
    window.playbackEvents = [];
    class FakeAudio extends EventTarget {
      play() {
        const type = this.src.includes("/narration/") ? "narration" : "sound";
        window.playbackEvents.push({ type, src: this.src, volume: this.volume });
        if ((type === "sound" && failSound) || (type === "narration" && failNarration)) {
          return Promise.reject(new Error("Audio blocked"));
        }
        this.timer = setTimeout(() => {
          window.playbackEvents.push({ type: `${type}-ended`, src: this.src });
          this.dispatchEvent(new Event("ended"));
        }, 60);
        return Promise.resolve();
      }
      pause() { clearTimeout(this.timer); }
      removeAttribute() { this.src = ""; }
    }
    window.Audio = FakeAudio;
    // Recorded narration must work even when the device has no speech engine.
    Object.defineProperty(window, "speechSynthesis", { value: undefined });
  }, { failSound, failNarration });
}

test("starts quietly, filters categories, and repeats sound three times before narration", async ({ page }) => {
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
    "sound", "sound-ended", "sound", "sound-ended", "sound", "sound-ended", "narration", "narration-ended",
  ]);
  expect(events[6].src).toBe("audio/narration/dog.mp3");
  await page.getByRole("button", { name: "🚗 Transport", exact: true }).click();
  await expect(page.locator(".sound-card")).toHaveCount(10);
  await expect(page.locator("#featured")).toHaveAttribute("aria-label", "Play Car");
});

test("two repeats can be selected and vowel names use an", async ({ page }) => {
  await fakePlayback(page);
  await page.goto("/");
  await page.selectOption("#repeats", "2");
  await page.locator('.sound-card[data-id="elephant"]').click();
  await expect(page.locator("#status")).toContainText("It's an elephant! What shall we hear next?");
  const events = await page.evaluate(() => window.playbackEvents);
  expect(events.filter((event) => event.type === "sound")).toHaveLength(2);
  expect(events.filter((event) => event.type === "narration")).toHaveLength(1);
});

test("tour loops only the selected category and stops without queued sounds", async ({ page }) => {
  await fakePlayback(page);
  await page.goto("/");
  await page.getByRole("button", { name: "🚗 Transport", exact: true }).click();
  await page.selectOption("#repeats", "2");
  await page.locator("#pace option:checked").evaluate((option) => { option.value = "5"; });
  await page.locator("#auto-play").click();
  await expect.poll(async () => page.evaluate(() => window.playbackEvents.filter((event) => event.type === "narration").length), { timeout: 20000 }).toBeGreaterThanOrEqual(11);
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
  await page.selectOption("#repeats", "2");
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
      const clips = await Promise.all(sounds.flatMap((sound) => ["", "narration/"].map(async (folder) => {
        const response = await fetch(`audio/${folder}${sound.id}.mp3`);
        if (!response.ok) throw new Error(`Missing ${folder}${sound.id}`);
        const audio = await context.decodeAudioData(await response.arrayBuffer());
        const samples = audio.getChannelData(0);
        return { id: sound.id, narration: Boolean(folder), duration: audio.duration, peak: samples.reduce((max, value) => Math.max(max, Math.abs(value)), 0) };
      })));
      return {
        clips,
        phrasesMatch: sounds.every((sound) => manifest.find((entry) => entry.id === sound.id)?.text === narrationText(sound)),
        vowelPhrases: sounds.filter((sound) => ["owl", "elephant", "plane", "emergency"].includes(sound.id)).map(narrationText),
      };
    } finally { await context.close(); }
  });
  expect(result.clips).toHaveLength(56);
  expect(result.phrasesMatch).toBe(true);
  expect(result.vowelPhrases).toEqual(["It's an elephant!", "It's an owl!", "It's an aeroplane!", "It's an emergency vehicle!"]);
  for (const clip of result.clips) {
    expect(clip.duration, clip.id).toBeGreaterThan(0.25);
    expect(clip.duration, clip.id).toBeLessThan(5);
    expect(clip.peak, clip.id).toBeGreaterThan(0.01);
    expect(clip.peak, clip.id).toBeLessThanOrEqual(1);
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
