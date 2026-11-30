function aborted() {
  return new DOMException("Playback stopped", "AbortError");
}

export function wait(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(aborted());
    const finish = () => {
      signal.removeEventListener("abort", cancel);
      resolve();
    };
    const timer = setTimeout(finish, ms);
    const cancel = () => {
      clearTimeout(timer);
      reject(aborted());
    };
    signal.addEventListener("abort", cancel, { once: true });
  });
}

export class SoundPlayer {
  constructor(onStage) {
    this.audio = new Audio();
    this.audio.preload = "auto";
    this.volume = 0.65;
    this.voiceVolume = 0.45;
    this.isVoice = false;
    this.onStage = onStage;
  }

  setVolume(volume) {
    this.volume = volume;
    this.audio.volume = volume * (this.isVoice ? this.voiceVolume : 1);
  }

  setVoiceVolume(volume) {
    this.voiceVolume = volume;
    this.setVolume(this.volume);
  }

  stop() {
    this.controller?.abort();
    this.audio.pause();
    this.audio.removeAttribute("src");
  }

  async play(item, { question = false } = {}) {
    this.stop();
    const controller = new AbortController();
    this.controller = controller;
    const { signal } = controller;
    try {
      if (question) {
        this.onStage("question", item);
        const kind = item.category === "animals" ? "animal" : "vehicle";
        await this.playClip(`audio/narration/question-${kind}.mp3`, signal);
        await wait(350, signal);
      }
      for (let repeat = 1; repeat <= 2; repeat++) {
        this.onStage("sound", item, repeat, 2);
        await this.playClip(`audio/${item.id}.mp3`, signal);
        if (repeat < 2) await wait(400, signal);
      }
      await wait(300, signal);
      this.onStage("name", item);
      await this.playClip(`audio/narration/${item.id}.mp3`, signal);
    } finally {
      if (this.controller === controller) {
        this.controller = null;
      }
    }
  }

  playClip(source, signal) {
    this.audio.src = source;
    this.isVoice = source.includes("/narration/");
    this.setVolume(this.volume);
    return new Promise((resolve, reject) => {
      const cleanup = () => {
        clearTimeout(timeout);
        this.audio.removeEventListener("ended", ended);
        this.audio.removeEventListener("error", error);
        signal.removeEventListener("abort", cancel);
      };
      const ended = () => { cleanup(); resolve(); };
      const error = () => { cleanup(); reject(new Error("This sound could not load. Check your connection and tap a picture to try again.")); };
      const cancel = () => { cleanup(); reject(aborted()); };
      const timeout = setTimeout(() => {
        cleanup();
        this.audio.pause();
        reject(new Error("That sound took too long to load. Tap a picture to try again."));
      }, 15000);
      this.audio.addEventListener("ended", ended, { once: true });
      this.audio.addEventListener("error", error, { once: true });
      signal.addEventListener("abort", cancel, { once: true });
      this.audio.play().catch((cause) => {
        if (signal.aborted) return;
        cleanup();
        reject(new Error("Your browser could not start the sound. Tap a picture to try again.", { cause }));
      });
    });
  }
}
