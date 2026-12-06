export type GatewayError = { code: string; retryable: boolean; detail: string };
export type Provider = {
  name: string;
  complete(args: { system: string; input: string; maxOutputTokens?: number; fixtureKey?: string }): Promise<{
    text: string;
    model: string;
    tokensIn: number | null;
    tokensOut: number | null;
  }>;
};
export type TaskResult<T = unknown> =
  | { ok: true; executionId: string; fallback: boolean; result: T }
  | { ok: false; error: GatewayError };

export const GATEWAY_ERRORS: Readonly<Record<string, { retryable: boolean; status: number }>>;
export function normalizeError(err: unknown): GatewayError;
export function sha256Hex(text: string): string;
export function assertAllowedHost(url: string, allowList: string[]): URL;
export function guardedFetch(
  url: string,
  init: RequestInit,
  opts: { allowList: string[]; fetchImpl?: typeof fetch; timeoutMs?: number },
): Promise<Response>;
export function createUnconfiguredProvider(): Provider;
export function createFixtureProvider(lookup: (key: string) => unknown, opts?: { model?: string }): Provider;
export function resolveProvider(env?: Record<string, string | undefined>): Provider;
export function renderInstruction(template: string, vars: Record<string, unknown>): string;
export function runTask(args: {
  task: string;
  prepare: () => Promise<{ prompt: { prompt_key: string; version: number; system_prompt: string; instruction: string }; context: Record<string, unknown> }>;
  record: (executionId: string, output: unknown, meta: Record<string, unknown>) => Promise<unknown>;
  validate: (obj: unknown, context: Record<string, unknown>) => { ok: boolean; errors: string[] };
  buildVars: (context: Record<string, unknown>) => Record<string, unknown>;
  provider: Provider;
  maxOutputTokens?: number;
}): Promise<TaskResult>;
