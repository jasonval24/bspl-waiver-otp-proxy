// Safe diagnostics for GoHighLevel (GHL) failures. Never log headers or tokens.

const TOKEN_LIKE = /(Bearer\s+)?\b(pit|sk|eyJ)[-_A-Za-z0-9.]{16,}/g;

/** One log line: label, HTTP status, and a trimmed, token-scrubbed response body. */
export function describeGhlFailure(label, status, data, maxLen = 300) {
  let body = "";
  try {
    body = typeof data === "string" ? data : JSON.stringify(data ?? {});
  } catch (_) {
    body = "[unserializable]";
  }
  body = body.replace(TOKEN_LIKE, "[redacted]");
  if (body.length > maxLen) body = body.slice(0, maxLen) + "...";
  return `${label} failed status=${status} body=${body}`;
}

let cache = { at: 0, key: "", value: null };

/**
 * Read-only token check: GET /contacts/?limit=1 for the location. Creates and
 * changes nothing. Result is cached for ttlMs so repeated /health?deep=1 calls
 * do not hammer GHL.
 */
export async function checkGhlToken({
  token,
  locationId,
  fetchImpl = fetch,
  ttlMs = 60_000,
  now = Date.now,
}) {
  if (!token) return { valid: false, status: null };
  const key = `${locationId}`;
  if (cache.value && cache.key === key && now() - cache.at < ttlMs) return cache.value;
  let value;
  try {
    const res = await fetchImpl(
      `https://services.leadconnectorhq.com/contacts/?locationId=${encodeURIComponent(locationId)}&limit=1`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
          Version: "2021-07-28",
          Accept: "application/json",
          "User-Agent": "Mozilla/5.0 BSPL-Waiver-OTP/1.1",
        },
        signal: AbortSignal.timeout(8_000),
      }
    );
    value = { valid: res.ok, status: res.status };
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      console.error(describeGhlFailure("GHL token check", res.status, data));
    }
  } catch (e) {
    value = { valid: false, status: null };
    console.error("GHL token check error", e?.message || e);
  }
  cache = { at: now(), key, value };
  return value;
}

export function _resetGhlTokenCacheForTests() {
  cache = { at: 0, key: "", value: null };
}
