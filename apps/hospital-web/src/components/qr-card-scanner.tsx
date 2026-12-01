"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import {
  Camera,
  CameraOff,
  Keyboard,
  QrCode,
  ScanLine,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  lookupReceptionPatient,
  type ReceptionLookupState,
} from "@/app/(shell)/reception/actions";
import { refusal } from "@/lib/errors";

type BarcodeDetection = {
  rawValue?: string;
};

type BarcodeDetectorInstance = {
  detect: (source: ImageBitmapSource) => Promise<BarcodeDetection[]>;
};

type BarcodeDetectorCtor = new (options?: {
  formats?: string[];
}) => BarcodeDetectorInstance;

type QrCardScannerProps = {
  onTokenDetected?: (token: string) => void;
  buttonLabel?: string;
  buttonVariant?: "primary" | "secondary";
};

const EMPTY_LOOKUP: ReceptionLookupState = {
  searched: false,
  rows: [],
  code: null,
  maskHint: null,
  verifications: {},
};

function normalizeScannedValue(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";

  // Support raw card_token, WMH- App ID, CNIC, or wumi://card/<token> / https://app.wumihealth.com/card/<token>
  const uriMatch = trimmed.match(/(?:wumi:\/\/card\/|\/card\/)([A-Za-z0-9+/=_-]{6,})/i);
  if (uriMatch?.[1]) return uriMatch[1];

  return trimmed;
}

