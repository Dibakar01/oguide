// The evidence rule, in code. A claim counts as sourced only if its quote
// is really on the page it cites. Everything here is a pure function.

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

export function norm(s) {
  return String(s)
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&(amp|lt|gt|quot|apos|nbsp);/g, (_, n) => ENTITIES[n])
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/[`*_]/g, "") // markdown marks in pages the agent read as text
    .replace(/\s+/g, " ")
    // Stripping tags leaves "apps </a>." as "apps ."; close that gap on both sides.
    .replace(/ ([.,;:!?)\]])/g, "$1")
    .replace(/([(\[]) /g, "$1")
    .trim();
}

// One pass, no backtracking: a hostile page full of unclosed tags costs the same as a normal one.
export function htmlToText(html) {
  const src = String(html), low = src.toLowerCase();
  let out = "", i = 0;
  while (i < src.length) {
    const lt = src.indexOf("<", i);
    if (lt < 0) { out += src.slice(i); break; }
    out += src.slice(i, lt) + " ";
    const block = ["script", "style", "noscript"].find((t) => low.startsWith(t, lt + 1));
    const close = block ? low.indexOf("</" + block, lt) : lt;
    const gt = close < 0 ? -1 : src.indexOf(">", close);
    if (gt < 0) break; // unclosed: drop the rest
    i = gt + 1;
  }
  return out;
}

// A quote must be at least four words, or it would "verify" against any page.
export function quoteFound(quote, pageText) {
  return foundIn(quote, norm(pageText || ""));
}
function foundIn(quote, normedPage) {
  const q = norm(quote || "");
  return q.split(" ").length >= 4 && normedPage.includes(q);
}

// True for an https URL on a public, named host. Refuses IP addresses, localhost and
// internal names, so a cited "page" can never be a private address.
export function publicHost(u) {
  try {
    const { protocol, hostname, port, username, password } = new URL(u);
    if (protocol !== "https:" || port || username || password) return false;
    if (!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(hostname)) return false; // no IPv4, IPv6 or bare names
    return !/(^|\.)(localhost|local|internal|lan|home|corp|test|invalid|example)$/i.test(hostname);
  } catch {
    return false;
  }
}

export function safeUrl(u) {
  try {
    const url = new URL(u);
    return url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

// Every list item and fact that carries a claim.
export function claimsOf(guide) {
  return [guide.review, guide.wait, ...(guide.steps || []), ...(guide.have_ready || []), ...(guide.catches || []), guide.help].filter(
    (c) => c && typeof c === "object",
  );
}

// pages: Map of url -> array of texts (live page, and the copy the agent read).
// Sets status on each claim: "sourced" | "unverified" | "unknown".
export function applyEvidence(guide, pages) {
  const stats = { sourced: 0, unverified: 0, unknown: 0 };
  const normed = new Map(); // each page is normalised once, however many claims cite it
  const textsOf = (url) => normed.get(url) || normed.set(url, (pages.get(url) || []).map(norm)).get(url);
  for (const c of claimsOf(guide)) {
    c.url = safeUrl(c.url);
    if (!c.url || !c.quote) c.status = "unknown";
    else c.status = textsOf(c.url).some((t) => foundIn(c.quote, t)) ? "sourced" : "unverified";
    stats[c.status]++;
  }
  // Headline facts are shown only when their own quote checked out.
  if (guide.review?.status !== "sourced") guide.review = { ...guide.review, required: "unknown" };
  if (guide.wait?.status !== "sourced") guide.wait = { ...guide.wait, value: null };
  return stats;
}

// How hard, worked out from the checked review answer only. Run after applyEvidence.
// Step count is shown as context, not used: six small sign-in steps are not harder than a review.
export function difficulty(guide) {
  const people = (guide.steps || []).filter((x) => x.who !== "agent").length;
  const review = guide.review?.required;
  const level =
    review === "unknown" || !review ? "Not rated"
    : review === "yes" ? "Hard"
    : review === "depends" || guide.wait?.value ? "Medium" // a checked review wait means some path has a review
    : "Easy";
  const why =
    review === "no" && guide.wait?.value ? "No review to connect, but a review wait is stated."
    : { yes: "Review required.", depends: "Review depends on your app.", no: "No review." }[review] || "Review not confirmed.";
  return { level, reason: `${why} ${people} steps need a person.` };
}

// The list of visitor-made guides shown in the library: newest first, one per app, capped.
export function indexWith(list, entry, max = 60) {
  const rest = (Array.isArray(list) ? list : []).filter((x) => x && x.slug !== entry.slug);
  return [entry, ...rest].slice(0, max);
}
