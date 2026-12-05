// Keep seeded browser runs on loopback, including isolated release-candidate servers.
export const testPort = Number(process.env.WUMI_TEST_PORT ?? 3100);
if (!Number.isInteger(testPort) || testPort < 1 || testPort > 65535) {
  throw new Error("WUMI_TEST_PORT must be a valid local port.");
}
export const testOrigin = `http://127.0.0.1:${testPort}`;
