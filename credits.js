import { sounds } from "./data.js";

try {
  const response = await fetch("audio/sources.json");
  if (!response.ok) throw new Error(`Credits returned ${response.status}`);
  const sources = await response.json();
  for (const source of sources) {
    const row = document.createElement("tr");
    const name = document.createElement("td");
    name.textContent = sounds.find((sound) => sound.id === source.id).name;
    const creator = document.createElement("td");
    const link = document.createElement(source.source ? "a" : "span");
    link.textContent = source.author;
    if (source.source) link.href = source.source;
    creator.append(link);
    const license = document.createElement("td");
    license.textContent = source.originalLicense;
    row.append(name, creator, license);
    document.querySelector("#credits-body").append(row);
  }
} catch (error) {
  document.querySelector("#credits-error").hidden = false;
  console.error("Could not load sound credits:", error);
}
