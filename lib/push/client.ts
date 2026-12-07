"use client";

import { subscribePushAction, unsubscribePushAction } from "@/app/profil/push-actions";

/**
 * Browser side of the reminder. It behaves as "on by default": once the player has granted
 * notifications, the subscription is kept alive on every visit unless they switched it off
 * on their profile (remembered per device in localStorage).
 */

const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";
const OFF_KEY = "dg-push-off";
const PROMPT_DISMISSED_KEY = "dg-push-prompt-dismissed";

export type PushSupport = "supported" | "ios-install" | "unsupported";

function isIos(): boolean {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

function isStandalone(): boolean {
  return window.matchMedia("(display-mode: standalone)").matches || ("standalone" in navigator && navigator.standalone === true);
}

export function pushSupport(): PushSupport {
  const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  if (supported && VAPID_PUBLIC_KEY) return "supported";
  // iPhones only get web push from the home-screen app.
  return isIos() && !isStandalone() ? "ios-install" : "unsupported";
}

export const isSwitchedOff = (): boolean => localStorage.getItem(OFF_KEY) === "1";
export const promptDismissed = (): boolean => localStorage.getItem(PROMPT_DISMISSED_KEY) === "1";
export const dismissPrompt = (): void => localStorage.setItem(PROMPT_DISMISSED_KEY, "1");

function base64UrlToBytes(value: string): Uint8Array<ArrayBuffer> {
  const padded = (value + "=".repeat((4 - (value.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

async function registration(): Promise<ServiceWorkerRegistration> {
  await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
  return navigator.serviceWorker.ready;
}

export async function currentSubscription(): Promise<PushSubscription | null> {
  return (await registration()).pushManager.getSubscription();
}

/** Subscribes this device (permission must already be granted) and stores it on the server. */
async function subscribe(): Promise<void> {
  const reg = await registration();
  const options = { userVisibleOnly: true, applicationServerKey: base64UrlToBytes(VAPID_PUBLIC_KEY) };
  let sub: PushSubscription;
  try {
    sub = await reg.pushManager.subscribe(options);
  } catch {
    // An old subscription made with a different key blocks a new one.
    await (await reg.pushManager.getSubscription())?.unsubscribe();
    sub = await reg.pushManager.subscribe(options);
  }
  const result = await subscribePushAction(sub.toJSON());
  if (!result.ok) {
    await sub.unsubscribe();
    throw new Error(result.error);
  }
}

/** Must run from a click: asks for permission if needed, then subscribes. */
export async function turnOn(): Promise<NotificationPermission> {
  const permission = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
  if (permission !== "granted") return permission;
  localStorage.removeItem(OFF_KEY);
  await subscribe();
  return permission;
}

export async function turnOff(): Promise<void> {
  localStorage.setItem(OFF_KEY, "1");
  const sub = await currentSubscription();
  if (sub) {
    await unsubscribePushAction(sub.endpoint);
    await sub.unsubscribe();
  }
}

/**
 * Runs on every visit: keeps the reminder on without asking anything. Does nothing until
 * the player has granted permission once, or after they switched it off on their profile.
 */
export async function keepAlive(): Promise<void> {
  if (pushSupport() !== "supported" || Notification.permission !== "granted" || isSwitchedOff()) return;
  const sub = await currentSubscription();
  if (sub) {
    // Re-sync: the server may have dropped it (expired endpoint, account switch on this device).
    await subscribePushAction(sub.toJSON());
  } else {
    await subscribe();
  }
}
