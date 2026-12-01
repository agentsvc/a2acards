import fs from "node:fs";
import path from "node:path";
import { getChangedSeoUrls, INDEXNOW_KEY, readSeoIndex, SITE_ORIGIN } from "./seo-index.mjs";

const rootDir = path.resolve(import.meta.dirname, "..");
const manifestPath = path.join(rootDir, "src", "generated", "seo-index.json");
const batchSize = 10_000;

async function main() {
  const current = readSeoIndex(manifestPath);
  if (!current) throw new Error("Run npm run build to generate the SEO manifest before notifying IndexNow.");

  const previous = current.notifiedPages === undefined
    ? readSeoIndex(process.env.SEO_PREVIOUS_INDEX)
    : undefined;
  const urls = getChangedSeoUrls(current, previous);
  if (urls.length === 0) {
    console.log("IndexNow: no canonical URLs changed.");
    return;
  }

  const notifiedPages = current.notifiedPages ?? previous?.notifiedPages ?? previous?.pages ?? {};
  if (Object.keys(notifiedPages).length === 0) {
    console.log("IndexNow: starting a baseline with the current canonical URLs.");
  }

  for (let offset = 0; offset < urls.length; offset += batchSize) {
    const urlList = urls.slice(offset, offset + batchSize);
    const response = await fetch("https://api.indexnow.org/indexnow", {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({
        host: new URL(SITE_ORIGIN).hostname,
        key: INDEXNOW_KEY,
        keyLocation: `${SITE_ORIGIN}/${INDEXNOW_KEY}.txt`,
        urlList,
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (response.status !== 200 && response.status !== 202) {
      throw new Error(`IndexNow returned HTTP ${response.status}. The previous notification baseline will be reused.`);
    }
    console.log(`IndexNow accepted ${urlList.length} URLs (HTTP ${response.status}).`);
  }

  const acceptedIndex = { ...current, notifiedPages: current.pages };
  const temporaryPath = `${manifestPath}.notified`;
  try {
    fs.writeFileSync(temporaryPath, JSON.stringify(acceptedIndex, null, 2) + "\n", "utf8");
    fs.renameSync(temporaryPath, manifestPath);
  } finally {
    fs.rmSync(temporaryPath, { force: true });
  }
}

await main();
