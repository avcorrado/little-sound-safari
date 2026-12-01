import { EdgeTTS } from "node-edge-tts";
import { mkdir, writeFile, rename, stat, readFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { sounds, narrationText, questionText } from "../data.js";

const directory = new URL("../audio/narration/", import.meta.url);
await mkdir(directory, { recursive: true });
const manifestUrl = new URL("manifest.json", directory);
let manifest = [];
try {
  manifest = JSON.parse(await readFile(manifestUrl, "utf8"));
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}
const entries = [
  ...sounds.map((item) => ({ id: item.id, text: narrationText(item) })),
  { id: "question-animal", text: questionText({ category: "animals" }) },
  { id: "question-vehicle", text: questionText({ category: "transport" }) },
];
for (const [index, item] of entries.entries()) {
  const { text } = item;
  const question = item.id.startsWith("question-");
  const settings = {
    voice: "en-GB-MaisieNeural",
    rate: question ? "+0%" : ["+4%", "+7%", "+2%"][index % 3],
    pitch: question ? "+2Hz" : ["+0Hz", "+2Hz", "+1Hz"][index % 3],
  };
  const tts = new EdgeTTS({
    ...settings,
    lang: "en-GB",
    outputFormat: "audio-24khz-96kbitrate-mono-mp3",
    timeout: 20000,
  });
  const target = new URL(`${item.id}.mp3`, directory);
  const previous = manifest.find((entry) => entry.id === item.id);
  let existing = false;
  try {
    existing = (await stat(target)).size > 0
      && previous?.text === text
      && Object.entries(settings).every(([key, value]) => previous?.[key] === value);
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
  manifest = manifest.filter((entry) => entry.id !== item.id);
  manifest.push({ id: item.id, text, ...settings });
  await writeFile(manifestUrl, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`Recorded: ${text}`);
}
