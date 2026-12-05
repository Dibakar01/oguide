import test from "node:test";
import assert from "node:assert/strict";
import { applyEvidence, htmlToText, quoteFound, safeUrl, claimsOf, difficulty } from "../src/verify.js";

const page = htmlToText(
  `<html><script>var x="apps must pass review"</script><p>Your app&nbsp;must pass   <b>review</b> before it&rsquo;s listed. It&#39;s required.</p></html>`,
);

test("quote on the page is found across tags, entities and spacing", () => {
  assert.equal(quoteFound("Your app must pass review before", page), true);
});

test("a link or bold tag just before punctuation does not break the match", () => {
  const p = htmlToText("<p>It meets requirements for safe, quality <a href='/x'>apps</a>. Next (see <b>scopes</b>).</p>");
  assert.equal(quoteFound("requirements for safe, quality apps.", p), true);
  assert.equal(quoteFound("quality apps. Next (see scopes).", p), true);
});

test("invented quote is not found", () => {
  assert.equal(quoteFound("Review usually takes five business days", page), false);
});

test("text inside script tags does not count as page text", () => {
  assert.equal(quoteFound("apps must pass review x", page), false);
  assert.equal(htmlToText("<script>secret words here now</script>ok").includes("secret"), false);
});

test("quotes under four words never verify", () => {
  assert.equal(quoteFound("must pass review", page), false);
});

test("only https links survive", () => {
  assert.equal(safeUrl("javascript:alert(1)"), null);
  assert.equal(safeUrl("http://example.com"), null);
  assert.equal(safeUrl("https://example.com/a"), "https://example.com/a");
});

test("a headline fact is hidden unless its own quote checks out", () => {
  const url = "https://example.com/docs";
  const guide = {
    review: { required: "yes", claim: "c", url, quote: "Your app must pass review before" },
    wait: { value: "5 business days", claim: "c", url, quote: "Review usually takes five business days" },
    steps: [{ title: "t", url: null, quote: null }],
  };
  const stats = applyEvidence(guide, new Map([[url, [page]]]));
  assert.equal(guide.review.required, "yes");
  assert.equal(guide.wait.value, null);
  assert.deepEqual(stats, { sourced: 1, unverified: 1, unknown: 1 });
});

test("the help line goes through the same check", () => {
  const help = { claim: "c", url: "https://example.com/docs", quote: "q" };
  assert.equal(claimsOf({ help }).includes(help), true);
  assert.equal(claimsOf({ help: null }).length, 0);
});

test("difficulty comes from the checked review and the person steps", () => {
  const steps = (n) => Array.from({ length: n }, () => ({ who: "human" }));
  assert.equal(difficulty({ review: { required: "yes" }, steps: steps(2) }).level, "Hard");
  assert.equal(difficulty({ review: { required: "depends" }, steps: steps(2) }).level, "Medium");
  assert.equal(difficulty({ review: { required: "no" }, steps: steps(6) }).level, "Easy");
  assert.equal(difficulty({ review: { required: "no" }, steps: [...steps(5), { who: "agent" }] }).level, "Easy");
  assert.equal(difficulty({ review: { required: "unknown" }, steps: steps(1) }).level, "Not rated");
  // Found by a live run on Slack: "no review" next to a checked 10-week review wait must not read as Easy.
  assert.equal(difficulty({ review: { required: "no" }, wait: { value: "up to 10 weeks" }, steps: steps(2) }).level, "Medium");
});

test("only public https hosts are fetched for the quote check", async () => {
  const { publicHost } = await import("../src/verify.js");
  for (const ok of ["https://docs.github.com/en/apps", "https://developers.zoom.us/docs/"]) assert.equal(publicHost(ok), true, ok);
  for (const bad of ["http://docs.github.com/", "https://127.0.0.1/", "https://[::1]/", "https://localhost/", "https://169.254.169.254/latest", "https://intranet/", "https://a.internal/", "https://user:pw@example.org/", "https://example.org:8443/", "file:///etc/passwd", "javascript:alert(1)", "not a url"])
    assert.equal(publicHost(bad), false, bad);
});

test("a hostile page of unclosed tags is stripped quickly", () => {
  const t0 = Date.now();
  const out = htmlToText("real words stay here " + "<script ".repeat(300000) + "<b" + "<".repeat(300000));
  assert.ok(Date.now() - t0 < 1000, `took ${Date.now() - t0} ms`);
  assert.ok(out.includes("real words stay here"));
  assert.equal(htmlToText("a <SCRIPT>x y z</SCRIPT> b <style>p{}</style> c").replace(/\s+/g, " ").trim(), "a b c");
});

test("the visitor-made list keeps one guide per app, newest first, and stays capped", async () => {
  const { indexWith } = await import("../src/verify.js");
  let list = indexWith(null, { id: "slack-1", slug: "slack", app: "Slack" });
  list = indexWith(list, { id: "asana-1", slug: "asana", app: "Asana" });
  list = indexWith(list, { id: "slack-2", slug: "slack", app: "Slack" });
  assert.deepEqual(list.map((x) => x.id), ["slack-2", "asana-1"]);
  for (let i = 0; i < 100; i++) list = indexWith(list, { id: "a-" + i, slug: "a" + i, app: "A" + i });
  assert.equal(list.length, 60);
});
