import type { Metadata, Viewport } from "next";
import { Barlow, Barlow_Condensed } from "next/font/google";
import Link from "next/link";
import type { ReactNode } from "react";
import { getSessionUser } from "@/lib/auth";
import { signOut } from "./auth-actions";
import "./globals.css";

const barlow = Barlow({ subsets: ["latin", "latin-ext"], weight: ["400", "500", "600"], variable: "--font-barlow" });
const barlowCondensed = Barlow_Condensed({
  subsets: ["latin", "latin-ext"],
  weight: ["600", "700", "800"],
  variable: "--font-barlow-condensed",
});

export const metadata: Metadata = {
  title: "Do gola? – dnevna nogometna kviz igra",
  description: "Svaki dan 8 nogometnih kategorija. Što rjeđi odgovor, to bliže golu. Igraj sam ili u ligi s ekipom.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#eef2ea" },
    { media: "(prefers-color-scheme: dark)", color: "#0e1712" },
  ],
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const user = await getSessionUser();

  return (
    <html lang="hr" className={`${barlow.variable} ${barlowCondensed.variable}`}>
      <body>
        <div className="shell">
          <header className="topbar">
            <Link href="/" className="brand">
              Do gola?
            </Link>
            <nav className="nav" aria-label="Glavna navigacija">
              {user ? (
                <>
                  <Link href="/igra">Igraj</Link>
                  <Link href="/lige">Lige</Link>
                  <form action={signOut}>
                    <button type="submit" className="link-button">
                      Odjava
                    </button>
                  </form>
                </>
              ) : (
                <Link href="/login">Prijava</Link>
              )}
            </nav>
          </header>
          <main>{children}</main>
        </div>
      </body>
    </html>
  );
}
