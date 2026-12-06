import { execFileSync } from "node:child_process";

// Only the disposable seeded product DB, with psql quoting test inputs as SQL literals.
export function seedQuery(sql: string, variables: Record<string, string> = {}) {
  const args = Object.entries(variables).flatMap(([key, value]) => ["--set", key + "=" + value]);
  return execFileSync("docker", ["exec", "-i", process.env.WUMI_TEST_DB_CONTAINER ?? "supabase_db_wumi-health", "psql", "-XqAt",
    "-U", "postgres", "-d", "postgres", "--set", "ON_ERROR_STOP=1", ...args],
  { input: sql, encoding: "utf8" }).trim();
}
