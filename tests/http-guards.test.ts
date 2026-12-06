import assert from "node:assert/strict";
import { test } from "node:test";
import { isImageContentType, safeResultUrl, sameOrigin } from "../src/lib/server/url-guard.ts";
import { readJsonBody } from "../src/lib/server/http.ts";
import { ValidationError } from "../src/lib/server/validate.ts";
import { MAX_REQUEST_BYTES, MAX_UPLOAD_CHARS } from "../src/lib/limits.ts";

test("safeResultUrl accepts http(s) and base64 image data URLs", () => {
  assert.equal(safeResultUrl("https://cdn.example.com/a.png"), "https://cdn.example.com/a.png");
  assert.equal(safeResultUrl("http://127.0.0.1:9000/out.png"), "http://127.0.0.1:9000/out.png");
  assert.ok(safeResultUrl("data:image/png;base64,AAAA"));
  assert.ok(safeResultUrl("data:image/webp;base64,AAAA"));
});

test("safeResultUrl rejects everything else", () => {
  for (const value of [
    "file:///etc/passwd",
    "javascript:alert(1)",
    "data:text/html;base64,PHNjcmlwdD4=",
    "data:image/svg+xml,<svg onload=alert(1)>",
    "ftp://example.com/a.png",
    "//example.com/a.png",
    "",
    null,
    undefined,
    42,
  ]) {
    assert.equal(safeResultUrl(value), null, String(value));
  }
});

test("isImageContentType only accepts image types", () => {
  assert.equal(isImageContentType("image/png"), true);
  assert.equal(isImageContentType("image/jpeg; charset=binary"), true);
  assert.equal(isImageContentType("text/html"), false);
  assert.equal(isImageContentType("application/json"), false);
  assert.equal(isImageContentType(null), false);
  assert.equal(isImageContentType(""), false);
});

test("sameOrigin compares protocol, host and port", () => {
  assert.equal(sameOrigin("http://localhost:8000/status", "http://localhost:8000/infer"), true);
  assert.equal(sameOrigin("http://localhost:9000/status", "http://localhost:8000/infer"), false);
  assert.equal(sameOrigin("https://localhost:8000/status", "http://localhost:8000/infer"), false);
  assert.equal(sameOrigin("http://evil.test/status", "http://localhost:8000/infer"), false);
  assert.equal(sameOrigin("not a url", "http://localhost:8000/infer"), false);
});

function bodyRequest(text: string, headers: Record<string, string> = {}) {
  return new Request("http://localhost/api/upscale", { method: "POST", body: text, headers });
}

test("readJsonBody parses a JSON body", async () => {
  const parsed = await readJsonBody(bodyRequest('{"engine":"faithful"}'));
  assert.deepEqual(parsed, { engine: "faithful" });
});

test("readJsonBody returns null for empty or malformed bodies", async () => {
  assert.equal(await readJsonBody(bodyRequest("")), null);
  assert.equal(await readJsonBody(bodyRequest("{not json")), null);
  assert.equal(await readJsonBody(new Request("http://localhost/api/upscale", { method: "POST" })), null);
});

test("readJsonBody rejects a declared content-length over the cap", async () => {
  const request = bodyRequest("{}", { "content-length": String(MAX_REQUEST_BYTES + 1) });
  await assert.rejects(() => readJsonBody(request), (error: unknown) => {
    assert.ok(error instanceof ValidationError);
    assert.equal(error.status, 413);
    return true;
  });
});

test("readJsonBody rejects a streamed body over the cap", async () => {
  const oversized = "x".repeat(2048);
  await assert.rejects(() => readJsonBody(bodyRequest(oversized), 1024), (error: unknown) => {
    assert.ok(error instanceof ValidationError);
    assert.equal(error.status, 413);
    return true;
  });
});

test("readJsonBody accepts a body exactly at the cap", async () => {
  const payload = JSON.stringify({ pad: "a".repeat(512) });
  const parsed = await readJsonBody(bodyRequest(payload), payload.length);
  assert.equal((parsed as { pad: string }).pad.length, 512);
});

test("the request cap leaves room for a maximum-size upload", () => {
  assert.ok(MAX_REQUEST_BYTES > MAX_UPLOAD_CHARS);
});
