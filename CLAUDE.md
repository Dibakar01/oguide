# OGuide (folder: oauth-guide, never renamed)

One page: type an app, an agent researches its OAuth app setup, code checks every quote, the guide is shown and saved.

## The one rule
Nothing is shown as fact unless its quote was found on the page it cites. `src/verify.js` enforces this. Never loosen it to make a guide look fuller, and never hand-edit a file in `public/guides/`. Regenerate through the app instead.

## Shape
- `src/worker.js`: Cloudflare Worker. `POST /api/guide` streams progress then the guide. `GET /api/guide/:id` reads a saved one from KV.
- `src/verify.js`: pure functions for the quote check. Tests in `test/`.
- `public/index.html`: the whole UI, four screens (Start, Library, Working, Guide). Renders with text nodes only. The Guide screen must fit one view at 375 x 812 with no page scroll.
- `public/guides/`: the ready guides, `index.json`, and `tested.json` (steps done in a real setup attempt).
- Difficulty is computed in `src/verify.js` from the checked review answer and stored with the guide.

## Boundaries
- Model is `claude-haiku-5-5`, chosen by test. Ask before changing it.
- No new dependency, no deploy, no commit without a yes.
- No key or token in the repo. Local key goes in `.dev.vars`.
- Cited URLs and model output are untrusted. Keep `publicHost`, the size cap, the origin check and the limits in `src/worker.js`.

## Checks
`npm test` after changes. Then load a ready guide and generate one new guide in the browser.
