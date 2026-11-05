import { createServerSupabase } from "@/lib/supabase/server";
import { serverClaims } from "@/lib/auth/claims";

export const instant = false;

/**
 * Workstation home. Server-rendered: role and counts come from the
 * server-verified session and RLS, never from client state.
 */
export default async function Home() {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const claims = await serverClaims(supabase);

  const count = async (table: string) => {
    const { count: n } = await supabase
      .from(table)
      .select("*", { count: "exact", head: true });
    return n ?? 0;
  };

  const [staff, facilities, appointments] = await Promise.all([
    count("profiles"),
    count("facilities"),
    count("appointments"),
  ]);

  return (
    <main className="min-h-screen bg-slate-950 p-8 text-slate-100">
      <header className="mb-8 flex items-start justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-teal-400">
            Wumi workstation
          </p>
          <h1 className="mt-1 text-2xl font-semibold">{user?.email}</h1>
          <p className="mt-1 text-sm text-slate-400">
            role: <span className="text-slate-200">{claims.role ?? "—"}</span>
            {claims.aal && <> · session: {claims.aal}</>}
            {claims.permVersion !== undefined && <> · perms v{claims.permVersion}</>}
          </p>
        </div>
        <form action="/auth/signout" method="post">
          <button className="rounded-lg border border-slate-700 px-3 py-1.5 text-sm text-slate-300 hover:bg-slate-800">
            Sign out
          </button>
        </form>
      </header>

      <section className="grid gap-4 sm:grid-cols-3">
        <Card label="Staff in scope" value={staff} />
        <Card label="Facilities" value={facilities} />
        <Card label="Appointments" value={appointments} />
      </section>

      <p className="mt-8 max-w-prose text-sm text-slate-400">
        Patients are intentionally not readable as a table for staff roles — the
        cork board, lookup and encounter screens go through the same RPCs the
        mobile app uses. Those workspaces come next.
      </p>
    </main>
  );
}

function Card({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
      <p className="text-3xl font-semibold tabular-nums">{value}</p>
      <p className="mt-1 text-xs uppercase tracking-wide text-slate-500">
        {label}
      </p>
    </div>
  );
}
