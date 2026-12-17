import type { Metadata, Viewport } from "next";
import { Barlow, Barlow_Condensed, JetBrains_Mono } from "next/font/google";
import Link from "next/link";
import { type ReactNode, Suspense } from "react";
import { Avatar } from "@/components/Avatar";
import { Footer } from "@/components/Footer";
import { LeaguesNavLink } from "@/components/LeaguesNavLink";
import { PushKeepAlive } from "@/components/PushKeepAlive";
import { SiteAnalytics } from "@/components/SiteAnalytics";
import { getSessionUser } from "@/lib/auth";
import { formatDay } from "@/lib/day";
import { loadProfile } from "@/lib/profile";
import { loadSetWarning } from "@/lib/sets";
import "./globals.css";

const barlow = Barlow({ subsets: ["latin", "latin-ext"], weight: ["400", "500", "600"], variable: "--font-barlow" });
const barlowCondensed = Barlow_Condensed({
  subsets: ["latin", "latin-ext"],
  weight: ["600", "700", "800"],
  variable: "--font-barlow-condensed",
});
const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "700"],
  variable: "--font-jetbrains",
});

const DESCRIPTION = "Svaki dan 8 nogometnih kategorija. Što rjeđi odgovor, to bliže golu. Igraj sam ili u ligi s ekipom.";

export const metadata: Metadata = {
  // Absolute URLs for the og:image and twitter:image tags.
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  title: "Do gola? – dnevna nogometna kviz igra",
  description: DESCRIPTION,
  applicationName: "Do gola?",
  openGraph: {
    type: "website",
    siteName: "Do gola?",
    locale: "hr_HR",
    title: "Do gola? – dnevna nogometna kviz igra",
    description: DESCRIPTION,
  },
  twitter: {
    card: "summary_large_image",
    title: "Do gola? – dnevna nogometna kviz igra",
    description: DESCRIPTION,
  },
  appleWebApp: {
    capable: true,
    title: "Do gola?",
    statusBarStyle: "black",
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#14191b",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="hr" className={`${barlow.variable} ${barlowCondensed.variable} ${jetbrainsMono.variable}`}>
      <body>
        <div className="shell">
          <header className="topbar">
            <Link href="/" className="brand">
              Do gola?
            </Link>
            {/* Streams in separately: the page must not wait for the profile query. */}
            <Suspense fallback={<nav className="nav" aria-label="Glavna navigacija" />}>
              <Nav />
            </Suspense>
          </header>
          <Suspense fallback={null}>
            <AdminSetBanner />
          </Suspense>
          <main>{children}</main>
          <Footer />
        </div>
        <SiteAnalytics />
      </body>
    </html>
  );
}

async function Nav() {
  const user = await getSessionUser();
  const profile = user ? await loadProfile(user.id) : null;

  return (
    <nav className="nav" aria-label="Glavna navigacija">
      {user ? (
        <>
          <PushKeepAlive />
          {profile?.isAdmin ? <Link href="/admin">Admin</Link> : null}
          <Link href="/arhiva">Arhiva</Link>
          <LeaguesNavLink />
          {profile ? (
            <Link href="/profil" className="profile-chip" aria-label={`Profil: ${profile.name}, niz ${profile.streak} dana`}>
              <Avatar id={profile.id} name={profile.name} src={profile.avatarUrl} size="sm" />
              <span className="profile-chip__name">{profile.name}</span>
              <span className={`profile-chip__streak${profile.playedToday ? "" : " is-pending"}`} aria-hidden="true">
                🔥 {profile.streak}
              </span>
            </Link>
          ) : (
            <Link href="/profil">Profil</Link>
          )}
        </>
      ) : (
        <Link href="/login">Prijava</Link>
      )}
    </nav>
  );
}

/** Admins only: the game goes dark at midnight if tomorrow has no set and no reserve. */
async function AdminSetBanner() {
  const user = await getSessionUser();
  const profile = user ? await loadProfile(user.id) : null;
  if (!profile?.isAdmin) return null;
  const warning = await loadSetWarning();
  if (!warning) return null;

  const covered = warning.reserves > 0;
  return (
    <Link href="/admin" className={`set-banner${covered ? "" : " set-banner--danger"}`} role="alert">
      ⚠ Za sutra ({formatDay(warning.tomorrow)}) nema seta.{" "}
      {covered
        ? `Ako ga ne uvezeš, igra će uzeti rezervni (spremno: ${warning.reserves}).`
        : "Nema ni rezervnog: sutra neće biti utakmice."}
    </Link>
  );
}
