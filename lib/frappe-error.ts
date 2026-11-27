// Shared parser for Frappe error responses.

/** Frappe puts frappe.throw() text in _server_messages; fall back to exception. */
export function frappeErrorMessage(body: unknown, fallback: string): string {
  const data = (body || {}) as Record<string, unknown>;
  try {
    if (typeof data._server_messages === "string") {
      const messages = (JSON.parse(data._server_messages) as string[])
        .map((raw) => {
          try {
            return String((JSON.parse(raw) as { message?: string }).message ?? raw);
          } catch {
            return raw;
          }
        })
        .map((m) => m.replace(/<[^>]*>/g, "").trim())
        .filter(Boolean);
      if (messages.length) return messages.join("\n");
    }
  } catch {
    /* fall through */
  }
  if (typeof data.exception === "string") {
    return data.exception.replace(/^[\w.]+:\s*/, "");
  }
  return fallback;
}


/**
 * An error from a Frappe method call that keeps the exception class name
 * (`exc_type`, e.g. "DoesNotExistError") and the HTTP status next to the message.
 * Frappe puts `exc_type` on every /api/method error reply, whatever the site
 * language, so callers can branch on it instead of on translated message text.
 */
export class FrappeRequestError extends Error {
  readonly excType?: string;
  readonly status?: number;

  constructor(message: string, excType?: string, status?: number) {
    super(message);
    this.name = "FrappeRequestError";
    this.excType = excType;
    this.status = status;
  }
}

/** The Frappe exception class name carried by an error, if any. */
export function frappeErrorType(error: unknown): string | undefined {
  if (error && typeof error === "object" && "excType" in error) {
    const excType = (error as { excType?: unknown }).excType;
    return typeof excType === "string" ? excType : undefined;
  }
  return undefined;
}
