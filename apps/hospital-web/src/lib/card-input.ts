/** A Wumi card contains an opaque token. Preserve case, base64 symbols and padding. */
export function normalizeCardInput(raw: string): string {
  const value = raw.trim();
  const match = value.match(/^(?:wumi:card:v1:|wumi:\/\/card\/|https?:\/\/[^/]+\/card\/)([a-z0-9+/=_-]{6,})$/i);
  return match?.[1] ?? value;
}
