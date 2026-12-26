// Makes the push keys and the worker's secret (document 02, section 11).
//   node scripts/make-keys.mjs           fills the blank ones in .env.local. Never replaces one that is set
//   node scripts/make-keys.mjs --print   prints a fresh set instead, for the automatic tests
import { createECDH, randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const pair = createECDH("prime256v1");
pair.generateKeys();
const fresh = {
  NEXT_PUBLIC_VAPID_PUBLIC_KEY: pair.getPublicKey("base64url"),
  VAPID_PRIVATE_KEY: Buffer.from(pair.getPrivateKey("hex").padStart(64, "0"), "hex").toString("base64url"),
  WORKER_SECRET: randomBytes(32).toString("base64url"),
};

if (process.argv.includes("--print")) {
  for (const [name, value] of Object.entries(fresh)) console.log(`${name}=${value}`);
  process.exit();
}

const path = ".env.local";
if (!existsSync(path)) {
  console.error("There is no .env.local here. Copy .env.example to .env.local first.");
  process.exit(1);
}
let text = readFileSync(path, "utf8");
const line = (name) => new RegExp(`^${name}=(.*)$`, "m");
const isSet = (name) => Boolean(text.match(line(name))?.[1].replace(/(^|\s)#.*$/, "").trim());
if (isSet("NEXT_PUBLIC_VAPID_PUBLIC_KEY") !== isSet("VAPID_PRIVATE_KEY")) {
  console.error("Only one of the two VAPID keys is set. They belong together: empty both lines, then run this again.");
  process.exit(1);
}
const made = Object.keys(fresh).filter((name) => !isSet(name));
for (const name of made) {
  const next = `${name}=${fresh[name]}`;
  text = line(name).test(text) ? text.replace(line(name), () => next) : `${text.trimEnd()}\n${next}\n`;
}
writeFileSync(path, text);
// Names only. The values stay in the file.
console.log(made.length ? `Added to .env.local: ${made.join(", ")}` : "All three are already set. Nothing changed.");
