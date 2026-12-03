import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { getInvitePreview } from "@/lib/league/service";
import { InviteJoinForm } from "../../LeagueForms";

export const metadata: Metadata = { title: "Pozivnica u ligu – Do gola?" };

interface Props {
  readonly params: Promise<{ code: string }>;
}

const CODE = /^[A-Z0-9]{6}$/;

export default async function InvitePage({ params }: Props) {
  const { code: rawCode } = await params;
  const code = rawCode.toUpperCase();
  if (!CODE.test(code)) notFound();

  const user = await getSessionUser();
  // Sign in first, then come straight back to this invite.
  if (!user) redirect(`/login?next=${encodeURIComponent(`/lige/pozivnica/${code}`)}`);

  const invite = await getInvitePreview(user.id, code);
  if (!invite) notFound();
  if (invite.isMember) redirect(`/lige/${invite.leagueId}`);

  const running = invite.status !== "forming";

  return (
    <div className="stack">
      <section className="panel" aria-labelledby="invite-title">
        <p className="section-title">Pozivnica u ligu</p>
        <h1 id="invite-title" style={{ marginTop: "0.25rem" }}>
          {invite.name}
        </h1>
        <p className="muted">
          {invite.memberCount} igrača · osnivač {invite.ownerName}
        </p>
        {invite.full ? (
          <p style={{ marginBottom: 0 }}>Liga je popunjena.</p>
        ) : (
          <>
            {running ? (
              <p className="muted small">
                Liga je u tijeku. Ulaziš s 0 bodova, a od sutra se slaže novi raspored sa svima.
              </p>
            ) : null}
            <InviteJoinForm code={code} />
          </>
        )}
      </section>
      <p className="muted small">
        <Link href="/lige">Sve lige</Link>
      </p>
    </div>
  );
}
