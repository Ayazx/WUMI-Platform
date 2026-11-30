export function validateJsonSchema(schema: unknown, value: unknown, path?: string): { ok: boolean; errors: string[] };
export function definePrompt(args: {
  supabase: unknown; promptKey: string; name?: string; purpose?: string; category?: string;
  systemPrompt?: string; instruction?: string; inputSchema?: unknown; expectedOutputSchema?: unknown;
  variables?: unknown[];
}): Promise<unknown>;
export function publishPrompt(args: { supabase: unknown; promptKey: string; version: number }): Promise<unknown>;
export function retirePrompt(args: { supabase: unknown; promptKey: string; version: number }): Promise<unknown>;
export function resolvePrompt(args: { supabase: unknown; promptKey: string; versionHint?: number | null }): Promise<unknown>;
export function recordExecution(args: {
  supabase: unknown; promptKey: string; promptVersion: number; workflowId: string; status?: string;
  inputSchemaVersion?: string | null; outputSchemaVersion?: string | null; model?: string | null;
  tokensIn?: number | null; tokensOut?: number | null; costUsd?: number | null; estimated?: boolean;
  retryCount?: number; errorClassification?: string | null; executionKey?: string | null; traces?: string[];
}): Promise<unknown>;
