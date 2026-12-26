import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";

export type Target = { notification_id: string; subscription_id: string; endpoint: string; p256dh: string; auth: string };
export type Message = { id: string; body: string; url: string };
/** "gone" means the phone has unsubscribed and must be forgotten. Anything else is a short code, never text. */
export type Outcome = "sent" | "gone" | `push_${string}`;
export type Job = { id: number; payload: unknown };

export type WorkerParts = {
  claim: (limit: number) => Promise<Job[]>;
  targets: (notifications: string[]) => Promise<Target[]>;
  send: (target: Target, message: Message) => Promise<Outcome>;
  drop: (subscription: string) => Promise<void>;
  finish: (job: number, error?: string) => Promise<void>;
  /** False once there is no time for another round. */
  timeLeft: () => boolean;
};

const BATCH = 50;
const payloadSchema = z.object({ notification_id: z.uuid(), title: z.string(), url: z.string().startsWith("/") });

/** Sends what waits. One phone that fails puts its job back in the queue, where each wait is longer. */
export async function runWorker({ claim, targets, send, drop, finish, timeLeft }: WorkerParts) {
  const count = { sent: 0, failed: 0 };
  while (timeLeft()) {
    const jobs = (await claim(BATCH)).map(({ id, payload }) => ({ id, payload: payloadSchema.safeParse(payload).data }));
    const wanted = jobs.flatMap((job) => job.payload?.notification_id ?? []);
    const phones = Map.groupBy(wanted.length ? await targets(wanted) : [], (target) => target.notification_id);
    await Promise.all(jobs.map(async ({ id, payload }) => {
      if (!payload) return finish(id, "bad_payload");
      const message = { id: payload.notification_id, body: payload.title, url: payload.url };
      const outcomes = await Promise.all((phones.get(payload.notification_id) ?? []).map(async (target) => {
        const outcome = await send(target, message);
        if (outcome === "gone") await drop(target.subscription_id);
        return outcome;
      }));
      const problem = outcomes.find((outcome) => outcome !== "sent" && outcome !== "gone");
      count.sent += outcomes.filter((outcome) => outcome === "sent").length;
      if (problem) count.failed += 1;
      await finish(id, problem);
    }));
    if (jobs.length < BATCH) break;
  }
  return count;
}

/** Compares fingerprints of equal length, so the time taken says nothing about the secret. */
export function hasSecret(header: string | null, secret: string): boolean {
  const print = (text: string) => createHash("sha256").update(text).digest();
  return timingSafeEqual(print(header ?? ""), print(`Bearer ${secret}`));
}
