import { sounds } from "./data.js";

async function fillCredits(url, bodySelector, errorSelector) {
  try {
    const response = await fetch(url);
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
      const licenseLink = document.createElement(source.licenseUrl ? "a" : "span");
      licenseLink.textContent = source.originalLicense;
      if (source.licenseUrl) licenseLink.href = source.licenseUrl;
      license.append(licenseLink);
      row.append(name, creator, license);
      document.querySelector(bodySelector).append(row);
    }
  } catch (error) {
    document.querySelector(errorSelector).hidden = false;
    console.error(`Could not load credits from ${url}:`, error);
  }
}

await Promise.all([
  fillCredits("audio/sources.json", "#credits-body", "#credits-error"),
  fillCredits("photos/sources.json", "#photo-credits-body", "#photo-credits-error"),
]);
