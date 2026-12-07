import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { Rules } from "@/components/Rules";
import { DEMO_COOKIE, decodeDemo, resolveDemoDay } from "@/lib/game/demo";
import { DemoClient } from "./DemoClient";

export const metadata: Metadata = { title: "Demo utakmica – Do gola?" };

export default async function DemoPage() {
  const [day, jar] = await Promise.all([resolveDemoDay(), cookies()]);
  const saved = decodeDemo(jar.get(DEMO_COOKIE)?.value);
  const inProgress = saved !== null && saved.day === day && !saved.s.finished && saved.h.length > 0;

  return (
    <div className="stack">
      <div>
        <p className="section-title">Demo</p>
        <h1 style={{ marginTop: "0.25rem" }}>Isprobaj utakmicu</h1>
        <p className="muted">
          Prava utakmica na pitanjima jednog prošlog dana: 25 sekundi po kategoriji, rijetki odgovori nose dalje,
          promašaj otvara kontru. Igraj koliko god puta želiš. Demo ne ulazi u bodove, niz, lige ni statistiku, a
          uvijek su ista pitanja.
        </p>
      </div>

      {day ? (
        <DemoClient inProgress={inProgress} />
      ) : (
        <p className="panel muted">Demo trenutno nije dostupan. Pokušaj kasnije.</p>
      )}

      <p className="small muted" style={{ margin: 0 }}>
        Dnevna utakmica je nešto drugo: svaki dan nova pitanja, jedan pokušaj, rezultat ulazi u lige.{" "}
        <Link href="/">Igraj današnju →</Link>
      </p>
      <Rules />
    </div>
  );
}
