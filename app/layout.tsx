import type { Metadata, Viewport } from "next";
import { Barlow, Barlow_Condensed, JetBrains_Mono } from "next/font/google";
import Link from "next/link";
import { type ReactNode, Suspense } from "react";
import { Avatar } from "@/components/Avatar";
import { Footer } from "@/components/Footer";
import { getSessionUser } from "@/lib/auth";
import { loadProfile } from "@/lib/profile";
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

export const metadata: Metadata = {
  title: "Do gola? – dnevna nogometna kviz igra",
  description: "Svaki dan 8 nogometnih kategorija. Što rjeđi odgovor, to bliže golu. Igraj sam ili u ligi s ekipom.",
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
          <main>{children}</main>
          <Footer />
        </div>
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
          {profile?.isAdmin ? <Link href="/admin/prijave">Admin</Link> : null}
          <Link href="/arhiva">Arhiva</Link>
          <Link href="/lige">Lige</Link>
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
