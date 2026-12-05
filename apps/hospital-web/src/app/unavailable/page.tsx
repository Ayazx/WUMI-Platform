import Link from "next/link";
import { cookies } from "next/headers";
import { RETURN_COOKIE } from "@/lib/auth/session";
import { WifiOff } from "lucide-react";
import { workstationRetryPath } from "@/lib/workstation-retry";

export const instant = false;

export default async function Unavailable({
  searchParams,
}: {
  searchParams: Promise<{ returnTo?: string | string[] }>;
}) {
  const href = workstationRetryPath((await searchParams).returnTo ?? (await cookies()).get(RETURN_COOKIE)?.value);
  return (
    <main className="wumi-auth grid min-h-screen place-items-center bg-surface p-5">
      <section className="w-full max-w-md rounded-[var(--radius-lg)] border border-line bg-raised p-6 sm:p-8">
        <WifiOff aria-hidden="true" className="mb-5 size-7 text-warn" />
        <h1 className="text-2xl font-semibold tracking-tight text-ink">Connection unavailable</h1>
        <p className="mt-3 text-sm leading-relaxed text-ink-2">
          Wumi Health could not reach the server. Check your connection, then try opening your page again.
        </p>
        <p className="mt-2 text-sm text-ink-3">If the problem continues, contact your facility administrator.</p>
        <Link href={href} prefetch={false} className="mt-6 inline-flex min-h-11 items-center rounded-full bg-accent px-4 py-2.5 text-sm font-semibold text-accent-fg">Try again</Link>
      </section>
    </main>
  );
}
