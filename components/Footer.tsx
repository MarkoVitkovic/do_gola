import Image from "next/image";
import Link from "next/link";
import { LEGAL } from "@/lib/legal";

export function Footer() {
  const year = new Date().getFullYear();
  return (
    <footer className="footer">
      <nav className="footer__links" aria-label="Pravne informacije">
        <Link href="/privatnost">Privatnost</Link>
        <Link href="/uvjeti">Uvjeti korištenja</Link>
        <a href={`mailto:${LEGAL.email}`}>Kontakt</a>
      </nav>
      <div className="footer__brand">
        <Image src="/brand/studio-logo-white.png" alt={LEGAL.company} width={92} height={24} className="footer__logo" />
        <span>
          © {year} {LEGAL.company} Sva prava pridržana.
        </span>
      </div>
    </footer>
  );
}
