type FailureKind = "timeout" | "aborted" | "dns" | "connection" | "network" | "database" | "http" | "unknown";

export function supabaseFailureDiagnostics(error: unknown, status: number | undefined, startedAt: number) {
  const record = error && typeof error === "object" ? error as Record<string, unknown> : {};
  const cause = record.cause && typeof record.cause === "object" ? record.cause as Record<string, unknown> : {};
  const text = [record.name, record.message, record.details, record.code, cause.name, cause.message, cause.code]
    .filter((value): value is string => typeof value === "string")
    .join(" ");
  const code = typeof record.code === "string" && /^(?:[A-Z0-9]{5}|PGRST[0-9]{3})$/.test(record.code)
    ? record.code
    : undefined;
  let kind: FailureKind = "unknown";
  if (/timeout|timed out|ETIMEDOUT/i.test(text)) kind = "timeout";
  else if (/abort/i.test(text)) kind = "aborted";
  else if (/\b(?:ENOTFOUND|EAI_AGAIN|DNS)\b/i.test(text)) kind = "dns";
  else if (/\b(?:ECONNRESET|ECONNREFUSED|EHOSTUNREACH|ENETUNREACH|UND_ERR_CONNECT_TIMEOUT)\b/i.test(text)) kind = "connection";
  else if (/fetch failed|network/i.test(text)) kind = "network";
  else if (code) kind = "database";
  else if (status && status >= 400) kind = "http";
  return {
    kind,
    code: code ?? null,
    status: typeof status === "number" && Number.isInteger(status) && status >= 0 && status <= 599 ? status : null,
    elapsedMs: Math.max(0, Math.round(performance.now() - startedAt)),
  };
}
