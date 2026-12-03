import { KokoroTTS } from "kokoro-js";
import { execFileSync } from "node:child_process";
import { mkdir, writeFile, rm, stat, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { sounds, narrationText, questionText } from "../data.js";

const model = "onnx-community/Kokoro-82M-v1.0-ONNX";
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
let tts;
for (const item of entries) {
  const { text } = item;
  const settings = { voice: "af_heart", speed: 0.78, model };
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
    tts ??= await KokoroTTS.from_pretrained(model, { dtype: "fp32", device: "cpu" });
    const audio = await tts.generate(text, { voice: settings.voice, speed: settings.speed });
    const wav = new URL(`${item.id}.wav`, directory);
    await audio.save(fileURLToPath(wav));
    execFileSync("ffmpeg", [
      "-v", "error", "-y", "-i", fileURLToPath(wav),
      "-af", "silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse,apad=pad_dur=0.15,loudnorm=I=-16:TP=-1.5:LRA=11",
      "-ar", "24000", "-ac", "1", "-b:a", "96k", fileURLToPath(target),
    ]);
    await rm(wav);
  }
  manifest = manifest.filter((entry) => entry.id !== item.id);
  manifest.push({ id: item.id, text, ...settings });
  await writeFile(manifestUrl, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`Recorded: ${text}`);
}
