/** A short "Chrome on macOS" label for a session's recorded user agent. */
export function deviceName(agent: string | null) {
  if (!agent) return "Unidentified device";
  const browser = /Edg/i.test(agent)
    ? "Edge"
    : /Firefox/i.test(agent)
      ? "Firefox"
      : /Chrome|CriOS/i.test(agent)
        ? "Chrome"
        : /Safari/i.test(agent)
          ? "Safari"
          : "Browser";
  const platform = /iPhone|iPad/i.test(agent)
    ? "iOS"
    : /Android/i.test(agent)
      ? "Android"
      : /Windows/i.test(agent)
        ? "Windows"
        : /Macintosh/i.test(agent)
          ? "macOS"
          : /Linux/i.test(agent)
            ? "Linux"
            : "";
  return platform ? `${browser} on ${platform}` : browser;
}
