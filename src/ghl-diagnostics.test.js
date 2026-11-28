import test from "node:test";
import assert from "node:assert/strict";
import {
  describeGhlFailure,
  checkGhlToken,
  _resetGhlTokenCacheForTests,
} from "./ghl-diagnostics.js";

test("describeGhlFailure includes status and trimmed body", () => {
  const line = describeGhlFailure("GHL contact upsert", 401, { message: "x".repeat(500) });
  assert.match(line, /status=401/);
  assert.ok(line.length < 400);
  assert.ok(line.endsWith("..."));
});

test("describeGhlFailure scrubs token-like strings", () => {
  const line = describeGhlFailure("t", 401, {
    message: "bad Bearer pit-0123456789abcdef0123456789abcdef",
  });
  assert.doesNotMatch(line, /pit-0123/);
  assert.match(line, /\[redacted\]/);
});

test("checkGhlToken: valid, invalid, missing token, and caching", async () => {
  _resetGhlTokenCacheForTests();
  assert.deepEqual(await checkGhlToken({ token: "", locationId: "L" }), { valid: false, status: null });

  let calls = 0;
  const ok = async (url, opts) => {
    calls++;
    assert.equal(opts.method, "GET");
    assert.match(url, /limit=1/);
    return { ok: true, status: 200, json: async () => ({}) };
  };
  assert.deepEqual(await checkGhlToken({ token: "t", locationId: "L", fetchImpl: ok }), { valid: true, status: 200 });
  await checkGhlToken({ token: "t", locationId: "L", fetchImpl: ok });
  assert.equal(calls, 1, "second call served from cache");

  _resetGhlTokenCacheForTests();
  const bad = async () => ({ ok: false, status: 401, json: async () => ({ message: "Invalid JWT" }) });
  assert.deepEqual(await checkGhlToken({ token: "t", locationId: "L", fetchImpl: bad }), { valid: false, status: 401 });
});
