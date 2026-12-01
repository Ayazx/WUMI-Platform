"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import {
  Clock,
  KeyRound,
  LogOut,
  ShieldAlert,
  Smartphone,
  Sparkles,
} from "lucide-react";
import { AuthPortalShell } from "@/components/brand/auth-portal-shell";
import { MfaCodeInput } from "@/components/mfa-code-input";
import { useHydrated } from "@/lib/use-hydrated";
import { verifyTotp, type MfaState } from "./actions";

const initial: MfaState = { error: null };

type DemoTotpPayload = {
  enabled: true;
  email: string;
  code: string;
  secondsRemaining: number;
  period: number;
};

const RING_RADIUS = 15;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

function formatSpacedCode(code: string): string {
  const digits = code.replace(/\D/g, "").slice(0, 6);
  if (digits.length <= 3) return digits;
  return `${digits.slice(0, 3)} ${digits.slice(3)}`;
}

function DemoTotpAssistant({
  onFill,
  onFillAndVerify,
  disabled,
}: {
  onFill: (code: string) => void;
  onFillAndVerify: (code: string) => void;
  disabled: boolean;
}) {
  const [data, setData] = useState<DemoTotpPayload | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(30);

  useEffect(() => {
    let cancelled = false;
    let refreshTimer: ReturnType<typeof setTimeout> | null = null;
    let tickInterval: ReturnType<typeof setInterval> | null = null;

    const clearTimers = () => {
      if (refreshTimer) {
        clearTimeout(refreshTimer);
        refreshTimer = null;
      }
      if (tickInterval) {
        clearInterval(tickInterval);
        tickInterval = null;
      }
    };

    const load = async () => {
      clearTimers();
      try {
        const response = await fetch("/api/demo/totp", {
          method: "GET",
          cache: "no-store",
        });
        if (!response.ok) {
          await response.body?.cancel().catch(() => {});
          if (!cancelled) setData(null);
          return;
        }
        const json = (await response.json()) as Partial<DemoTotpPayload>;
        if (
          cancelled ||
          !json.enabled ||
          typeof json.code !== "string" ||
          typeof json.email !== "string"
        ) {
          if (!cancelled) setData(null);
          return;
        }

        const period =
          typeof json.period === "number" && json.period > 0 ? json.period : 30;
        const remaining =
          typeof json.secondsRemaining === "number" && json.secondsRemaining > 0
            ? json.secondsRemaining
            : period;

        setData({
          enabled: true,
          email: json.email,
          code: json.code,
          secondsRemaining: remaining,
          period,
        });
        setSecondsLeft(remaining);

        // Smooth 1-second local countdown synced to server rollover.
        tickInterval = setInterval(() => {
          setSecondsLeft((prev) => (prev > 1 ? prev - 1 : 0));
        }, 1000);

        // Re-fetch fresh code right after the 30s TOTP step rolls over.
        refreshTimer = setTimeout(() => {
          void load();
        }, remaining * 1000 + 200);
      } catch {
        if (!cancelled) setData(null);
      }
    };

    void load();

    return () => {
      cancelled = true;
      clearTimers();
    };
  }, []);

  if (!data) return null;

  const progress = Math.max(0, Math.min(1, secondsLeft / data.period));
  const dashOffset = RING_CIRCUMFERENCE * (1 - progress);

  return (
    <div
      aria-live="polite"
      className="mb-5 rounded-[var(--radius-md)] border border-accent-ink/35 bg-accent-surface p-3.5"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-accent-ink">
          <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span>Demo Authenticator</span>
        </span>
        <span className="truncate font-mono text-[11px] text-ink-3">
          {data.email}
        </span>
      </div>

      <div className="mt-3 flex items-center justify-between gap-3">
        <div>
          <p className="text-[11px] text-ink-3">Live 6-digit code</p>
          <p className="mt-0.5 font-mono text-2xl font-semibold tracking-[0.18em] tabular-nums text-ink">
            {formatSpacedCode(data.code)}
          </p>
        </div>

        <div className="relative flex h-10 w-10 shrink-0 items-center justify-center">
          <svg
            viewBox="0 0 36 36"
            className="h-10 w-10"
            role="img"
            aria-label={`${secondsLeft} seconds remaining`}
          >
            <desc>Demo authenticator 30-second countdown ring</desc>
            <circle
              cx="18"
              cy="18"
              r={RING_RADIUS}
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              className="text-line-strong"
            />
            <circle
              cx="18"
              cy="18"
              r={RING_RADIUS}
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeDasharray={RING_CIRCUMFERENCE}
              strokeDashoffset={dashOffset}
              transform="rotate(-90 18 18)"
              className="text-accent-ink transition-[stroke-dashoffset] duration-700 ease-linear"
            />
          </svg>
          <span
            aria-hidden="true"
            className="absolute font-mono text-[10px] font-semibold tabular-nums text-ink-2"
          >
            {secondsLeft}s
          </span>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={disabled}
          onClick={() => onFill(data.code)}
          className="rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3 py-1.5 text-xs font-medium text-ink-2 transition-colors duration-150 hover:bg-hover hover:text-ink disabled:cursor-not-allowed disabled:opacity-50"
        >
          Fill code
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => onFillAndVerify(data.code)}
          className="rounded-[var(--radius-sm)] bg-accent px-3 py-1.5 text-xs font-semibold text-accent-fg transition-colors duration-150 hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
        >
          Fill &amp; Verify
        </button>
      </div>
    </div>
  );
}

