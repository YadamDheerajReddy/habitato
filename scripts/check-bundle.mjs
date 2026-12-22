// Fails if any server-only value reached the files sent to browsers. Run after `npm run build`.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = ".next/static";
const names = ["SUPABASE_SECRET_KEY", "GEMINI_API_KEY", "VAPID_PRIVATE_KEY", "WORKER_SECRET"];
const values = names.map((name) => [name, process.env[name]?.trim()]).filter(([, value]) => value);
const looksSecret = /sb_secret_[A-Za-z0-9_-]{10,}/;

const files = readdirSync(root, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile());
const leaks = [];
for (const file of files) {
  const path = join(file.parentPath, file.name);
  const text = readFileSync(path, "utf8");
  for (const [name, value] of values) if (text.includes(value)) leaks.push(`${name} in ${path}`);
  if (looksSecret.test(text)) leaks.push(`a Supabase secret key in ${path}`);
}

if (leaks.length) {
  console.error(`Secrets found in browser files:\n  ${leaks.join("\n  ")}`);
  process.exit(1);
}
console.log(`Checked ${files.length} browser files against ${values.length} server settings. No secrets found.`);
