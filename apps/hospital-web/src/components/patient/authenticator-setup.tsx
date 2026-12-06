"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type FormEvent } from "react";
import { enrollAuthenticator, finishAuthenticator } from "@/lib/auth/enrollment-actions";

const BUTTON =
  "rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3 py-2 text-sm font-semibold text-ink hover:bg-hover disabled:opacity-60";

export function AuthenticatorSetup({ additional = false }: { additional?: boolean }) {
  const router = useRouter();
  const [setup, setSetup] = useState<{ id: string; secret: string } | null>(
    null,
  );
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [complete, setComplete] = useState(false);
  const [pending, startTransition] = useTransition();
  const busy = useRef(false);

  function submit(operation: "enroll" | "verify" | "cancel") {
    if (busy.current) return;
    busy.current = true;
    setError("");
    startTransition(async () => {
      try {
        if (operation === "enroll") {
          const result = await enrollAuthenticator();
          if (!result.setup) throw new Error(result.error);
          setSetup(result.setup);
        } else if (setup) {
          const result = await finishAuthenticator(setup.id, operation, code);
          if (result.error) throw new Error(result.error);
          setSetup(null);
          setCode("");
          if (operation === "verify") {
            setComplete(true);
            router.refresh();
          }
        }
      } catch {
        setError(
          operation === "verify"
            ? "We could not verify that code. Enter the current six-digit code from your app."
            : "The authenticator settings could not be updated. Try again.",
        );
      } finally {
        busy.current = false;
      }
    });
  }

  function verify(event: FormEvent) {
    event.preventDefault();
    submit("verify");
  }

  return (
    <div className="space-y-4">
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      {complete ? (
        <p role="status" className="font-semibold text-success">
          Authenticator enabled
        </p>
      ) : setup ? (
        <form onSubmit={verify} className="space-y-3 print:hidden">
          <p className="text-sm text-ink-2">
            In your authenticator app, add a time-based account for Wumi Health.
            Enter the setup key, then enter the app&apos;s current code below.
          </p>
          <p className="text-sm font-semibold text-ink">Private setup key</p>
          <code className="block select-all break-all rounded-[var(--radius-sm)] bg-sunken p-3 font-mono text-sm">
            {setup.secret}
          </code>
          <label
            htmlFor="authenticator-code"
            className="block text-sm font-semibold text-ink"
          >
            Six-digit code
          </label>
          <input
            id="authenticator-code"
            inputMode="numeric"
            pattern="[0-9]{6}"
            minLength={6}
            maxLength={6}
            autoComplete="one-time-code"
            required
            value={code}
            onChange={(e) => setCode(e.target.value)}
            className="w-full rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3 py-2 text-base text-ink"
          />
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={pending} className={BUTTON}>
              Verify and enable
            </button>
            <button
              type="button"
              disabled={pending}
              className={BUTTON}
              onClick={() => submit("cancel")}
            >
              Cancel setup
            </button>
          </div>
        </form>
      ) : (
        <>
          <p className="text-sm text-ink-2">
            {additional ? "Keep your current authenticator while you verify the new one." : "You currently use your password to sign in."}
          </p>
          <button
            type="button"
            disabled={pending}
            onClick={() => submit("enroll")}
            className={BUTTON}
          >
            Set up authenticator app
          </button>
        </>
      )}
    </div>
  );
}
