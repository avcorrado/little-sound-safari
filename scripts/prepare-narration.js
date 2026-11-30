import { EdgeTTS } from "node-edge-tts";
import { mkdir, writeFile, rename, stat } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { sounds, narrationText } from "../data.js";

const directory = new URL("../audio/narration/", import.meta.url);
await mkdir(directory, { recursive: true });
const tts = new EdgeTTS({
  voice: "en-GB-SoniaNeural",
  lang: "en-GB",
  rate: "-4%",
  outputFormat: "audio-24khz-96kbitrate-mono-mp3",
  timeout: 20000,
});
const manifest = [];
const entries = [
  ...sounds.map((item) => ({ id: item.id, text: narrationText(item) })),
  { id: "question-animal", text: "What is this animal?" },
  { id: "question-vehicle", text: "What is this vehicle?" },
];
for (const item of entries) {
  const { text } = item;
  const target = new URL(`${item.id}.mp3`, directory);
  let existing = false;
  try {
    existing = (await stat(target)).size > 0;
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  if (!existing) {
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        await delay(4000);
        const temporary = new URL(`${item.id}.tmp`, directory);
        await tts.ttsPromise(text, fileURLToPath(temporary));
        await rename(temporary, target);
        break;
      } catch (error) {
        if (!error.message.includes("429") || attempt === 3) throw error;
        console.warn(`Narration service is busy. Waiting ${attempt * 30} seconds before retrying.`);
        await delay(attempt * 30000);
      }
    }
  }
  manifest.push({ id: item.id, text, voice: "en-GB-SoniaNeural" });
  console.log(`Recorded: ${text}`);
}
await writeFile(new URL("manifest.json", directory), `${JSON.stringify(manifest, null, 2)}\n`);
