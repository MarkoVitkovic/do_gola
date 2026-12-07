"use server";

import { getSessionUser } from "@/lib/auth";
import { removePushSubscription, savePushSubscription, sendTestPush, subscriptionSchema } from "@/lib/push/service";

export type PushActionResult = { readonly ok: true; readonly sent?: number } | { readonly ok: false; readonly error: string };

export async function subscribePushAction(input: unknown): Promise<PushActionResult> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Sesija je istekla. Prijavi se ponovno." };
  const parsed = subscriptionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Preglednik je poslao neispravnu pretplatu." };
  try {
    await savePushSubscription(user.id, parsed.data);
    return { ok: true };
  } catch (error) {
    console.error("save push subscription failed", error);
    return { ok: false, error: "Uključivanje nije uspjelo. Pokušaj ponovno." };
  }
}

export async function unsubscribePushAction(endpoint: unknown): Promise<PushActionResult> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Sesija je istekla. Prijavi se ponovno." };
  if (typeof endpoint !== "string" || endpoint.length > 1024) return { ok: false, error: "Neispravan zahtjev." };
  try {
    await removePushSubscription(user.id, endpoint);
    return { ok: true };
  } catch (error) {
    console.error("remove push subscription failed", error);
    return { ok: false, error: "Isključivanje nije uspjelo. Pokušaj ponovno." };
  }
}

export async function sendTestPushAction(): Promise<PushActionResult> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Sesija je istekla. Prijavi se ponovno." };
  try {
    const sent = await sendTestPush(user.id);
    return sent > 0 ? { ok: true, sent } : { ok: false, error: "Nema uređaja s uključenim obavijestima." };
  } catch (error) {
    console.error("test push failed", error);
    return { ok: false, error: "Slanje nije uspjelo." };
  }
}
