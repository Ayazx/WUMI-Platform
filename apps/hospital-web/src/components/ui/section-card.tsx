import type { ReactNode } from "react";

type SectionCardProps = {
  title?: string;
  titleId?: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  noPadding?: boolean;
  className?: string;
};

/**
 * Rim-elevated Health OS panel (Lagoon Ink / Clinic Paper).
 * Avoids nested cards; pairs crisp header bar with structured body or table.
 */
export function SectionCard({
  title,
  titleId,
  description,
  action,
  children,
  noPadding = false,
  className = "",
}: SectionCardProps) {
  return (
    <section
      aria-labelledby={titleId}
      className={`overflow-hidden rounded-[var(--radius-md)] border border-line bg-raised shadow-[var(--lift-sm)] ${className}`}
    >
      {(title || description || action) && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-band/50 px-5 py-3.5">
          <div className="min-w-0">
            {title && (
              <h2 id={titleId} className="text-sm font-semibold text-ink">
                {title}
              </h2>
            )}
            {description && (
              <p className="mt-0.5 text-xs text-ink-3">{description}</p>
            )}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </div>
      )}
      <div className={noPadding ? "" : "p-5"}>{children}</div>
    </section>
  );
}
