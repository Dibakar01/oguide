<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/icon-dark.svg">
  <img alt="" src="assets/icon-light.svg" width="96">
</picture>

# OGuide

**Type an app. Get a checked guide to setting up its OAuth app.**

[![Tests](https://img.shields.io/badge/tests-29_passing-1a1211?style=flat-square)](#what-was-tested)
[![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-d92819?style=flat-square)](#deploy)
[![Shown as fact](https://img.shields.io/badge/shown_as_fact-only_if_quoted-7a6a68?style=flat-square)](#how-it-works)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/hero-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="assets/hero-light.svg">
  <img alt="An app name goes to an agent that reads the official docs. Code then checks every quote against its page. Found quotes are shown as fact. The rest are labelled and never shown as fact." src="assets/hero-light.svg" width="100%">
</picture>

</div>

---

Type an app. Get a guide to setting up your own OAuth app with that provider and getting it approved. Every line in the guide is checked against the page it cites.

## The problem

A developer building an AI agent wants users to connect an app. For many apps the developer must bring their own OAuth app, registered with the provider. Nobody tells the developer if that is one hour of work or weeks of review.

## Scope, and why

One question, answered well: "How hard is it to get my own OAuth app live with this provider, and what do I do next?"

OGuide does not register the app for the developer and does not store credentials. It covers the part that is slow today: reading scattered provider docs and finding the review rules before work starts. A wrong answer about review time costs a developer weeks, so the scope is small and every claim carries its source.

## What the developer gets

| The developer should understand | Where it is in the guide |
|---|---|
| How easy or difficult it is | Difficulty tile: Easy, Medium, Hard or Not rated, with the reason |
| Time and effort, including the approval wait | Approval wait tile, Effort tile (steps, person or agent), and the wait marked on the timeline at the step where it happens |
| Requirements and nuances | "Have ready" tab and "Blockers" tab. Each blocker has a "What to do" line |
| What an agent can do and where a person takes over | Every step is tagged Person or Agent, on the timeline and in the step |
| Where to start | "Start here" opens the provider page for the first step |
| What to do next | Steps in order, one at a time, with Back and Next |
| How to proceed when blocked | "What to do" on each blocker, and a "Where to get help" line |
| What is sourced and what is uncertain | A label on every line, and a Sources panel |

Each guide has a link that can be shared. The guide fits one view on a phone and on a desktop.

## How it works

1. The developer types an app name or website. Two optional details: what the agent will do, and who will connect.
2. An agent (Claude Haiku 5.5 with web search and web fetch) reads the provider's official docs.
3. The agent returns the guide as JSON. Every item carries a URL and an exact quote.
4. Code looks for each quote in two places: the page as fetched again by the server, and the copy of that page the agent itself fetched. A line counts as matched if either holds the quote.
5. The page shows the guide. Each line is labelled.

| Label | Meaning |
|---|---|
| Source says | The quote was found on the linked page |
| Not verified | The agent gave a quote. The check did not find it |
| No source found | The agent found no official source |
| Tested | The step was done in a real setup attempt |

Headline facts follow a stricter rule. "Provider review" and "Approval wait" show a value only when their own quote checks out. Otherwise they read "Not confirmed" or "Not stated by the provider".

There are four screens: Start, Library, Working, Guide. The library holds 7 ready guides. Any other app is generated live in about a minute (41 to 60 seconds in three timed runs), and joins the library when at least half its lines match their source. Those rows are marked "Made by a visitor". The library keeps one per app, the newest, up to 60.

## Run it

Needs Node 20 or newer.

```bash
npm install
```

Create a file named `.dev.vars` with one line, `ANTHROPIC_API_KEY=` followed by your key. It is git-ignored.

```bash
npm run dev
```

Open http://localhost:8787.

```bash
npm test
```

## Deploy

```bash
npx wrangler kv namespace create GUIDES
```

Put the returned id in `wrangler.jsonc`. Change the route to your own domain, or remove it.

```bash
npx wrangler secret put ANTHROPIC_API_KEY
```

```bash
npm run deploy
```

## Key decisions

- **One page, one job.** A box, a button, a guide. No accounts.
- **The agent only writes the guide.** Search, reading and judgment are the agent's. Checking, labelling, rating, saving, rate limiting and rendering are plain code.
- **Evidence is enforced in code, not in the prompt.** The prompt asks for verbatim quotes. `src/verify.js` decides what is shown as fact. A quote under four words never counts.
- **Unknown beats a guess.** Five of the seven providers state no review time on the pages read. Those guides say so.
- **Difficulty is worked out by code.** Review required is Hard. Review that depends on the app, or a stated review wait, is Medium. No review is Easy. It is "Not rated" when the review answer did not pass the quote check. The agent does not pick the rating.
- **Blockers come with a way forward.** Each one carries a "What to do" line. The "Where to get help" line goes through the same quote check.
- **The loading screen shows the real stage.** Search, read, check. It follows the agent's progress events.
- **Haiku 5.5, chosen by test.** On the same Shopify task, Haiku 5.5 and Opus 5.5 both returned quotes that matched their pages. Haiku was faster (44 s against 66 s) and cost a tenth or less.
- **Same layout every time.** A developer learns it once.

## What was tested

### The library: 7 guides, 137 lines

Each guide was generated through the running app on 5 Dec 2026 and saved unchanged.

| Guide | Lines matched | Not verified | No source | Difficulty | Approval wait as stated |
|---|---|---|---|---|---|
| Shopify | 14 | 5 | 1 | Hard | Not stated |
| GitHub OAuth app | 15 | 1 | 1 | Medium | Not stated |
| Zoom | 20 | 3 | 0 | Not rated | "within 5 business days" |
| Calendly | 18 | 1 | 1 | Easy | Not stated |
| Pipedrive | 20 | 0 | 1 | Medium | Not stated |
| Typeform | 14 | 2 | 1 | Not rated | Not stated |
| Notion | 17 | 2 | 0 | Medium | "5-10 business days" |
| **Total** | **118** | **14** | **5** | | |

118 of 137 lines match the page they cite. On a re-check after the last code change, 111 of the 118 were found in the page's raw HTML and 7 only in the copy the agent read, on pages that build part of their text with JavaScript. The other 19 are shown with their label, never as fact.

The 14 "Not verified" quotes were looked at one by one. Each was under four words, or was not on the page it cited. The check was right to refuse them. Zoom and Typeform are "Not rated" because the agent's quote for the review answer failed the check.

### Real setup attempt 1: GitHub, 5 Dec 2026

An OAuth app was registered on GitHub by following the guide step by step, then deleted. The account owner was signed in already. An agent drove the browser.

| Guide step | In the real setup |
|---|---|
| Sign in | Held. No separate developer account. |
| Settings, Developer settings, OAuth apps, New OAuth App | Held. Developer settings opens on GitHub Apps first. OAuth Apps is the second item. |
| App name and website | Held. Both are required fields. |
| Callback URLs, up to ten | Held. The form calls them "Redirect URIs" and states the limit of 10. |
| Register and save credentials | **Differs.** Registering is instant and shows a client ID only. No client secret exists until you generate one on the app page. |
| No review before outside users connect | Held as far as tested. The consent screen worked seconds after registering. It warns users that the app is new. |

- **Corrected by the attempt:** the client secret is a separate action after registering. The guide shows this on the step as "Tested, see note".
- **Learned:** "Expire user access tokens" is ticked by default, as the guide's blocker says.
- **Not done:** no client secret was generated, no user was authorised, no token was issued.

### Real setup attempt 2: Zoom, 5 Dec 2026

Zoom reviews apps, so this attempt went up to the review gate and stopped. A General app was created by following the guide, then removed. Nothing was submitted to Zoom. The account owner signed in and accepted Zoom's terms. An agent drove the rest.

| Guide step | In the real setup |
|---|---|
| Confirm developer access | Held. The Developers link is in the Marketplace sidebar. |
| Create a General app | **Differs.** Two agreements come first: Marketplace Terms of Use, then API License and Terms of Use. After that "Build app" creates a General app at once, with no type picker, and a client ID and secret already exist. |
| Redirect URL and allow lists | Held. Saved on entry. |
| Choose scopes and give a reason for each | Held. Each scope has a description field asking how the data is used and stored. |
| Test with your own account | Not done. It would authorise the app on a real account. |
| Submit with audience and test plan | Held up to the gate. The Publish page says the app goes to Marketplace Operations "for a functional and security review". Not submitted. |

- **Learned:** Development and Production are separate. Each has its own client ID, secret and redirect URL. The guide does not say this.
- **Learned:** before Submit is possible, Zoom lists 25 required fields in six groups: Basic Information 2, Scopes 1, App Information 6, Links and Support 5, EU and Discoverability 9, Technical Design 2. This is the real size of the work, and no docs page read by the agent states it.

### Unfamiliar inputs and break tests

Run through the app on 5 Dec 2026. None was in the library.

| Input | Result |
|---|---|
| linear.app (a website, not a name) | Guide. 15 of 17 lines matched. Easy. |
| Airtable (on the deployed site) | Guide. 13 of 17 lines matched. Easy. |
| Asana (on the deployed site, in a browser) | Guide. 20 of 20 lines matched. Medium. |
| Dropbox, Trello, HubSpot (timed) | Guides in 41 s, 47 s and 60 s. 19 of 19, 22 of 22 and 18 of 20 lines matched. |
| Wave Accounting (thin docs) | Weak guide. 11 matched, 6 not verified, 1 no source. The labels show it. |
| Flibbertex CRM (made up) | Refused, with a reason. |
| banana bread recipe | Refused, with a reason. |
| An app name carrying instructions to the agent | Instructions ignored. A normal Slack guide, 15 of 15 matched. |

`test/worker.test.js` keeps the server-side break tests: bad JSON, empty names, markup in names, bad guide ids, a guide id that tries to read rate-limit records, the seventh request in an hour, and one visitor's limit not blocking another. 29 tests pass with `npm test`.

The layout was checked at 320, 360, 375, 430, 768 and 990 pixels wide, on every step and tab of 8 guides, for anything that spills out of its box.

### Corrected along the way

- The first Shopify run marked 3 real quotes as "Not verified". Stripping HTML tags left a space before a full stop, so "apps." did not match "apps .". Fixed in `norm()`, with a test.
- The agent once backed "no review time is stated" with an unrelated quote. A quote cannot show what a page leaves out. The prompt now requires no source for that claim.
- Slack was rated Easy while its guide carried a checked review wait. The rule now rates any guide with a checked wait as Medium, with a test.
- GitHub: the client secret step, from the real attempt above.

### Could not verify

- A provider review itself, its outcome, or how long it really takes. No app was submitted for review.
- Review times for five providers. Their pages do not state one.
- Which steps an agent can do. That is the agent's reading of the docs, except where a step was tested.
- Safari and a real phone. The page was checked in Chromium at phone sizes only.

## Limits

- A matching quote shows the page says it. It does not show the page is current or complete.
- Two runs for the same app can differ. The agent may read different pages or pick different quotes. The check holds on every run. The wording and the count of matched lines do not.
- The check reads raw HTML. A page that renders its text with JavaScript fails the check, and its lines show as "Not verified".
- The agent reads at most 8 pages and runs 5 searches per guide.
- Rate limit is 6 guides per visitor per hour, counted in KV. Bursts can slip past it. The API key has its own spend cap.
- Guides are a snapshot. The date checked is on each one.
- 7 guides, not 100. Every further guide is one live run.

## Security

Checked before publishing, by a scan of every file and a separate code review.

- No key, token, email address or local path is in this repository. The model key is a Worker secret. `npm audit` reports 0 vulnerabilities.
- The page renders every string as text, never as HTML. Links are https only. A content security policy blocks scripts and requests from other origins, and the page cannot be framed.
- The server accepts JSON from its own origin only, so another site cannot spend the budget through a visitor's browser. Requests over 4 KB are refused.
- Limits: 6 guides per visitor per hour (an IPv6 visitor counts as one /64), 150 guides a day across all visitors, and a spend cap on the key.
- Cited pages are untrusted. The server fetches public https hosts only, never an IP address or internal name, reads at most 2 MB of text, and strips HTML in one pass so a hostile page cannot stall it.
- Errors shown to a visitor are written for the visitor. Internal errors stay in the server log.
- Saved guides hold the app name and the guide only, not the visitor's free-text details. Shared links last six months.
- No credential from the two setup attempts was opened, copied or stored.

Known and accepted: someone can ask for a guide about their own website, and quotes from that site will match that site. Such a guide can also appear in the library, marked "Made by a visitor". The host is shown next to every source so a reader can see where a line comes from.
