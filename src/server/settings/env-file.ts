import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";

export const DEFAULT_ENV_PATH = path.join(process.cwd(), ".env.local");

function parseEnv(content: string) {
  const values = new Map<string, string>();
  for (const line of content.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!match) continue;
    let value = match[2].trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    values.set(match[1], value);
  }
  return values;
}

export function readEnvFile(envPath: string) {
  return existsSync(envPath)
    ? parseEnv(readFileSync(envPath, "utf8"))
    : new Map<string, string>();
}

export function envValue(
  values: Map<string, string>,
  key: string,
  fallback?: string,
) {
  return values.get(key) ?? process.env[key] ?? fallback ?? "";
}

function serializeEnvValue(value: string) {
  if (/^[A-Za-z0-9_./:+,@-]*$/.test(value)) {
    return value;
  }
  return JSON.stringify(value);
}

export function writeEnvValues(
  envPath: string,
  updates: Record<string, string>,
) {
  const existing = existsSync(envPath)
    ? readFileSync(envPath, "utf8")
    : "";
  const seen = new Set<string>();
  const lines = existing.split(/\r?\n/).map((line) => {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=/);
    if (!match || !(match[1] in updates)) {
      return line;
    }
    seen.add(match[1]);
    return `${match[1]}=${serializeEnvValue(updates[match[1]])}`;
  });
  for (const [key, value] of Object.entries(updates)) {
    if (!seen.has(key)) {
      lines.push(`${key}=${serializeEnvValue(value)}`);
    }
  }
  const temporaryPath = `${envPath}.${process.pid}.tmp`;
  writeFileSync(temporaryPath, `${lines.join("\n").replace(/\n+$/, "")}\n`, {
    encoding: "utf8",
    mode: 0o600,
  });
  renameSync(temporaryPath, envPath);
}
