import { publicEnv } from "@/lib/env/public";
import type { Result } from "@/lib/result";
import { forgetPhone, savePhone } from "./actions";

/**
 * on, off: this phone does or does not get pushes. blocked: the person said no to the browser.
 * install: an iPhone where Habitato is not on the Home Screen yet. none: this browser has no pushes.
 */
export type PushState = "on" | "off" | "blocked" | "install" | "none";

const WAIT_MS = 15_000;
const within = <T,>(work: Promise<T>, ms = WAIT_MS) => Promise.race([work, new Promise<never>((_, stop) => setTimeout(() => stop(new Error("too slow")), ms))]);

const isApplePhone = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isInstalled = () => window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;

const current = async () => (await navigator.serviceWorker.getRegistration("/"))?.pushManager.getSubscription() ?? null;

export async function readPush(): Promise<PushState> {
  if (!("serviceWorker" in navigator && "PushManager" in window && "Notification" in window)) return isApplePhone() && !isInstalled() ? "install" : "none";
  if (Notification.permission === "denied") return "blocked";
  return Notification.permission === "granted" && (await current()) ? "on" : "off";
}

const sameKey = (subscription: PushSubscription) => {
  const key = subscription.options.applicationServerKey;
  return !key || btoa(String.fromCharCode(...new Uint8Array(key))).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "") === publicEnv.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
};

async function send(subscription: PushSubscription): Promise<Result> {
  const { endpoint, keys } = subscription.toJSON();
  return savePhone({ endpoint: endpoint ?? "", p256dh: keys?.p256dh ?? "", auth: keys?.auth ?? "" });
}

async function subscribe(): Promise<Result> {
  await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
  const registration = await within(navigator.serviceWorker.ready);
  let subscription = await registration.pushManager.getSubscription();
  if (subscription && !sameKey(subscription)) {
    await subscription.unsubscribe();
    subscription = null;
  }
  subscription ??= await within(registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: publicEnv.NEXT_PUBLIC_VAPID_PUBLIC_KEY }));
  const saved = await send(subscription);
  // Without our copy of the address it would look on, and stay silent.
  if (!saved.ok) await subscription.unsubscribe();
  return saved;
}

/** Call this straight from a tap, or the browser will not ask. */
export async function turnOnPush(): Promise<{ state: PushState; result: Result }> {
  try {
    const answer = await Notification.requestPermission();
    if (answer !== "granted") return { state: answer === "denied" ? "blocked" : "off", result: { ok: true, data: null } };
    const result = await subscribe();
    return { state: result.ok ? "on" : "off", result };
  } catch {
    return { state: "off", result: { ok: false, code: "FAILED" } };
  }
}

/** Ours first: if the browser's part fails, nothing is sent here anyway. */
export async function turnOffPush(): Promise<Result> {
  try {
    if (!("serviceWorker" in navigator)) return { ok: true, data: null };
    const subscription = await current();
    if (!subscription) return { ok: true, data: null };
    const result = await within(forgetPhone({ endpoint: subscription.endpoint }), 5000).catch((): Result => ({ ok: false, code: "FAILED" }));
    const stopped = await subscription.unsubscribe();
    // Either one is enough to silence this phone.
    return result.ok || stopped ? { ok: true, data: null } : result;
  } catch {
    return { ok: false, code: "FAILED" };
  }
}

const SEEN = "habitato:push:";

/** Browsers replace these addresses now and then, and phones change hands. Checked once each time the app is opened. */
export async function keepPush(userId: string) {
  try {
    if ((await readPush()) !== "on" || sessionStorage.getItem(SEEN + userId)) return;
    if ((await subscribe()).ok) sessionStorage.setItem(SEEN + userId, "yes");
  } catch {
    // The inbox still has everything.
  }
}

const ASKED = "habitato:push-asked";
/** After one "Not now", only the Me page offers it again. */
export const wasAsked = () => { try { return localStorage.getItem(ASKED) !== null; } catch { return true; } };
export const rememberAsked = () => { try { localStorage.setItem(ASKED, "yes"); } catch { /* Storage is off. */ } };
