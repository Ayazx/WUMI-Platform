import { resolveWhatsAppRuntime, unavailableWhatsApp } from "@/lib/whatsapp/runtime";

export function GET(request: Request) {
  return resolveWhatsAppRuntime()?.challenge(request) ?? unavailableWhatsApp();
}

export function POST(request: Request) {
  return resolveWhatsAppRuntime()?.receive(request) ?? unavailableWhatsApp();
}
