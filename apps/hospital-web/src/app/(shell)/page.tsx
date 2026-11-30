import Link from "next/link";
import { Banner } from "@/components/ui/banner";
import { selectedFacilityDetail } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";
import { serverClaims } from "@/lib/auth/claims";

export const instant = false;

type Appointment = { id: string; status: string; start_time: string | null };

/**
 * The workstation's front door: what needs doing now, across the whole facility.
 *
 * Every tile is a count the caller is actually allowed to read — each source is the same RPC its own
 * workspace uses, so RLS decides what appears. A role that cannot read a desk sees "—" and the
 * reason, never a zero: a false zero is a lie about the facility's day.
 */
export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ err?: string }>;
}) {
  const sp = await searchParams;
  const supabase = await createServerSupabase();
  const claims = await serverClaims(supabase);
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const facility = await selectedFacilityDetail(supabase);

  const { data: practitioners } = await supabase
    .from("practitioners")
    .select("id")
    .eq("active", true);
  const people = (practitioners ?? []) as { id: string }[];

  const [schedules, lab, pharmacy, invoices] = await Promise.all([
    Promise.all(
      people.map((p) =>
        supabase
          .rpc("api_get_provider_schedule", {
            p_practitioner_id: p.id,
            p_organization_id: facility?.id ?? "",
          })
          .then(({ data, error }) => ({ data, error })),
      ),
    ),
    supabase.rpc("api_get_lab_inbox", {}),
    supabase.rpc("api_get_pharmacy_inbox", {}),
    facility
      ? supabase.rpc("api_list_invoices", {
          p_organization_id: facility.id,
          p_status: null,
        })
      : Promise.resolve({ data: [] as unknown[], error: null }),
  ]);

  const appointments: Appointment[] = schedules.flatMap(
    (s) =>
      ((s.data as { appointments?: Appointment[] } | null)?.appointments ??
        []) as Appointment[],
  );
  const waitingRoom = appointments.filter((a) => a.status === "arrived").length;

  const labOrders = (lab.data ?? []) as { accepted: boolean; status: string }[];
  const toRelease = labOrders.filter((o) => o.accepted && o.status === "active").length;

  const scripts = (pharmacy.data ?? []) as { accepted: boolean; status: string }[];
  const toDispense = scripts.filter((s) => s.accepted && s.status === "active").length;

  const bills = (invoices.data ?? []) as { status: string; total: number; amount_paid: number }[];
  const outstanding = bills
    .filter((b) => b.status !== "void")
    .reduce((sum, b) => sum + Number(b.total) - Number(b.amount_paid), 0);
  const unpaid = bills.filter(
    (b) => b.status !== "void" && Number(b.total) > Number(b.amount_paid),
  ).length;

  const tiles: Tile[] = [
    {
      label: "In the waiting room",
      value: waitingRoom,
      href: "/queue",
      cta: "Front desk queue",
      refused: schedules.some((s) => s.error),
    },
    {
      label: "Results to release",
      value: toRelease,
      href: "/lab",
      cta: "Lab inbox",
      refused: Boolean(lab.error),
    },
    {
      label: "Scripts to dispense",
      value: toDispense,
      href: "/pharmacy",
      cta: "Pharmacy inbox",
      refused: Boolean(pharmacy.error),
    },
    {
      label: "Unpaid invoices",
      value: unpaid,
      href: "/billing",
      cta: `Billing · ${money(outstanding)} outstanding`,
      refused: Boolean(invoices.error),
    },
  ];

  return (
    <div>
      {sp.err === "facility_not_available" && (
        <Banner tone="warn">
          That facility is no longer available to your account. Pick a current facility below.
        </Banner>
      )}

      <header className="mb-8">
        <p className="text-xs font-medium uppercase tracking-[0.2em] text-accent-ink">
          Wumi workstation
        </p>
        <h1 className="mt-1 text-2xl font-semibold">
          {facility?.name ?? "No facility"}
        </h1>
        <p className="mt-1 text-sm text-ink-3">
          {today(facility?.timezone)} · {user?.email} ·{" "}
          <span className="text-ink-2">{claims.role ?? "no role"}</span>
          {claims.aal && <> · session {claims.aal}</>}
          {" · "}
          <Link href="/sessions" className="text-accent-ink underline-offset-2 hover:underline">
            sessions
          </Link>
        </p>
      </header>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {tiles.map((t) => (
          <Tile key={t.label} tile={t} />
        ))}
      </section>

      <section className="mt-10 rounded-[var(--radius-md)] border border-line bg-raised p-5">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-ink-3">
          One patient, one record, six desks
        </h2>
        <p className="mt-2 max-w-prose text-sm text-ink-3">
          The same patient id carries through every step below. Nothing is re-keyed, and no desk
          can see what another desk has not been granted.
        </p>
        <ol className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-2 text-sm">
          {[
            ["/reception", "Register"],
            ["/queue", "Arrive"],
            ["/worklist", "Clinician"],
            ["/lab", "Result"],
            ["/pharmacy", "Dispense"],
            ["/billing", "Bill & receipt"],
          ].map(([href, label], i, all) => (
            <li key={href} className="flex items-center gap-2">
              <Link
                href={href}
                className="rounded-[var(--radius-sm)] border border-line-strong px-3 py-1.5 text-ink-2 hover:bg-surface hover:text-ink"
              >
                {label}
              </Link>
              {i < all.length - 1 && (
                <span aria-hidden="true" className="text-ink-4">
                  →
                </span>
              )}
            </li>
          ))}
        </ol>
        <p className="mt-3 text-xs text-ink-3">
          Walk-in desk:{" "}
          <Link href="/reception/register" className="text-accent-ink underline underline-offset-2">
            Register a new patient
          </Link>
        </p>
      </section>

      <p className="mt-8 max-w-prose text-xs text-ink-4">
        Counts come from the same server calls each workspace uses, so a desk you have not been
        granted shows “—” rather than a zero. Patients are never readable as a table: the cork
        board, lookup and encounter screens all go through the same RPCs the mobile app uses.
      </p>
    </div>
  );
}

type Tile = {
  label: string;
  value: number;
  href: string;
  cta: string;
  refused: boolean;
};

function Tile({ tile }: { tile: Tile }) {
  return (
    <Link
      href={tile.href}
      className="group rounded-[var(--radius-md)] border border-line bg-raised p-5 transition hover:border-accent/40 hover:bg-accent-surface/20"
    >
      <p className="text-3xl font-semibold tabular-nums">
        {tile.refused ? "—" : tile.value}
      </p>
      <p className="mt-1 text-xs uppercase tracking-wide text-ink-4">{tile.label}</p>
      <p className="mt-3 text-sm text-accent-ink group-hover:underline">
        {tile.refused ? "not visible to your role" : tile.cta} →
      </p>
    </Link>
  );
}

const money = (amount: number) =>
  `PKR ${amount.toLocaleString("en-PK", { maximumFractionDigits: 0 })}`;

const today = (timezone: string | undefined) =>
  new Date().toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: timezone || undefined,
  });
