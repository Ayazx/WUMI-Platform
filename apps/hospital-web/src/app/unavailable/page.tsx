import Link from "next/link";

/**
 * Static on purpose: this page is served while the server behind it cannot be reached,
 * so it must not read anything or it would fail the same way.
 */
export default function Unavailable() {
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center p-8 text-ink">
      <h1 className="text-2xl font-semibold">The workstation cannot reach the server</h1>
      <p className="mt-3 text-sm text-ink-2">
        Nothing was lost, and you are still signed in — the workstation just could not confirm it.
        This is usually the connection between this computer and the hospital server, not your
        password.
      </p>
      <p className="mt-3 text-sm text-ink-3">
        Check the network, then try again. If other desks are down too, tell whoever runs the server;
        do not keep entering your password.
      </p>
      <Link href="/" className="mt-6 w-fit rounded-lg bg-accent px-4 py-2 text-sm font-semibold">
        Try again
      </Link>
    </main>
  );
}
