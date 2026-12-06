import { resolveWhatsAppRuntime, unavailableWhatsApp } from "@/lib/whatsapp/runtime";

export function POST(request: Request) {
  return resolveWhatsAppRuntime()?.dispatch(request) ?? unavailableWhatsApp();
}
