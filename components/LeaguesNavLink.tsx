"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { unreadCountAction } from "@/app/unread-actions";

const REFRESH_MS = 60_000;

type BadgeNavigator = Navigator & {
  setAppBadge?: (count?: number) => Promise<void>;
  clearAppBadge?: () => Promise<void>;
};

/**
 * "Lige" in the nav with a red dot for unread chat messages and reactions. The root layout is not
 * re-rendered on client navigation, so the count is refreshed here: on every route change, when the
 * tab becomes visible again, and once a minute. Also keeps the installed app's icon badge in sync.
 */
export function LeaguesNavLink() {
  const pathname = usePathname();
  const [count, setCount] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const refresh = () => {
      if (document.visibilityState !== "visible") return;
      unreadCountAction()
        .then((n) => {
          if (cancelled) return;
          setCount(n);
          const nav = navigator as BadgeNavigator;
          if (n > 0) nav.setAppBadge?.(n).catch(() => {});
          else nav.clearAppBadge?.().catch(() => {});
        })
        .catch(() => {});
    };
    refresh();
    const timer = window.setInterval(refresh, REFRESH_MS);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [pathname]);

  return (
    <Link href="/lige" className="nav-link-dot" aria-label={count > 0 ? `Lige, ${count} novo` : undefined}>
      Lige
      {count > 0 ? <span className="nav-dot" aria-hidden="true" /> : null}
    </Link>
  );
}
