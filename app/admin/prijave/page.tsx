import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { isAdmin, listPendingReports } from "@/lib/reports/service";
import { ReviewCard } from "./ReviewCard";

export const metadata: Metadata = { title: "Prijave odgovora – Do gola?" };

export default async function ReportsAdminPage() {
  const user = await requireUser();
  // 404 rather than 403: don't advertise that an admin area exists.
  if (!(await isAdmin(user.id))) notFound();

  const { groups, hidden } = await listPendingReports(user.id);

  return (
    <div className="stack">
      <div>
        <p className="section-title">Admin</p>
        <h1 style={{ margin: "0.2rem 0 0" }}>Prijave odgovora</h1>
        <p className="muted small">
          Iste prijave od više igrača su grupirane. Prihvaćanje preračunava sve završene utakmice tog dana koje su
          dale taj odgovor.
        </p>
      </div>

      {hidden > 0 ? (
        <p className="panel small" style={{ margin: 0 }}>
          🔒 Prijave za današnji set ({hidden}) vidjet ćeš kad odigraš današnju utakmicu.
        </p>
      ) : null}

      {groups.length === 0 ? (
        <p className="muted">Nema prijava na čekanju.</p>
      ) : (
        <ul className="review-list">
          {groups.map((g) => (
            <ReviewCard key={`${g.categoryId}|${g.normalized}`} group={g} />
          ))}
        </ul>
      )}
    </div>
  );
}
