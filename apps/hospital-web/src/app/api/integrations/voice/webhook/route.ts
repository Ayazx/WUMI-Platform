import { resolveVoiceHandlers } from "@/lib/voice-agent-runtime";


function unavailable() {
  return new Response(null, { status: 404, headers: { "cache-control": "no-store" } });
}

export function GET(request: Request) {
  return resolveVoiceHandlers()?.challenge(request) ?? unavailable();
}

export function POST(request: Request) {
  return resolveVoiceHandlers()?.ingest(request) ?? unavailable();
}
