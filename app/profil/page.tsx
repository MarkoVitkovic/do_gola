import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Avatar } from "@/components/Avatar";
import { LeaguesGlance } from "@/components/LeaguesGlance";
import { MonthSummary } from "@/components/MonthSummary";
import { Rules } from "@/components/Rules";
import { requireUser } from "@/lib/auth";
import { formatDay, gameDay } from "@/lib/day";
import { loadPlayerGlance } from "@/lib/game/insights-service";
import { plural } from "@/lib/plural";
import { loadProfile } from "@/lib/profile";
import { listMyReports, type MyReport } from "@/lib/reports/service";
import { signOut } from "../auth-actions";
import { AvatarForm } from "./AvatarForm";
import { DeleteAccountForm } from "./DeleteAccountForm";
import { NameForm } from "./NameForm";
import { PasswordForm } from "./PasswordForm";
import { PushReminder } from "./PushReminder";

export const metadata: Metadata = { title: "Profil – Do gola?" };

export default async function ProfilePage() {
  const user = await requireUser();
  const [profile, glance, reports] = await Promise.all([
    loadProfile(user.id),
    loadPlayerGlance(user.id),
    listMyReports(user.id),
  ]);
  if (!profile) notFound();

  return (
    <div className="stack">
      <section className="panel profile-hero" aria-labelledby="profile-name">
        <Avatar id={profile.id} name={profile.name} src={profile.avatarUrl} size="lg" />
        <div className="profile-hero__body">
          <p className="section-title">Profil</p>
          <h1 id="profile-name" className="profile-hero__name">
            {profile.name}
          </h1>
          <p className="muted small" style={{ margin: 0 }}>
            Igra od {formatDay(gameDay(new Date(profile.createdAt)))}
            {user.email ? ` · ${user.email}` : ""}
          </p>
        </div>
        <div className="profile-hero__streak" aria-label={`Niz: ${plural(profile.streak, "dan", "dana", "dana")} zaredom`}>
          <span className="profile-hero__fire" aria-hidden="true">
            🔥
          </span>
          <span className="profile-hero__count">{profile.streak}</span>
          <span className="muted small">{profile.streak === 1 ? "dan" : "dana"} zaredom</span>
        </div>
      </section>

      {profile.streak > 0 ? (
        <p className="muted small" style={{ margin: "0.5rem 0 0" }}>
          {profile.shieldReadyOn
            ? `🛡️ Zaštita niza je iskorištena, opet je spremna ${formatDay(profile.shieldReadyOn)}${
                profile.playedToday ? "" : " Odigraj danas do ponoći da niz ne pukne."
              }`
            : profile.playedToday
              ? "🛡️ Zaštita niza je spremna: jedan propušten dan neće prekinuti niz."
              : "🛡️ Zaštita niza je spremna: ako danas ne stigneš, niz ostaje. Dva propuštena dana zaredom ga prekidaju."}
        </p>
      ) : null}

      <MonthSummary month={glance.month} streak={glance.streak} />
      <LeaguesGlance leagues={glance.leagues} />
      {reports.length > 0 ? <MyReports reports={reports} /> : null}
      <Link href="/statistika" className="panel archive-link">
        <span>
          <span aria-hidden="true">📊</span> Statistika
        </span>
        <span className="muted small">povijest, metri, najrjeđi pogoci →</span>
      </Link>
      <Link href="/demo" className="panel archive-link">
        <span>
          <span aria-hidden="true">🎮</span> Demo utakmica
        </span>
        <span className="muted small">vježbaj bez utjecaja na bodove →</span>
      </Link>
      <Rules />
      <div className="profile-forms">
        <NameForm current={profile.name} />
        <AvatarForm id={profile.id} name={profile.name} src={profile.avatarUrl} />
        <PasswordForm hasPassword={user.hasPassword} email={user.email} />
        <PushReminder />
      </div>

      <form action={signOut}>
        <button type="submit" className="button button--quiet">
          Odjava
        </button>
      </form>

      <DeleteAccountForm hasPassword={user.hasPassword} />
    </div>
  );
}

const REPORT_STATUS: Record<MyReport["status"], { readonly text: string; readonly tone: string }> = {
  pending: { text: "Čeka pregled", tone: "pending" },
  approved: { text: "Prihvaćeno, utakmica preračunata", tone: "approved" },
  rejected: { text: "Odbijeno", tone: "rejected" },
};

function MyReports({ reports }: { readonly reports: readonly MyReport[] }) {
  return (
    <section className="panel" id="prijave" aria-labelledby="reports-title">
      <h2 id="reports-title" className="section-title">
        Tvoje prijave
      </h2>
      <ul className="my-reports">
        {reports.map((r) => (
          <li key={r.id}>
            <span className="muted small">
              {formatDay(r.day)} · {r.prompt}
            </span>
            <span>
              <strong>{r.rawAnswer}</strong>{" "}
              <span className={`report-status report-status--${REPORT_STATUS[r.status].tone}`}>
                {REPORT_STATUS[r.status].text}
              </span>
            </span>
            {r.reviewerNote ? <span className="small muted">„{r.reviewerNote}”</span> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
