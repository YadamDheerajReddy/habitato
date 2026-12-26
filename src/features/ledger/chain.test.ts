import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { checkChain, fingerprint, reseal, type LedgerEntry } from "./chain";

const sha = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");
const notes = ["", "a\\|b\\\\", "🔧 fixed 👨‍👩‍👧", "लिफ्ट बंद है", "లిఫ్ట్ పని చేయడం లేదు", "line one\nline two"];
const chain = notes.reduce<LedgerEntry[]>((made, note, at) => {
  const payload = [made.at(-1)?.hash ?? "genesis", "issue", at + 1, "commented", "", "", "", "resident", note, "", 1766500000123456 + at].join("|");
  return [...made, { seq: at + 1, payload, hash: sha(payload) }];
}, []);
const change = (seq: number) => chain.map((entry) => (entry.seq === seq ? { ...entry, payload: entry.payload.replace("resident", "manager") } : entry));

describe("the chain", () => {
  it("makes the same fingerprints as the server, whatever the note holds", async () => {
    for (const note of notes) expect(await fingerprint(note)).toBe(sha(note));
    expect(await checkChain(chain)).toEqual({ entries: 6, firstBroken: null, fingerprints: chain.map((entry) => entry.hash) });
  });
  it.each([1, 3, 6])("names entry %i when it was changed", async (seq) => {
    expect((await checkChain(change(seq))).firstBroken).toBe(seq);
  });
  it("notices a missing entry, a swap, and a changed fingerprint", async () => {
    expect((await checkChain(chain.toSpliced(1, 1))).firstBroken).toBe(3);
    expect((await checkChain([chain[1], chain[0], ...chain.slice(2)])).firstBroken).toBe(2);
    expect((await checkChain(chain.with(2, { ...chain[2], hash: sha("other") }))).firstBroken).toBe(3);
  });
  it("covering up one entry only moves the break to the next", async () => {
    let copy: LedgerEntry[] = change(3);
    for (const next of [4, 5, 6]) {
      copy = await reseal(copy, next - 1);
      expect((await checkChain(copy)).firstBroken).toBe(next);
    }
    copy = await reseal(copy, 6);
    expect((await checkChain(copy)).firstBroken).toBeNull();
    // It fits together again, but it is not the chain whose fingerprint was made public.
    expect(copy.at(-1)!.hash).not.toBe(chain.at(-1)!.hash);
  });
  it("says nothing is wrong with a text that lost its separators, after resealing", async () => {
    const copy = await reseal(chain.with(0, { ...chain[0], payload: "nothing" }), 1);
    expect((await checkChain(copy.slice(0, 1))).firstBroken).toBeNull();
  });
});