export default function MfaPage() {
  const [state, action, pending] = useActionState(verifyTotp, initial);
  const hydrated = useHydrated();
  const [code, setCode] = useState("");
  const pendingSubmitCodeRef = useRef<string | null>(null);
  const formRef = useRef<HTMLFormElement | null>(null);

  useEffect(() => {
    if (
      !pendingSubmitCodeRef.current ||
      code !== pendingSubmitCodeRef.current
    ) {
      return;
    }
    pendingSubmitCodeRef.current = null;
    formRef.current?.requestSubmit();
  }, [code]);

  function handleFillAndVerify(nextCode: string) {
    if (code === nextCode) {
      formRef.current?.requestSubmit();
      return;
    }
    pendingSubmitCodeRef.current = nextCode;
    setCode(nextCode);
  }

  const leftContent = (
    <div className="space-y-4">
      <div className="space-y-4 rounded-[var(--radius-md)] border border-line-strong bg-raised/85 p-5 shadow-[var(--lift-sm)] backdrop-blur-md">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--radius-sm)] border border-line bg-sunken text-accent-ink">
            <Smartphone className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-sm font-medium text-ink">Authenticator apps</p>
            <p className="mt-0.5 text-xs leading-relaxed text-ink-3">
              Open Google Authenticator, Authy, or 1Password and enter the
              current 6-digit code for Wumi Health.
            </p>
          </div>
        </div>

        <div className="flex items-start gap-3 border-t border-line pt-4">
          <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--radius-sm)] border border-line bg-sunken text-tide">
            <Clock className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-sm font-medium text-ink">Clock out of sync?</p>
            <p className="mt-0.5 text-xs leading-relaxed text-ink-3">
              Codes rotate every 30 seconds. Confirm automatic date and time is
              enabled on your device.
            </p>
          </div>
        </div>

        <div className="flex items-start gap-3 border-t border-line pt-4">
          <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--radius-sm)] border border-line bg-sunken text-ink-2">
            <ShieldAlert className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-sm font-medium text-ink">Lost your device?</p>
            <p className="mt-0.5 text-xs leading-relaxed text-ink-3">
              Contact your clinic or hospital administrator to reset your
              authenticator enrollment.
            </p>
          </div>
        </div>
      </div>

      <form action="/auth/signout" method="post">
        <button
          type="submit"
          className="inline-flex items-center gap-2 rounded-[var(--radius-sm)] border border-line-strong bg-raised/85 px-3.5 py-2 text-xs font-medium text-ink-2 backdrop-blur-md transition-colors duration-150 hover:bg-raised hover:text-ink"
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Use a different account</span>
        </button>
      </form>
    </div>
  );

  return (
    <AuthPortalShell
      eyebrow="STEP 2 OF 2 · VERIFICATION"
      heading="Verify your sign-in."
      subcopy="Enter the current 6-digit code from your authenticator app to finish signing in."
      leftContent={leftContent}
    >
      <div className="wumi-enter w-full max-w-md rounded-[var(--radius-lg)] border border-line bg-raised p-8 shadow-[var(--lift-md)]">
        <form ref={formRef} action={action}>
          <div className="mb-7">
            <p className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-accent-ink">
              <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Wumi Health</span>
            </p>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight text-ink">
              Two-factor verification
            </h1>
            <p className="mt-1.5 text-sm text-ink-3">
              Staff accounts require a code from your authenticator app.
            </p>
          </div>

          <div className="mb-5">
            <MfaCodeInput
              id="mfa-code"
              name="code"
              value={code}
              onValueChange={setCode}
            />
          </div>

          <DemoTotpAssistant
            onFill={(nextCode) => setCode(nextCode)}
            onFillAndVerify={handleFillAndVerify}
            disabled={pending || !hydrated}
          />

          {state.error && (
            <p
              role="alert"
              className="mb-5 rounded-[var(--radius-sm)] border border-danger/40 bg-danger-surface px-3.5 py-2.5 text-sm text-danger"
            >
              {state.error}
            </p>
          )}

          <button
            type="submit"
            disabled={pending || !hydrated}
            className="w-full rounded-[var(--radius-sm)] bg-accent px-4 py-2.5 text-sm font-semibold text-accent-fg transition-colors duration-150 hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
          >
            {pending ? "Verifying…" : "Verify"}
          </button>
        </form>

        <div className="mt-6 flex items-center justify-between gap-3 border-t border-line pt-4 text-xs text-ink-3">
          <span>Wrong account?</span>
          <form action="/auth/signout" method="post">
            <button
              type="submit"
              className="inline-flex items-center gap-1 font-medium text-accent-ink transition-colors hover:underline"
            >
              <LogOut className="h-3 w-3" aria-hidden="true" />
              <span>Use a different account</span>
            </button>
          </form>
        </div>
      </div>
    </AuthPortalShell>
  );
}
