import Link from "next/link";

export default function ShellNotFound() {
  return (
    <div className="max-w-lg space-y-4 py-8">
      <h1 className="text-xl font-medium">Record not found</h1>
      <p className="text-sm text-ink-3">
        The requested record does not exist or is not visible at the active facility.
      </p>
      <Link
        href="/"
        className="inline-block rounded-[var(--radius-sm)] border border-line-strong px-4 py-2 text-sm text-ink-2 hover:bg-raised"
      >
        Return to overview
      </Link>
    </div>
  );
}
