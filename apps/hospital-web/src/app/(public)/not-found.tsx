import Link from "next/link";
import { PublicShell } from "./find-care/_components/public-shell";

export default function DirectoryNotFound() {
  return (
    <PublicShell>
      <div className="mx-auto max-w-xl py-12 text-center sm:py-16">
        <h1>This listing is unavailable</h1>
        <p className="mt-4 text-ink-2">
          The listing may have moved or been removed. Search the directory for currently available care.
        </p>
        <Link
          href="/find-care"
          className="mt-6 inline-flex min-h-12 items-center rounded-full bg-accent px-6 text-sm font-semibold text-accent-fg hover:bg-accent-hover"
        >
          Back to Find care
        </Link>
      </div>
    </PublicShell>
  );
}
