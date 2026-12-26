import { createECDH, randomBytes } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { keysMatch } from "@/lib/env/keys";
import { sendPush } from "./send";
import { hasSecret, runWorker, type Outcome, type Target, type WorkerParts } from "./worker";

const note = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const phone = (n: number, name: string): Target => ({ notification_id: note(n), subscription_id: name, endpoint: `https://web.push.apple.com/${name}`, p256dh: "", auth: "" });
const job = (n: number) => ({ id: n, payload: { notification_id: note(n), title: `News ${n}`, url: "/i/1" } });

function parts(jobs: { id: number; payload: unknown }[], phones: Target[], outcome: (target: Target) => Outcome) {
  const queue = [...jobs];
  return {
    claim: vi.fn(async (limit: number) => queue.splice(0, limit)),
    targets: vi.fn(async (ids: string[]) => phones.filter((item) => ids.includes(item.notification_id))),
    send: vi.fn(async (target: Target) => outcome(target)),
    drop: vi.fn(async () => {}),
    finish: vi.fn(async () => {}),
    timeLeft: () => true,
  } satisfies WorkerParts;
}

describe("the worker", () => {
  it("sends to every phone, forgets the ones that are gone, and finishes the job", async () => {
    const work = parts([job(1)], [phone(1, "a"), phone(1, "b")], (target) => (target.subscription_id === "b" ? "gone" : "sent"));
    expect(await runWorker(work)).toEqual({ sent: 1, failed: 0 });
    expect(work.send).toHaveBeenCalledWith(expect.objectContaining({ subscription_id: "a" }), { id: note(1), body: "News 1", url: "/i/1" });
    expect(work.drop.mock.calls).toEqual([["b"]]);
    expect(work.finish.mock.calls).toEqual([[1, undefined]]);
  });

  it("puts a job back with a code when a phone could not be reached", async () => {
    const work = parts([job(1)], [phone(1, "a"), phone(1, "b")], (target) => (target.subscription_id === "a" ? "sent" : "push_503"));
    expect(await runWorker(work)).toEqual({ sent: 1, failed: 1 });
    expect(work.drop).not.toHaveBeenCalled();
    expect(work.finish.mock.calls).toEqual([[1, "push_503"]]);
  });

  it("finishes jobs that have no phone or make no sense, without sending", async () => {
    const work = parts([job(1), { id: 2, payload: { title: "x" } }, { id: 3, payload: { ...job(3).payload, url: "https://elsewhere.example" } }], [], () => "sent");
    await runWorker(work);
    expect(work.send).not.toHaveBeenCalled();
    // They run side by side, so the order does not matter.
    expect(work.finish.mock.calls).toHaveLength(3);
    expect(work.finish.mock.calls).toEqual(expect.arrayContaining([[1, undefined], [2, "bad_payload"], [3, "bad_payload"]]));
  });

  it("keeps going until the queue is empty or time is up", async () => {
    const jobs = Array.from({ length: 120 }, (_, n) => job(n + 1));
    const all = parts(jobs, [], () => "sent");
    await runWorker(all);
    expect(all.finish).toHaveBeenCalledTimes(120);
    let rounds = 0;
    const short = { ...parts(jobs, [], () => "sent"), timeLeft: () => rounds++ < 1 };
    await runWorker(short);
    expect(short.finish).toHaveBeenCalledTimes(50);
  });

  it("knows its secret, and nothing else", () => {
    expect(hasSecret("Bearer correct", "correct")).toBe(true);
    for (const wrong of [null, "", "Bearer ", "correct", "Bearer Correct", "Bearer correct "]) expect(hasSecret(wrong, "correct")).toBe(false);
  });
});

describe("one push", () => {
  const make = () => { const pair = createECDH("prime256v1"); pair.generateKeys(); return pair; };
  const server = make();
  const keys = { subject: "https://habitato.example", publicKey: server.getPublicKey("base64url"), privateKey: Buffer.from(server.getPrivateKey("hex").padStart(64, "0"), "hex").toString("base64url") };
  const target = { ...phone(1, "a"), p256dh: make().getPublicKey("base64url"), auth: randomBytes(16).toString("base64url") };
  const message = { id: note(1), body: "SKY-0041: the deadline is close", url: "/i/1" };
  const answer = (status: number) => vi.fn<typeof fetch>(async () => new Response(null, { status }));

  it("is encrypted, signed, and replaces an earlier copy of itself", async () => {
    const request = answer(201);
    expect(await sendPush(target, message, keys, request)).toBe("sent");
    const [address, options] = request.mock.calls[0];
    expect(address).toBe(target.endpoint);
    const headers = options!.headers as Record<string, string>;
    expect(headers).toMatchObject({ "Content-Encoding": "aes128gcm", Topic: note(1).replaceAll("-", ""), Urgency: "high" });
    expect(headers.Authorization).toMatch(/^vapid t=/);
    expect(Buffer.from(options!.body as Uint8Array).toString("latin1")).not.toContain("deadline");
    expect(options!.redirect).toBe("error");
  });

  it.each([[404, "gone"], [410, "gone"], [429, "push_429"], [500, "push_500"], [403, "push_403"]])("reads %d as %s", async (status, expected) => {
    expect(await sendPush(target, message, keys, answer(status))).toBe(expected);
  });

  it("says when the service cannot be reached, and drops a phone with impossible keys", async () => {
    expect(await sendPush(target, message, keys, vi.fn<typeof fetch>(async () => { throw new Error("down"); }))).toBe("push_unreachable");
    const request = answer(201);
    expect(await sendPush({ ...target, p256dh: "nonsense" }, message, keys, request)).toBe("gone");
    expect(request).not.toHaveBeenCalled();
  });

  it("keeps the phone when our own settings are wrong", async () => {
    expect(await sendPush(target, message, { ...keys, privateKey: "nonsense" }, answer(201))).toBe("push_setup");
  });

  it("notices two keys that were not made together", () => {
    expect(keysMatch(keys.publicKey, keys.privateKey)).toBe(true);
    expect(keysMatch(make().getPublicKey("base64url"), keys.privateKey)).toBe(false);
    expect(keysMatch(keys.publicKey, "nonsense")).toBe(false);
  });
});
