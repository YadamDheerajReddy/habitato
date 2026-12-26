/** One entry as the database fingerprinted it: the exact text, and the stored fingerprint. */
export type LedgerEntry = { seq: number; payload: string; hash: string };
export type ChainCheck = { entries: number; /** The number of the first entry that does not match. */ firstBroken: number | null; /** Worked out here, one for each entry. */ fingerprints: string[] };

const FIRST = "genesis";

/** SHA-256 in hex, worked out by this browser. */
export async function fingerprint(text: string): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** The same sums as the server: each entry matches its fingerprint, holds the one before, and none is missing. */
export async function checkChain(entries: LedgerEntry[]): Promise<ChainCheck> {
  const fingerprints = await Promise.all(entries.map((entry) => fingerprint(entry.payload)));
  const broken = entries.find((entry, at) =>
    entry.seq !== at + 1 || entry.hash !== fingerprints[at] || !entry.payload.startsWith(`${at ? entries[at - 1].hash : FIRST}|`));
  return { entries: entries.length, firstBroken: broken?.seq ?? null, fingerprints };
}

/** What a cheat would have to do: point an entry at the one before it, and give it a new fingerprint. */
export async function reseal(entries: LedgerEntry[], seq: number): Promise<LedgerEntry[]> {
  const at = entries.findIndex((entry) => entry.seq === seq);
  if (at < 0) return entries;
  const { payload } = entries[at];
  const joined = `${at ? entries[at - 1].hash : FIRST}${payload.includes("|") ? payload.slice(payload.indexOf("|")) : `|${payload}`}`;
  return entries.with(at, { seq, payload: joined, hash: await fingerprint(joined) });
}
