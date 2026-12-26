// Run once a day by GitHub Actions: asks the site for its health, which also keeps the free database
// awake, then adds the new daily fingerprints to ledger/fingerprints.csv. It only ever adds lines.
//   APP_URL=https://... node scripts/save-fingerprints.mjs
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const FILE = "ledger/fingerprints.csv";
const HEADER = "date,entries,fingerprint";

/** The file with any new lines added at the end. Lines already there are never touched. */
export function addFingerprints(file, answer) {
  if (!Array.isArray(answer?.fingerprints)) throw new Error("The site did not answer with fingerprints");
  const lines = file.trim() ? file.trim().split(/\r?\n/) : [HEADER];
  if (lines[0] !== HEADER) throw new Error("The file does not start with the expected heading");
  const known = new Set(lines);
  const fresh = answer.fingerprints.map(({ date, entries, fingerprint }) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isSafeInteger(entries) || entries < 0 || !/^[0-9a-f]{64}$/.test(fingerprint)) throw new Error("The site answered with something that is not a fingerprint");
    return `${date},${entries},${fingerprint}`;
  }).filter((line) => !known.has(line)).sort();
  return { text: `${[...lines, ...fresh].join("\n")}\n`, added: fresh.length };
}

async function ask(url) {
  for (let tries = 1; ; tries++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(20_000) });
      if (!response.ok) throw new Error(`answered ${response.status}`);
      return await response.json();
    } catch (error) {
      if (tries === 5) throw new Error(`${new URL(url).pathname}: ${error.message}`);
      await new Promise((resolve) => setTimeout(resolve, tries * 10_000));
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const site = process.env.APP_URL;
  if (!site) throw new Error("Set APP_URL");
  if ((await ask(`${site}/api/health`)).ok !== true) throw new Error("The database did not answer");
  const answer = await ask(`${site}/api/ledger/root`);
  const { text, added } = addFingerprints(existsSync(FILE) ? readFileSync(FILE, "utf8") : "", answer);
  const newest = answer.fingerprints.map((row) => row.date).sort().at(-1);
  if (!newest || Date.now() - Date.parse(newest) > 3 * 86_400_000) throw new Error("There is no recent fingerprint: check the database's nightly job");
  writeFileSync(FILE, text);
  console.log(`${added} new fingerprints. The newest is from ${newest}.`);
}
