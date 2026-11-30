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
    this.onStage = onStage;
  }

  setVolume(volume) {
    this.volume = volume;
    this.audio.volume = volume;
    if (this.utterance) this.utterance.volume = volume;
  }

  stop() {
    this.controller?.abort();
    this.audio.pause();
    this.audio.removeAttribute("src");
    window.speechSynthesis?.cancel();
    this.utterance = null;
  }

  async play(item) {
    this.stop();
    const controller = new AbortController();
    this.controller = controller;
    const { signal } = controller;
    this.audio.src = `audio/${item.id}.mp3`;
    this.audio.volume = this.volume;
    this.onStage("sound", item);
    try {
      await this.playRecording(signal);
      await wait(300, signal);
      this.onStage("name", item);
      await this.sayName(item.name, signal);
    } finally {
      if (this.controller === controller) {
        this.controller = null;
        this.utterance = null;
      }
    }
  }

  playRecording(signal) {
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

  sayName(name, signal) {
    return new Promise((resolve, reject) => {
      if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) {
        reject(new Error("This browser cannot say the names. Please try a current version of Safari, Chrome, Edge, or Firefox."));
        return;
      }
      const speech = window.speechSynthesis;
      const utterance = new SpeechSynthesisUtterance(name);
      this.utterance = utterance;
      utterance.lang = "en-GB";
      utterance.rate = 0.8;
      utterance.volume = this.volume;
      const voices = speech.getVoices();
      const voice = voices.find((voice) => voice.lang === "en-GB" && voice.localService)
        || voices.find((voice) => voice.lang.startsWith("en") && voice.localService)
        || voices.find((voice) => voice.lang.startsWith("en"));
      if (voice) utterance.voice = voice;
      const cleanup = () => {
        clearTimeout(timeout);
        signal.removeEventListener("abort", cancel);
        utterance.onend = null;
        utterance.onerror = null;
      };
      const cancel = () => { cleanup(); reject(aborted()); };
      const timeout = setTimeout(() => {
        cleanup();
        speech.cancel();
        reject(new Error("The spoken name did not finish. Check that an English voice is enabled on your device, then try again."));
      }, 12000);
      signal.addEventListener("abort", cancel, { once: true });
      utterance.onend = () => { cleanup(); resolve(); };
      utterance.onerror = () => {
        cleanup();
        reject(new Error("The name could not be spoken. Check your device voice settings, then tap a picture to try again."));
      };
      speech.speak(utterance);
    });
  }
}
