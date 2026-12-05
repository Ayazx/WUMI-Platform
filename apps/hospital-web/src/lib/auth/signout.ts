/** Only this Supabase project's session, verifier, and chunk cookies are removed. */
export function belongsToAuthProject(name: string, serviceUrl: string | undefined): boolean {
  if (!serviceUrl) return false;
  try {
    const base = "sb-" + new URL(serviceUrl).hostname.split(".")[0] + "-auth-token";
    if (!name.startsWith(base)) return false;
    return /^(?:-code-verifier|-flows-code-verifier|-flow-[a-zA-Z0-9_-]+-code-verifier|-user)?(?:\.\d+)?$/.test(name.slice(base.length));
  } catch {
    return false;
  }
}
