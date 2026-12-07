/**
 * Jolpica blocks requests that arrive with a runtime's default User-Agent ("node", "undici", empty)
 * with a 403 since late 2026. Every server-side call to api.jolpi.ca must send these headers.
 */
export const JOLPICA_HEADERS: Record<string, string> = {
  "User-Agent": "TelemetryOne/1.0 (+https://telemetry-one.com)",
  Accept: "application/json"
};
