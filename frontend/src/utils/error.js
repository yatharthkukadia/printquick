export function getApiErrorMessage(error, fallback = "Request failed") {
  const detail = error?.response?.data?.detail;

  if (!detail) return fallback;

  // FastAPI validation errors: { detail: [ {msg, loc, ...}, ... ] }
  if (Array.isArray(detail)) {
    const msgs = detail
      .map((e) => e?.msg)
      .filter(Boolean);
    return msgs.length ? msgs.join("\n") : fallback;
  }

  if (typeof detail === "string") return detail;

  // Anything else (object)
  if (typeof detail === "object") {
    if (detail.msg) return detail.msg;
    try {
      return JSON.stringify(detail);
    } catch {
      return fallback;
    }
  }

  return fallback;
}
