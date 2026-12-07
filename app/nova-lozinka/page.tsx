import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { NewPasswordForm } from "./NewPasswordForm";

export const metadata: Metadata = { title: "Nova lozinka – Do gola?" };

export default async function NewPasswordPage() {
  const user = await requireUser();
  return (
    <div className="stack narrow">
      <div>
        <h1>Nova lozinka</h1>
        {user.email ? <p className="muted small">Za račun {user.email}</p> : null}
      </div>
      <NewPasswordForm />
    </div>
  );
}
