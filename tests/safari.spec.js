import { test, expect } from "@playwright/test";

async function fakePlayback(page, { failAudio = false, failSpeech = false, noSpeech = false } = {}) {
  await page.addInitScript(({ failAudio, failSpeech, noSpeech }) => {
    window.playbackEvents = [];
    class FakeAudio extends EventTarget {
      play() {
        window.playbackEvents.push({ type: "sound", src: this.src, volume: this.volume });
        if (failAudio) return Promise.reject(new Error("Audio blocked"));
        this.timer = setTimeout(() => {
          window.playbackEvents.push({ type: "sound-ended", src: this.src });
          this.dispatchEvent(new Event("ended"));
        }, 60);
        return Promise.resolve();
      }
      pause() { clearTimeout(this.timer); }
      removeAttribute() { this.src = ""; }
    }
    window.Audio = FakeAudio;
    class Utterance { constructor(text) { this.text = text; } }
    Object.defineProperty(window, "SpeechSynthesisUtterance", { value: Utterance });
    Object.defineProperty(window, "speechSynthesis", { value: noSpeech ? undefined : {
      getVoices: () => [{ lang: "en-GB", localService: true }],
      speak(utterance) {
        window.playbackEvents.push({ type: "speech", text: utterance.text, volume: utterance.volume });
        this.timer = setTimeout(() => {
          if (failSpeech) utterance.onerror?.({ error: "voice-unavailable" });
          else utterance.onend?.();
        }, 60);
      },
      cancel() { clearTimeout(this.timer); },
    } });
  }, { failAudio, failSpeech, noSpeech });
}

test("starts quietly, filters animals and transport, and plays sound before name", async ({ page }) => {
  await fakePlayback(page);
  await page.goto("/");
  await expect(page.locator(".sound-card")).toHaveCount(14);
  expect(await page.evaluate(() => window.playbackEvents)).toEqual([]);
  await page.getByRole("button", { name: "🐾 Animals", exact: true }).click();
  await expect(page.locator(".sound-card")).toHaveCount(8);
  await page.getByRole("button", { name: "Play Dog", exact: true }).click();
  await expect(page.locator("#status")).toContainText("That was a dog");
  const events = await page.evaluate(() => window.playbackEvents);
  expect(events.map((event) => event.type)).toEqual(["sound", "sound-ended", "speech"]);
  expect(events[2].text).toBe("Dog");
  await page.getByRole("button", { name: "🚗 Transport", exact: true }).click();
  await expect(page.locator(".sound-card")).toHaveCount(6);
  await expect(page.locator("#featured")).toHaveAttribute("aria-label", "Play Car");
});

test("tour loops only the selected category and stops without queued sounds", async ({ page }) => {
  await fakePlayback(page);
  await page.goto("/");
  await page.getByRole("button", { name: "🚗 Transport", exact: true }).click();
  await page.selectOption("#pace", "1200");
  // Keep the genuine sequencer but shorten inter-item gaps for the loop test.
  await page.locator("#pace option:checked").evaluate((option) => { option.value = "5"; });
  await page.getByRole("button", { name: "Play automatically", exact: false }).click();
  await expect.poll(async () => page.evaluate(() => window.playbackEvents.filter((event) => event.type === "speech").length)).toBeGreaterThanOrEqual(7);
  await page.getByRole("button", { name: "Stop the tour", exact: false }).click();
  const events = await page.evaluate(() => window.playbackEvents);
  const names = events.filter((event) => event.type === "speech").map((event) => event.text);
  expect(names.slice(0, 7)).toEqual(["Car", "Train", "Aeroplane", "Helicopter", "Emergency vehicle", "Bicycle", "Car"]);
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => window.playbackEvents)).toEqual(events);
  await expect(page.locator("#auto-play")).toHaveAttribute("aria-pressed", "false");
});

test("rapid taps replace playback, and category changes and Escape cancel", async ({ page }) => {
  await fakePlayback(page);
  await page.goto("/");
  await page.locator('.sound-card[data-id="cow"]').click();
  await page.locator('.sound-card[data-id="cat"]').click();
  await expect(page.locator("#status")).toContainText("That was a cat");
  expect(await page.evaluate(() => window.playbackEvents.filter((event) => event.type === "speech").map((event) => event.text))).toEqual(["Cat"]);
  await page.locator("#auto-play").click();
  await page.getByRole("button", { name: "🚗 Transport", exact: true }).click();
  const count = await page.evaluate(() => window.playbackEvents.length);
  await page.waitForTimeout(450);
  expect(await page.evaluate(() => window.playbackEvents.length)).toBe(count);
  await page.locator('.sound-card[data-id="car"]').click();
  await page.keyboard.press("Escape");
  await expect(page.locator(".playing")).toHaveCount(0);
  await expect(page.locator("#stop")).toBeHidden();
});

test("volume reaches recordings and speech and shuffle does not immediately repeat", async ({ page }) => {
  await fakePlayback(page);
  await page.goto("/");
  await page.locator("#volume").fill("0.3");
  await page.locator("#shuffle").check();
  await page.locator("#pace option:checked").evaluate((option) => { option.value = "5"; });
  await page.locator("#auto-play").click();
  await expect.poll(async () => page.evaluate(() => window.playbackEvents.filter((event) => event.type === "speech").length)).toBeGreaterThanOrEqual(3);
  await page.locator("#auto-play").click();
  const events = await page.evaluate(() => window.playbackEvents);
  expect(events.filter((event) => event.type === "sound" || event.type === "speech").every((event) => event.volume === 0.3)).toBe(true);
  const names = events.filter((event) => event.type === "speech").map((event) => event.text);
  expect(names[0]).not.toBe(names[1]);
  expect(names[1]).not.toBe(names[2]);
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

for (const options of [{ failAudio: true }, { failSpeech: true }, { noSpeech: true }]) {
  test(`playback failures are visible and stop the tour ${JSON.stringify(options)}`, async ({ page }) => {
    await fakePlayback(page, options);
    await page.goto("/");
    await page.locator("#auto-play").click();
    await expect(page.getByRole("alert")).toBeVisible();
    await expect(page.locator("#auto-play")).toHaveAttribute("aria-pressed", "false");
    await expect(page.locator(".playing")).toHaveCount(0);
  });
}

test("all shipped recordings decode and credits have every attribution", async ({ page }) => {
  await page.goto("/");
  const recordings = await page.evaluate(async () => {
    const { sounds } = await import("/data.js");
    const context = new AudioContext();
    try {
      return await Promise.all(sounds.map(async (sound) => {
        const response = await fetch(`audio/${sound.id}.mp3`);
        if (!response.ok) throw new Error(`Missing ${sound.id}`);
        const audio = await context.decodeAudioData(await response.arrayBuffer());
        const samples = audio.getChannelData(0);
        return { id: sound.id, duration: audio.duration, peak: samples.reduce((max, value) => Math.max(max, Math.abs(value)), 0) };
      }));
    } finally { await context.close(); }
  });
  expect(recordings).toHaveLength(14);
  for (const recording of recordings) {
    expect(recording.duration).toBeGreaterThan(2);
    expect(recording.duration).toBeLessThan(5.2);
    expect(recording.peak).toBeGreaterThan(0.01);
    expect(recording.peak).toBeLessThan(0.85);
  }
  await page.goto("/credits.html");
  await expect(page.locator("tbody tr")).toHaveCount(14);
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
