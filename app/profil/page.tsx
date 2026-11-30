import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Avatar } from "@/components/Avatar";
import { LeaguesGlance } from "@/components/LeaguesGlance";
import { MonthSummary } from "@/components/MonthSummary";
import { requireUser } from "@/lib/auth";
import { formatDay, gameDay } from "@/lib/day";
import { loadPlayerGlance } from "@/lib/game/insights-service";
import { plural } from "@/lib/plural";
import { loadProfile } from "@/lib/profile";
import { signOut } from "../auth-actions";

export const metadata: Metadata = { title: "Profil – Do gola?" };

export default async function ProfilePage() {
  const user = await requireUser();
  const [profile, glance] = await Promise.all([loadProfile(user.id), loadPlayerGlance(user.id)]);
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

      {!profile.playedToday && profile.streak > 0 ? (
        <p className="muted small" style={{ margin: "0.5rem 0 0" }}>
          Odigraj današnju utakmicu do ponoći da niz ne pukne.
        </p>
      ) : null}

      <MonthSummary month={glance.month} streak={glance.streak} />
      <LeaguesGlance leagues={glance.leagues} />

      <form action={signOut}>
        <button type="submit" className="button button--quiet">
          Odjava
        </button>
      </form>
    </div>
  );
}
