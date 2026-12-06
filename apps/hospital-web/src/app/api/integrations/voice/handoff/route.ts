import { resolveVoiceHandlers } from "@/lib/voice-agent-runtime";


export function POST(request: Request) {
  return resolveVoiceHandlers()?.ingest(request, true) ??
    new Response(null, { status: 404, headers: { "cache-control": "no-store" } });
}
