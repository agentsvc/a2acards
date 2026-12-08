import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { loadRegistrySources } from "../scripts/registry-sources.mjs";

const agentSeed = {
  url: "https://agents.a2acards.test/.well-known/agent-card.json",
  category: "Data & Research",
  repoUrl: "https://docs.a2acards.test/agent/",
  mcpUrl: "https://agents.a2acards.test/mcp",
};

function registryFixture(t) {
  const registryDir = fs.mkdtempSync(path.join(os.tmpdir(), "a2acards-seeds-"));
  t.after(() => fs.rmSync(registryDir, { recursive: true, force: true }));
  fs.mkdirSync(path.join(registryDir, "seeds"));
  const config = { feeds: [], maxFailuresBeforePrune: 14 };
  const writeJson = (file, data) => fs.writeFileSync(path.join(registryDir, file), JSON.stringify(data));
  writeJson("sources.json", config);
  return { registryDir, writeJson, config };
}

test("reads independently submitted seed files in filename order with their metadata", (t) => {
  const { registryDir, writeJson, config } = registryFixture(t);
  const otherSeed = { url: "https://cards.a2acards.test/beta.json", category: "Coding & Dev" };
  writeJson("seeds/beta.json", otherSeed);
  writeJson("seeds/alpha.json", agentSeed);

  assert.deepEqual(loadRegistrySources(registryDir), { ...config, seeds: [agentSeed, otherSeed] });
});

test("rejects seed URL duplicates using the crawler's canonical identity", (t) => {
  const { registryDir, writeJson } = registryFixture(t);
  writeJson("seeds/alpha.json", agentSeed);
  writeJson("seeds/beta.json", { ...agentSeed, url: "https://www.agents.a2acards.test/.well-known/agent-card.json/?ref=beta" });

  assert.throws(() => loadRegistrySources(registryDir), /registry\/seeds\/beta\.json: duplicate discovery URL in registry\/seeds\/alpha\.json/);
});

test("rejects the old array, invalid seeds, and JSON symlinks", (t) => {
  const { registryDir, writeJson, config } = registryFixture(t);
  writeJson("sources.json", { ...config, seeds: [agentSeed] });
  assert.throws(() => loadRegistrySources(registryDir), /move each seed to a separate registry\/seeds/);
  writeJson("sources.json", config);

  writeJson("seeds/alpha.json", { ...agentSeed, category: "Unknown category" });
  assert.throws(() => loadRegistrySources(registryDir), /registry\/seeds\/alpha\.json: category must be/);
  writeJson("seeds/alpha.json", { ...agentSeed, url: "https://user:secret@agents.a2acards.test/card.json" });
  assert.throws(() => loadRegistrySources(registryDir), /url must be a public HTTPS URL without credentials/);
  writeJson("seeds/alpha.json", agentSeed);

  fs.symlinkSync("alpha.json", path.join(registryDir, "seeds", "beta.json"));
  assert.throws(() => loadRegistrySources(registryDir), /expected a regular JSON file/);
});
