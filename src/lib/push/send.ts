import { createECDH } from "node:crypto";
import { generateRequestDetails } from "web-push";
import type { Message, Outcome, Target } from "./worker";

type Keys = { subject: string; publicKey: string; privateKey: string };

const DAY_SECONDS = 86_400;

/** Whether anything can be encrypted for these keys at all. They come from the phone, so they may be nonsense. */
function usable({ p256dh, auth }: Target): boolean {
  try {
    const pair = createECDH("prime256v1");
    pair.generateKeys();
    pair.computeSecret(Buffer.from(p256dh, "base64url"));
    return Buffer.from(auth, "base64url").length >= 16;
  } catch {
    return false;
  }
}

/** Encrypts one message for one phone and hands it to that phone's push service. */
export async function sendPush(target: Target, message: Message, keys: Keys, request: typeof fetch = fetch): Promise<Outcome> {
  if (!usable(target)) return "gone";
  let details: ReturnType<typeof generateRequestDetails>;
  try {
    details = generateRequestDetails(
      { endpoint: target.endpoint, keys: { p256dh: target.p256dh, auth: target.auth } },
      JSON.stringify(message),
      // The topic replaces an earlier copy that was not delivered yet, so a second try never shows twice.
      { vapidDetails: keys, TTL: DAY_SECONDS, urgency: "high", topic: message.id.replaceAll("-", "") },
    );
  } catch {
    // Our own keys or settings are wrong. Never blame the phone for that, or everyone would have to sign up again.
    return "push_setup";
  }
  try {
    const headers = Object.fromEntries(Object.entries(details.headers).filter(([name]) => name !== "Content-Length").map(([name, value]) => [name, String(value)]));
    const response = await request(details.endpoint, {
      method: "POST", headers, body: new Uint8Array(details.body!), redirect: "error", signal: AbortSignal.timeout(8000),
    });
    if (response.ok) return "sent";
    return response.status === 404 || response.status === 410 ? "gone" : `push_${response.status}`;
  } catch {
    return "push_unreachable";
  }
}
