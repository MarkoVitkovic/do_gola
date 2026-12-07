"use client";

import { useEffect } from "react";
import { keepAlive } from "@/lib/push/client";

/** Keeps the evening reminder subscribed on every visit; silent, asks nothing. */
export function PushKeepAlive() {
  useEffect(() => {
    keepAlive().catch(() => {
      // Best effort: the profile panel shows the real state and errors.
    });
  }, []);
  return null;
}
