"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { QrCode, ShieldCheck, X } from "lucide-react";
import { WumiLogo } from "@/components/brand/wumi-logo";
import { CopyButton } from "@/components/ui/copy-button";

export type ProviderBadgeInfo = {
  badge_token: string;
  label: string | null;
  role: string | null;
  facility_name: string | null;
};

// ── Minimal ISO/IEC 18004 QR Code (Byte mode, EC Level M, Versions 2–4) ─────
// Handles up to 62 ASCII bytes (24-byte base64 badge_token = 32 bytes fits V3-M cleanly).
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
})();

function gfMul(a: number, b: number): number {
  return a === 0 || b === 0 ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsRemainder(data: Uint8Array, ecCount: number): Uint8Array {
  let gen = new Uint8Array([1]);
  for (let i = 0; i < ecCount; i++) {
    const next = new Uint8Array(gen.length + 1);
    const factor = GF_EXP[i];
    for (let j = 0; j < gen.length; j++) {
      next[j] ^= gen[j];
      next[j + 1] ^= gfMul(gen[j], factor);
    }
    gen = next;
  }
  const rem = new Uint8Array(ecCount);
  for (const byte of data) {
    const coef = byte ^ rem[0];
    rem.copyWithin(0, 1);
    rem[ecCount - 1] = 0;
    if (coef !== 0) {
      for (let j = 0; j < ecCount; j++) {
        rem[j] ^= gfMul(gen[j + 1], coef);
      }
    }
  }
  return rem;
}

type QrSpec = {
  version: number;
  size: number;
  dataCodewords: number;
  ecPerBlock: number;
  blocks: number;
  alignCoord: number;
};

// ISO/IEC 18004 Table 9 for EC Level M (00 -> format bits 00 with mask 0 -> 0x5412 ^ 0x0000 = 0x5412)
const QR_SPECS_M: readonly QrSpec[] = [
  { version: 2, size: 25, dataCodewords: 28, ecPerBlock: 16, blocks: 1, alignCoord: 18 },
  { version: 3, size: 29, dataCodewords: 44, ecPerBlock: 26, blocks: 1, alignCoord: 22 },
  { version: 4, size: 33, dataCodewords: 64, ecPerBlock: 18, blocks: 2, alignCoord: 26 },
];

function encodeQrMatrix(text: string): boolean[][] {
  const bytes = new TextEncoder().encode(text);
  const spec =
    QR_SPECS_M.find((s) => bytes.length <= s.dataCodewords - 2) ??
    QR_SPECS_M[QR_SPECS_M.length - 1];
  const payload = bytes.slice(0, spec.dataCodewords - 2);

  // Build bit buffer: 0100 (byte mode) + 8-bit length + bytes + terminator + pad
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };
  pushBits(0b0100, 4);
  pushBits(payload.length, 8);
  for (const b of payload) pushBits(b, 8);
  const totalDataBits = spec.dataCodewords * 8;
  for (let i = 0; i < 4 && bits.length < totalDataBits; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const dataCw = new Uint8Array(spec.dataCodewords);
  for (let i = 0; i < bits.length / 8; i++) {
    let v = 0;
    for (let j = 0; j < 8; j++) v = (v << 1) | bits[i * 8 + j];
    dataCw[i] = v;
  }
  for (let i = bits.length / 8, toggle = 0; i < spec.dataCodewords; i++, toggle ^= 1) {
    dataCw[i] = toggle === 0 ? 0xec : 0x11;
  }

  // Split into RS blocks & interleave
  const blockDataLen = spec.dataCodewords / spec.blocks;
  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];
  for (let b = 0; b < spec.blocks; b++) {
    const slice = dataCw.slice(b * blockDataLen, (b + 1) * blockDataLen);
    dataBlocks.push(slice);
    ecBlocks.push(rsRemainder(slice, spec.ecPerBlock));
  }
  const codewords: number[] = [];
  for (let i = 0; i < blockDataLen; i++) {
    for (let b = 0; b < spec.blocks; b++) codewords.push(dataBlocks[b][i]);
  }
  for (let i = 0; i < spec.ecPerBlock; i++) {
    for (let b = 0; b < spec.blocks; b++) codewords.push(ecBlocks[b][i]);
  }

  const n = spec.size;
  const grid: boolean[][] = Array.from({ length: n }, () => Array(n).fill(false));
  const reserved: boolean[][] = Array.from({ length: n }, () => Array(n).fill(false));

  const setModule = (r: number, c: number, dark: boolean) => {
    if (r >= 0 && r < n && c >= 0 && c < n) {
      grid[r][c] = dark;
      reserved[r][c] = true;
    }
  };

  // Finder patterns + separators
  const drawFinder = (top: number, left: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = top + dr;
        const c = left + dc;
        if (r < 0 || r >= n || c < 0 || c >= n) continue;
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const isBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const isCore = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        setModule(r, c, inOuter && (isBorder || isCore));
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, n - 7);
  drawFinder(n - 7, 0);

  // Alignment pattern (Versions 2-4 each have 1 alignment center at alignCoord, alignCoord)
  const ac = spec.alignCoord;
  for (let dr = -2; dr <= 2; dr++) {
    for (let dc = -2; dc <= 2; dc++) {
      const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
      setModule(ac + dr, ac + dc, dark);
    }
  }

  // Timing patterns
  for (let i = 8; i < n - 8; i++) {
    if (!reserved[6][i]) setModule(6, i, i % 2 === 0);
    if (!reserved[i][6]) setModule(i, 6, i % 2 === 0);
  }

  // Dark module
  setModule(n - 8, 8, true);

  // Reserve format info areas
  for (let i = 0; i < 9; i++) {
    if (i !== 6) {
      reserved[8][i] = true;
      reserved[i][8] = true;
    }
  }
  for (let i = 0; i < 8; i++) {
    reserved[8][n - 1 - i] = true;
    if (i < 7) reserved[n - 1 - i][8] = true;
  }

  // Place data + EC bits in zigzag order with mask pattern 0 ((r + c) % 2 === 0)
  let bitIdx = 0;
  const totalBits = codewords.length * 8;
  let upward = true;
  for (let col = n - 1; col >= 1; col -= 2) {
    if (col === 6) col--;
    for (let step = 0; step < n; step++) {
      const row = upward ? n - 1 - step : step;
      for (let dc = 0; dc < 2; dc++) {
        const c = col - dc;
        if (reserved[row][c]) continue;
        let bit = false;
        if (bitIdx < totalBits) {
          const cw = codewords[bitIdx >> 3];
          bit = ((cw >> (7 - (bitIdx & 7))) & 1) === 1;
          bitIdx++;
        }
        grid[row][c] = (row + c) % 2 === 0 ? !bit : bit;
      }
    }
    upward = !upward;
  }

  // Format information for EC Level M (00) + Mask 0 (000) -> 15-bit BCH + 0x5412 = 0x5412
  const formatBits = 0x5412;
  const fBit = (i: number) => ((formatBits >> i) & 1) === 1;
  for (let i = 0; i <= 5; i++) grid[8][i] = fBit(14 - i);
  grid[8][7] = fBit(8);
  grid[8][8] = fBit(7);
  grid[7][8] = fBit(6);
  for (let i = 0; i <= 5; i++) grid[5 - i][8] = fBit(5 - i);
  for (let i = 0; i <= 6; i++) grid[n - 1 - i][8] = fBit(14 - i);
  for (let i = 0; i <= 7; i++) grid[8][n - 8 + i] = fBit(7 - i);

  return grid;
}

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

  const matrix = useMemo(
    () => (badge.badge_token ? encodeQrMatrix(badge.badge_token) : []),
    [badge.badge_token],
  );

  useEffect(() => {
    if (!open) return;
    const trigger = triggerRef.current;
    closeBtnRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      trigger?.focus();
    };
  }, [open]);

  if (!badge.badge_token) return null;

  const size = matrix.length;
  const quiet = 3;
  const viewBoxSize = size + quiet * 2;
  const roleLine = [formatRole(badge.role), badge.facility_name]
    .filter(Boolean)
    .join(" · ");

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3.5 py-2 text-xs font-semibold text-ink transition-all duration-150 hover:bg-hover active:scale-[0.98]"
      >
        <QrCode className="h-3.5 w-3.5 text-accent-ink" aria-hidden="true" />
        <span>My Provider Badge</span>
      </button>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-sunken/80 p-4 backdrop-blur-sm"
            onClick={(e) => {
              if (e.target === e.currentTarget) setOpen(false);
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="provider-badge-title"
              className="wumi-popover-in w-full max-w-md overflow-hidden rounded-[var(--radius-lg)] border border-line-strong bg-raised shadow-[var(--lift-md)]"
            >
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
                      Opaque token · Zero PHI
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

                {/* Dedicated light theme surface ensures high-contrast dark QR modules on white quiet zone in all 4 themes */}
                <div className="flex justify-center">
                  <div
                    data-theme="light"
                    className="inline-block rounded-[var(--radius-md)] border border-line-strong bg-raised p-4 text-ink shadow-[var(--lift-sm)]"
                  >
                    <svg
                      viewBox={`0 0 ${viewBoxSize} ${viewBoxSize}`}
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
                        width={viewBoxSize}
                        height={viewBoxSize}
                        fill="var(--surface-raised)"
                      />
                      {matrix.map((row, r) =>
                        row.map((dark, c) =>
                          dark ? (
                            <rect
                              key={`${r}-${c}`}
                              x={c + quiet}
                              y={r + quiet}
                              width="1"
                              height="1"
                              fill="var(--text-primary)"
                            />
                          ) : null,
                        ),
                      )}
                    </svg>
                  </div>
                </div>

                <p className="text-center text-xs leading-relaxed text-ink-2">
                  Ask the patient to scan this QR code from their Wumi Health app
                  to grant you record access through standard consent.
                </p>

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
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
