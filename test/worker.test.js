// Where the app is meant to break, and how. No model call is made in this file:
// every request here is refused before the agent starts.
import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/worker.js";

function env() {
  const kv = new Map();
  return {
    kv,
    GUIDES: { get: async (k) => kv.get(k) ?? null, put: async (k, v) => void kv.set(k, v) },
    ASSETS: { fetch: async () => new Response("page") },
  };
}
const ctx = { waitUntil() {} };
const post = (body, headers = {}) =>
  new Request("https://oguide.test/api/guide", { method: "POST", headers: { "content-type": "application/json", ...headers }, body });
const call = async (req, e = env()) => {
  const res = await worker.fetch(req, e, ctx);
  return { status: res.status, body: res.headers.get("content-type")?.includes("json") ? await res.json() : await res.text() };
};

test("a body that is not JSON is refused", async () => {
  const r = await call(post("app=Shopify"));
  assert.equal(r.status, 400);
  assert.equal(r.body.error, "Send JSON.");
});

test("an empty or one-letter app name is refused", async () => {
  for (const app of ["", " ", "a", null, undefined, 7]) {
    const r = await call(post(JSON.stringify({ app })));
    assert.equal(r.status, 400, `app=${JSON.stringify(app)}`);
  }
});

test("a name made only of markup is refused, since the markup is stripped", async () => {
  const r = await call(post(JSON.stringify({ app: "<<>>\u0000\u0007" })));
  assert.equal(r.status, 400);
});

test("refused requests do not use up the visitor's hourly limit", async () => {
  const e = env();
  await call(post("not json"), e);
  await call(post(JSON.stringify({ app: "" })), e);
  assert.equal(e.kv.size, 0);
});

test("the seventh guide in an hour from one visitor is refused", async () => {
  const e = env();
  const key = `rl:1.2.3.4:${Math.floor(Date.now() / 3600000)}`;
  e.kv.set(key, "6");
  const r = await call(post(JSON.stringify({ app: "Shopify" }), { "cf-connecting-ip": "1.2.3.4" }), e);
  assert.equal(r.status, 429);
  assert.match(r.body.error, /Limit reached/);
  assert.equal(e.kv.get(key), "6");
});

test("one visitor's limit does not block another visitor", async () => {
  const e = env();
  e.kv.set(`rl:1.2.3.4:${Math.floor(Date.now() / 3600000)}`, "6");
  const res = await worker.fetch(post(JSON.stringify({ app: "Shopify" }), { "cf-connecting-ip": "5.6.7.8" }), e, ctx);
  assert.equal(res.status, 200);
  await res.body.cancel();
});

test("a guide id with anything but letters, digits and dashes is refused", async () => {
  // "../x" is not here: the URL parser folds it away before the worker sees it.
  for (const id of ["..%2Fsecret", "a%2Fb", "A_B", "x".repeat(61), "rl:1.2.3.4:1"]) {
    const r = await call(new Request("https://oguide.test/api/guide/" + id));
    assert.ok([400, 404].includes(r.status), id);
    assert.ok(r.body.error, id);
  }
});

test("a guide id cannot read the rate-limit records", async () => {
  const e = env();
  e.kv.set("rl-1", "6");
  e.kv.set("g:known-1", JSON.stringify({ id: "known-1" }));
  assert.equal((await call(new Request("https://oguide.test/api/guide/rl-1"), e)).status, 404);
  assert.equal((await call(new Request("https://oguide.test/api/guide/known-1"), e)).body.id, "known-1");
});

test("an unknown guide id says so", async () => {
  const r = await call(new Request("https://oguide.test/api/guide/nope-000000"));
  assert.equal(r.status, 404);
  assert.equal(r.body.error, "Guide not found.");
});

test("anything else is served as a page, never run as an API call", async () => {
  assert.equal((await call(new Request("https://oguide.test/"))).body, "page");
  assert.equal((await call(new Request("https://oguide.test/api/guide", { method: "DELETE" }))).body, "page");
});

test("a request that is not sent as JSON is refused, so another site cannot post for a visitor", async () => {
  const req = new Request("https://oguide.test/api/guide", { method: "POST", headers: { "content-type": "text/plain" }, body: JSON.stringify({ app: "Shopify" }) });
  const e = env();
  const r = await call(req, e);
  assert.equal(r.status, 400);
  assert.equal(e.kv.size, 0);
});

test("an oversized request is refused", async () => {
  const r = await call(post(JSON.stringify({ app: "Shopify", use: "x".repeat(5000) }), { "content-length": "5100" }));
  assert.equal(r.status, 413);
});

test("all visitors together stop at the daily limit", async () => {
  const e = env();
  e.kv.set(`rl:all:${Math.floor(Date.now() / 86400000)}`, "150");
  const r = await call(post(JSON.stringify({ app: "Shopify" }), { "cf-connecting-ip": "9.9.9.9" }), e);
  assert.equal(r.status, 429);
});

test("a request from another site is refused", async () => {
  const e = env();
  const r = await call(post(JSON.stringify({ app: "Shopify" }), { origin: "https://evil.example" }), e);
  assert.equal(r.status, 403);
  assert.equal(e.kv.size, 0);
});

test("a body of null is refused, not crashed on", async () => {
  const r = await call(post("null"));
  assert.equal(r.status, 400);
});

test("one IPv6 visitor cannot dodge the limit by changing the end of the address", async () => {
  const e = env();
  for (let i = 0; i < 6; i++) e.kv.set(`rl:2001:db8:1:2:${Math.floor(Date.now() / 3600000)}`, "6");
  const r = await call(post(JSON.stringify({ app: "Shopify" }), { "cf-connecting-ip": "2001:db8:1:2:aaaa:bbbb:cccc:dddd" }), e);
  assert.equal(r.status, 429);
});

test("the list of visitor-made guides is served, and is empty when nothing is saved or the record is broken", async () => {
  const e = env();
  const get = () => call(new Request("https://oguide.test/api/guides"), e);
  assert.deepEqual((await get()).body, []);
  e.kv.set("idx", "not json");
  assert.deepEqual((await get()).body, []);
  e.kv.set("idx", JSON.stringify([{ id: "slack-1", slug: "slack", app: "Slack" }]));
  assert.equal((await get()).body[0].id, "slack-1");
});
