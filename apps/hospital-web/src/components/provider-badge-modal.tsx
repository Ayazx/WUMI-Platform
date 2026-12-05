"use client";

import { useMemo, useRef, useState } from "react";
import { ModalSurface } from "./ui/modal-surface";
import { encodeQrMatrix, qrMatrixToSvgPath } from "@/lib/qr-svg";
import { QrCode, ShieldCheck, X } from "lucide-react";
import { WumiLogo } from "@/components/brand/wumi-logo";
import { CopyButton } from "@/components/ui/copy-button";

export type ProviderBadgeInfo = {
  badge_token: string;
  label: string | null;
  role: string | null;
  facility_name: string | null;
};

function formatRole(role: string | null | undefined): string {
  if (!role) return "Clinical Provider";
  return role
    .split("_")
    .map((part) => (part ? part[0].toUpperCase() + part.slice(1) : ""))
    .join(" ");
}

export function ProviderBadgeModal({ badge }: { badge: ProviderBadgeInfo }) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  const qr = useMemo(
    () => badge.badge_token && new TextEncoder().encode(badge.badge_token).length <= 106 ? qrMatrixToSvgPath(encodeQrMatrix(badge.badge_token), 4) : null,
    [badge.badge_token],
  );
  if (!badge.badge_token) return null;

  const roleLine = [formatRole(badge.role), badge.facility_name]
    .filter(Boolean)
    .join(" · ");

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3.5 py-2 text-xs font-semibold text-ink transition-all duration-150 hover:bg-hover active:scale-[0.98]"
      >
        <QrCode className="h-3.5 w-3.5 text-accent-ink" aria-hidden="true" />
        <span>Show my provider badge</span>
      </button>

      {open && (
        <ModalSurface label="Provider consent badge" triggerRef={triggerRef} initialFocusRef={closeBtnRef} onClose={() => setOpen(false)} className="max-w-md">
          <div className="flex items-center justify-between gap-3 border-b border-line bg-band/70 px-5 py-4">
            <div className="flex items-center gap-2.5">
              <WumiLogo variant="mark" size="sm" decorative />
              <div>
                <h2
                  id="provider-badge-title"
                  className="text-sm font-semibold text-ink"
                >
                  Provider Consent Badge
                </h2>
                <p className="font-mono text-[11px] text-ink-3">
                  Show this code to a patient requesting your provider details.
                </p>
              </div>
            </div>
            <button
              ref={closeBtnRef}
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close provider badge modal"
              className="rounded-[var(--radius-sm)] border border-line bg-surface p-1.5 text-ink-2 transition-colors hover:bg-hover hover:text-ink"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="space-y-4 p-5">
            <div className="text-center">
              <p className="text-base font-semibold text-ink">
                {badge.label ?? "Wumi Clinician"}
              </p>
              {roleLine && (
                <p className="mt-0.5 text-xs text-ink-3">{roleLine}</p>
              )}
            </div>

            {qr ? <div className="flex justify-center">
              <div
                data-theme="light"
                className="inline-block rounded-[var(--radius-md)] border border-line-strong bg-[var(--qr-paper)] p-4 text-ink shadow-[var(--lift-sm)]"
              >
                <svg
                  viewBox={`0 0 ${qr.viewBoxSize} ${qr.viewBoxSize}`}
                  width={196}
                  height={196}
                  className="block h-[196px] w-[196px]"
                  shapeRendering="crispEdges"
                  role="img"
                  aria-label="Scannable provider consent badge QR code"
                >
                  <desc>
                    QR code encoding the clinician&apos;s opaque provider badge
                    token for patient-initiated consent sharing.
                  </desc>
                  <rect
                    x="0"
                    y="0"
                    width={qr.viewBoxSize}
                    height={qr.viewBoxSize}
                    fill="var(--qr-paper)"
                  />
                  <path d={qr.path} fill="var(--qr-ink)" />
                </svg>
              </div>
            </div> : <p className="text-sm text-ink-2">This badge is available as a token below.</p>}

            {qr && <p className="text-center text-xs leading-relaxed text-ink-2">
              Ask the patient to scan this QR code from their Wumi Health app
              to grant you record access through standard consent.
            </p>}

            <div className="rounded-[var(--radius-sm)] border border-line bg-sunken/70 p-3">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-3">
                  <ShieldCheck className="h-3 w-3 text-tide" aria-hidden="true" />
                  <span>Badge token</span>
                </span>
                <CopyButton
                  value={badge.badge_token}
                  label="Copy provider badge token"
                />
              </div>
              <p className="break-all font-mono text-xs text-ink">
                {badge.badge_token}
              </p>
            </div>
          </div>
        </ModalSurface>
      )}
    </>
  );
}