export function QrCardScanner({
  onTokenDetected,
  buttonLabel = "Scan QR Health Card",
  buttonVariant = "secondary",
}: QrCardScannerProps) {
  const [open, setOpen] = useState(false);
  const [manualValue, setManualValue] = useState("");
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraStatus, setCameraStatus] = useState<string | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [lookupState, setLookupState] = useState<ReceptionLookupState>(EMPTY_LOOKUP);
  const [isLookingUp, startLookupTransition] = useTransition();

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const tokenInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastDetectAtRef = useRef<number>(0);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  const closeModal = useCallback(() => {
    stopCamera();
    setOpen(false);
    setCameraError(null);
    setCameraStatus(null);
    setLookupState(EMPTY_LOOKUP);
    requestAnimationFrame(() => {
      triggerRef.current?.focus();
    });
  }, [stopCamera]);

  const submitToken = useCallback(
    (rawValue: string) => {
      const normalized = normalizeScannedValue(rawValue);
      if (!normalized) return;

      if (onTokenDetected) {
        stopCamera();
        setOpen(false);
        setManualValue("");
        onTokenDetected(normalized);
        requestAnimationFrame(() => {
          triggerRef.current?.focus();
        });
        return;
      }

      // Standalone mode (e.g. from /worklist header): run zero-URL POST lookup inline
      const fd = new FormData();
      fd.set("q", normalized);
      startLookupTransition(async () => {
        const res = await lookupReceptionPatient(EMPTY_LOOKUP, fd);
        setLookupState(res);
      });
    },
    [onTokenDetected, stopCamera],
  );

  const startCamera = useCallback(async () => {
    setCameraError(null);
    setCameraStatus("Requesting camera access…");

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== "function"
    ) {
      setCameraStatus(null);
      setCameraError(
        "Camera preview is unavailable in this browser context. Use a USB barcode scanner or paste the QR token below.",
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);

      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        await video.play().catch(() => undefined);
      }

      const DetectorCtor = (
        window as unknown as { BarcodeDetector?: BarcodeDetectorCtor }
      ).BarcodeDetector;

      if (!DetectorCtor) {
        setCameraStatus(
          "Camera preview active. Browser QR decoding is unavailable here — use a USB scanner or paste the card token below.",
        );
        return;
      }

      setCameraStatus("Point camera at a patient Wumi QR Health Card…");
      const detector = new DetectorCtor({ formats: ["qr_code"] });

      const scanFrame = (ts: number) => {
        if (!streamRef.current) return;
        const currentVideo = videoRef.current;
        if (
          currentVideo &&
          currentVideo.readyState >= 2 &&
          ts - lastDetectAtRef.current >= 180
        ) {
          lastDetectAtRef.current = ts;
          detector
            .detect(currentVideo)
            .then((barcodes) => {
              const first = barcodes.find(
                (b) => typeof b.rawValue === "string" && b.rawValue.trim().length > 0,
              );
              if (first?.rawValue && streamRef.current) {
                setManualValue(first.rawValue.trim());
                submitToken(first.rawValue);
              }
            })
            .catch(() => undefined);
        }
        rafRef.current = requestAnimationFrame(scanFrame);
      };

      rafRef.current = requestAnimationFrame(scanFrame);
    } catch {
      stopCamera();
      setCameraStatus(null);
      setCameraError(
        "Camera permission was denied or no camera was detected. You can still scan with a USB barcode reader or paste the QR token below.",
      );
    }
  }, [stopCamera, submitToken]);

  useEffect(() => {
    if (!open) return;
    const focusTimer = requestAnimationFrame(() => {
      tokenInputRef.current?.focus();
    });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeModal();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      cancelAnimationFrame(focusTimer);
      window.removeEventListener("keydown", onKeyDown);
      stopCamera();
    };
  }, [open, closeModal, stopCamera]);

  const triggerClass =
    buttonVariant === "primary"
      ? "inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-accent px-3.5 py-2 text-xs font-semibold text-accent-fg shadow-[var(--lift-sm)] transition-colors duration-150 hover:bg-accent-hover"
      : "inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3.5 py-2 text-xs font-semibold text-ink transition-colors duration-150 hover:bg-hover";

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => {
          setManualValue("");
          setLookupState(EMPTY_LOOKUP);
          setCameraError(null);
          setCameraStatus(null);
          setOpen(true);
        }}
        aria-haspopup="dialog"
        aria-expanded={open}
        className={triggerClass}
      >
        <QrCode className="h-3.5 w-3.5 text-accent-ink" aria-hidden="true" />
        <span>{buttonLabel}</span>
      </button>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-sunken/80 p-4 backdrop-blur-sm"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) {
                closeModal();
              }
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="qr-scanner-modal-title"
              className="wumi-popover-in w-full max-w-lg overflow-hidden rounded-[var(--radius-lg)] border border-line-strong bg-raised shadow-[var(--lift-md)]"
            >
              {/* Header */}
              <div className="flex items-center justify-between gap-3 border-b border-line bg-band/70 px-5 py-4">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] border border-accent-ink/30 bg-accent-surface text-accent-ink">
                    <ScanLine className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div>
                    <h2
                      id="qr-scanner-modal-title"
                      className="text-sm font-semibold text-ink"
                    >
                      Scan QR Health Card
                    </h2>
                    <p className="font-mono text-[11px] text-ink-3">
                      Zero-PHI opaque token · Camera or USB scanner
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closeModal}
                  aria-label="Close QR health card scanner"
                  className="rounded-[var(--radius-sm)] border border-line bg-surface p-1.5 text-ink-2 transition-colors hover:bg-hover hover:text-ink"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div className="space-y-4 p-5">
                {/* Camera Preview Region */}
                <div className="overflow-hidden rounded-[var(--radius-md)] border border-line bg-sunken">
                  <div className="relative flex aspect-video items-center justify-center overflow-hidden bg-sunken">
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      className={
                        cameraActive
                          ? "h-full w-full object-cover"
                          : "hidden"
                      }
                    />
                    {!cameraActive && (
                      <div className="flex flex-col items-center gap-2.5 px-6 text-center">
                        <Camera
                          className="h-7 w-7 text-ink-4"
                          aria-hidden="true"
                        />
                        <p className="text-xs font-medium text-ink-2">
                          {typeof window !== "undefined" &&
                          Boolean(
                            (window as unknown as { BarcodeDetector?: unknown })
                              .BarcodeDetector,
                          )
                            ? "Live browser QR camera ready"
                            : "Live webcam preview ready (USB/manual input always active)"}
                        </p>
                        <button
                          type="button"
                          onClick={startCamera}
                          className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3 py-1.5 text-xs font-semibold text-ink transition-colors hover:bg-hover"
                        >
                          <Camera className="h-3.5 w-3.5 text-accent-ink" aria-hidden="true" />
                          <span>Start camera scanner</span>
                        </button>
                      </div>
                    )}
                    {cameraActive && (
                      <>
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-6 rounded-[var(--radius-md)] border-2 border-accent-ink/80"
                        />
                        <button
                          type="button"
                          onClick={stopCamera}
                          className="absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-line-strong bg-raised/90 px-2.5 py-1 text-xs font-medium text-ink shadow-[var(--lift-sm)] hover:bg-hover"
                        >
                          <CameraOff className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Stop camera</span>
                        </button>
                      </>
                    )}
                  </div>
                  {(cameraStatus || cameraError) && (
                    <div
                      role={cameraError ? "alert" : "status"}
                      className={`border-t border-line px-3.5 py-2 text-xs ${
                        cameraError
                          ? "bg-warn-surface/60 text-warn"
                          : "bg-band/60 text-ink-2"
                      }`}
                    >
                      {cameraError ?? cameraStatus}
                    </div>
                  )}
                </div>

                {/* USB Barcode Scanner / Manual Paste Token Form */}
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    submitToken(manualValue);
                  }}
                  className="space-y-3"
                >
                  <div>
                    <label
                      htmlFor="qr-scanner-token-input"
                      className="mb-1.5 flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-3"
                    >
                      <Keyboard className="h-3.5 w-3.5 text-accent-ink" aria-hidden="true" />
                      <span>USB Barcode Scanner or Paste QR Token / App ID</span>
                    </label>
                    <input
                      ref={tokenInputRef}
                      id="qr-scanner-token-input"
                      name="qrToken"
                      type="text"
                      value={manualValue}
                      onChange={(e) => setManualValue(e.target.value)}
                      placeholder="Scan QR card token, WMH- App ID, or 13-digit CNIC…"
                      autoComplete="off"
                      className="w-full rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3.5 py-2 font-mono text-sm text-ink placeholder:text-ink-4 outline-none transition-colors focus:border-accent-ink"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="inline-flex items-center gap-1.5 text-[11px] text-ink-3">
                      <ShieldCheck className="h-3.5 w-3.5 text-tide" aria-hidden="true" />
                      <span>Zero-PHI lookup · never placed in URLs</span>
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={closeModal}
                        className="rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3.5 py-2 text-xs font-medium text-ink-2 transition-colors hover:bg-hover hover:text-ink"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={!manualValue.trim() || isLookingUp}
                        className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-xs font-semibold text-accent-fg shadow-[var(--lift-sm)] transition-colors hover:bg-accent-hover disabled:opacity-50"
                      >
                        <Search className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{isLookingUp ? "Looking up…" : "Look up patient"}</span>
                      </button>
                    </div>
                  </div>
                </form>

                {/* Inline results when used in standalone mode (e.g. /worklist) */}
                {!onTokenDetected && lookupState.code && (
                  <p
                    role="alert"
                    className="rounded-[var(--radius-sm)] border border-warn/40 bg-warn-surface/60 px-3.5 py-2.5 text-xs text-warn"
                  >
                    {refusal(lookupState.code)}
                  </p>
                )}

                {!onTokenDetected &&
                  !lookupState.code &&
                  lookupState.searched &&
                  lookupState.rows.length === 0 && (
                    <p
                      role="status"
                      className="rounded-[var(--radius-sm)] border border-line bg-sunken px-3.5 py-2.5 text-xs text-ink-2"
                    >
                      No patient matched that QR card token or identifier.
                    </p>
                  )}

                {!onTokenDetected &&
                  !lookupState.code &&
                  lookupState.rows.length > 0 && (
                    <ul className="divide-y divide-line rounded-[var(--radius-sm)] border border-line bg-sunken/70">
                      {lookupState.rows.map((row) => (
                        <li
                          key={row.patient_id}
                          className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-ink">
                              {[row.given_name, row.family_name]
                                .filter(Boolean)
                                .join(" ") || "Unnamed patient"}
                            </p>
                            <p className="font-mono text-[11px] text-ink-3">
                              {[row.app_id, row.birth_year ? `Born ${row.birth_year}` : null]
                                .filter(Boolean)
                                .join(" · ")}
                            </p>
                          </div>
                          <Link
                            href={`/patients/${row.patient_id}`}
                            onClick={closeModal}
                            className="shrink-0 rounded-[var(--radius-sm)] bg-accent px-3 py-1.5 text-xs font-semibold text-accent-fg hover:bg-accent-hover"
                          >
                            Open chart →
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
