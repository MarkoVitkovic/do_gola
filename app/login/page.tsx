import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { LoginForms } from "./LoginForms";

export const metadata: Metadata = { title: "Prijava – Do gola?" };

const ERRORS: Readonly<Record<string, string>> = {
  google: "Prijava preko Googlea nije uspjela. Pokušaj ponovno.",
  callback: "Link za prijavu je istekao ili je već iskorišten.",
  link: "Link je istekao ili je već iskorišten. Zatraži novi.",
};

interface Props {
  readonly searchParams: Promise<{ next?: string; error?: string; obrisan?: string }>;
}

export default async function LoginPage({ searchParams }: Props) {
  const { next, error, obrisan } = await searchParams;
  const target = next?.startsWith("/") && !next.startsWith("//") ? next : "/";

  if (await getSessionUser()) redirect(target);

  return (
    <div className="stack narrow">
      <h1>Uđi na teren</h1>
      <p className="muted">Za igru, statistiku i lige treba ti račun.</p>
      {error && ERRORS[error] ? <p className="form-error">{ERRORS[error]}</p> : null}
      {obrisan ? (
        <p className="form-note" role="status">
          Račun je obrisan. Hvala što si igrao!
        </p>
      ) : null}
      <LoginForms next={target} />
    </div>
  );
}
