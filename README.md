# Ek Jaisa: group try-on for outfits bought in multiples

**Status:** the app described below is built. It has been tested against a mock of the Clothsy API, not yet with a real key.

- [Set it up, test it, deploy it](docs/SETUP.md)
- [Decisions the brief left open](docs/DECISIONS.md)
- [Submission text, video script and credit plan](docs/SUBMISSION.md)
- [Garment image licences](catalogue/LICENCES.md)

| Where | What |
| --- | --- |
| `lib/engine/` | The queue and the worker: claims, idempotency keys, retries, recovery, replay |
| `lib/clothsy.ts` | The only door to the API: rate limits, the spending switch, the `api_call` log |
| `lib/ledger.ts` | Reserve, spend, refund |
| `lib/cutout.ts`, `components/together.tsx` | The group picture: cutting people out, standing them together |
| `lib/mix.ts` | The fewest designs that nobody said no to |
| `lib/colour.ts` | Notices a preview that lost the garment's colour |
| `lib/groups.ts`, `lib/consent.ts` | Roster, links, consent, photos, deletion |
| `db/migrations/` | The schema and the rules it enforces |
| `app/`, `components/` | The screens |
| `tests/` | Engine, privacy, group picture and mix tests, with the mock API |

The rest of this file is the original build brief.

This document is the build context for a submission to HackTheFashion Global '26. It is written to be handed to a coding agent as the single source of truth, so that the agent can build without coming back with questions. It describes the problem, the users, the feature surface, what the Clothsy AI try-on API can and cannot do, the data model, the stack, the build order for five days, the demo script, and the parts that are genuinely hard.

Read section 12 first if you only have five minutes. It lists the competition rules that constrain the build. Read section 13 second. It lists the assumptions this document could not verify.

## 1. What is being built, in one paragraph

A group fitting room. One person is buying the same outfit for six people: a family at a wedding, a sangeet performance, a college team, a bridal party. She picks two or three designs, sends one link to the group, each member sends one photo, and the app renders every member in every design through the Clothsy try-on API. The result is a board: six people, three designs, every cell an AI-generated preview of a real person in the real garment. She picks the design that works for the whole group, and the board becomes the order sheet she sends to the boutique, with each member's size and photo attached.

The promise is narrow and testable: the person paying for six outfits can see all six bodies in the outfit before the money is spent, without asking anyone to come to a shop. If the board does not change which design she picks, the product has failed.

## 2. Who this is for

### 2.1 The organizer

She is the buyer. She is usually the mother, aunt, elder sister or the person in the family who organizes things. For a team or a company it is the person who handles uniforms, jerseys or event kits. She is deciding for other people's bodies, and she carries the blame if it looks wrong.

What she needs: a shortlist she can judge, a way to collect photos without a hundred phone calls, a cost she can see before she spends, and one artifact she can put in the family WhatsApp group so the decision is shared and not hers alone. She does not want a styling app. She wants to stop guessing.

### 2.2 The member

She is the wearer. She is often not the person shopping, may be in another city, and has no interest in installing anything. She will open a link once, on a phone, and expects it to take under a minute. She cares that her photo is not public and is not kept longer than needed.

What she needs: one link, one consent screen that is readable, one photo upload, and no account. If it asks her to sign up, she will not do it, and the board never fills.

### 2.3 The boutique or tailor

The shop making or selling the outfits. Today it receives a design screenshot, a list of sizes typed into WhatsApp, and a set of measurements taken by someone at home. It has no idea what the customer thought she was buying.

What it needs: the order with the chosen design, per member size, and the preview that was approved, so that a later argument about "this is not what I asked for" has a record.

### 2.4 Who this is not for

Not a single shopper trying one item on. That product exists many times over and the field is crowded (Zara, ASOS, Walmart, H&M, Google Shopping, Doji, and dozens of small apps). Ek Jaisa only makes sense when the unit of purchase is a group, because that is the case where the decision maker cannot see the bodies she is deciding for.

## 3. What happens today, and where it breaks

### 3.1 The design is chosen from a photo of one body

The organizer sees the outfit on a model, or on a mannequin, or in a boutique window. She has no idea how it sits on a short person, a heavy person, a person with broad shoulders, or a person who will be standing in a group photograph next to someone in the same outfit. The whole point of matching outfits is that they are seen together, and the only thing nobody can check is how they look together.

### 3.2 Photos and sizes arrive over WhatsApp, one at a time

The organizer asks six people for their size. Four reply. Two reply with a different size than last time. Nobody sends a photo, because nobody thinks to, and asking for a full length photo of your cousin has no obvious purpose. The information needed to answer the actual question is not collected, because collecting it has never been possible.

### 3.3 The purchase is usually not returnable

Group outfits are bought in one design in six sizes, or stitched to order. Either way the shop does not take back five of six. If the design fails on two people, the money is spent and the photographs are still taken.

### 3.4 The decision is social, and the tooling is not

The real decision happens in a family group chat: screenshots, opinions, a cousin who says the colour is wrong. Nothing in that thread is a picture of the actual people in the actual outfit. The decision is made on taste and on the model photo, which is exactly the input that does not transfer.

### 3.5 The shop and the buyer end up with different ideas of what was agreed

The shop has a screenshot and a size list. The buyer has a memory of a conversation. When the outfits arrive and one does not match the expectation, there is no artifact either side can point to. A preview that both sides saw, attached to the order, would settle it.

### 3.6 Why this is a product and not a feature

A single try-on button on a product page is a feature of the store. A group board is a workflow: invite, collect, render many combinations, compare, decide, hand off. It has state, it has people who are not the buyer, it has cost per render, and it produces an artifact. That is the shape of something a store or a boutique would pay for, and it is the shape that a two minute video can show without explanation.

## 4. What the Clothsy AI try-on API can and cannot do, as of December 2026

This section decides the architecture. It is a reading of the vendor's own documentation at clothsyai.fabricvton.com/docs/api, checked on 25 December 2026. Treat it as a snapshot of a young product: re-read the docs before building on any line here, and expect limits to move.

### 4.1 The shape of the service

One operation, done well: you give it a photo of a person and an image of one garment, and it returns an image of that person wearing that garment. There is nothing else. No catalogue, no sizes, no measurements, no video, no multi item outfit call, no batch endpoint, no webhook.

| Item | Value |
| --- | --- |
| Base URL | `https://api.clothsyai.fabricvton.com/api/v1` |
| Auth | `Authorization: Bearer clothsy_live_...` on every request |
| Create | `POST /tryons`, returns an id immediately, you poll |
| Create (sync) | `POST /tryons/sync`, holds the request about 45 seconds, then 202 if not done |
| Read | `GET /tryons/{id}` every 2 to 3 seconds until `success` or `failed` |
| Upload | `POST /images`, free, returns an `img_...` id valid 24 hours |
| Account | `GET /account`, returns remaining credits, free to call |

### 4.2 Cost and credits, which is the real constraint on this project

One credit per finished try-on. A failed try-on is refunded automatically. Sending the same `Idempotency-Key` again returns the original try-on and never charges twice. A new account starts with 20 free credits, once. More credits are bought by emailing support@fabricvton.com; there is no self-serve purchase page. API try-ons draw on the account's credits, not on the monthly allowance of any Shopify or WooCommerce store connected to the same account.

Two consequences that shape this build. First, the hackathon's own allocation of complimentary credits is closed: the Devpost page and the official rules both say applications for hackathon API credits are closed, and registration no longer implies credits. So the budget is 20 free credits plus whatever a support email produces, and the build must assume 20. Second, credits are money: 18 renders for a six person, three design board is a spend, and the product must show that spend before it happens and account for it afterwards.

### 4.3 Rate limits, and what they do to a group render

| Limit | Value |
| --- | --- |
| Try-on starts | 12 per minute per account, shared by async and sync |
| Polls | 30 per minute per try-on, 600 per minute per account |
| Uploads | 30 per minute per account |
| Image size | 4 MB, JPEG or PNG |
| Uploaded image id life | 24 hours |
| Result URL life | 24 hours |
| Sync wait | about 45 seconds, then 202 and you poll |

A group board is N members times M designs calls. Six members and three designs is 18 calls, which at 12 starts a minute cannot begin faster than about 90 seconds, before counting the roughly 30 seconds each render takes. The board is therefore not instant, and the interface has to be built for a queue that fills in cell by cell, not for a spinner that resolves once. That is a design decision, not an implementation detail.

The docs are internally inconsistent on the sync wait: the introduction says about 55 seconds, the errors page and the sync endpoint page say about 45. Build to 45, set the HTTP client timeout to at least 70 seconds, and handle 202 as "poll from here".

### 4.4 What the inputs must be

- The person photo must show exactly one adult, clearly, ideally full length and facing the camera. The API rejects otherwise with `PERSON_PHOTO_REJECTED` or `IMAGE_REJECTED`.
- One garment per garment image works best. Layered ethnic wear, an outfit photographed on a model, or a busy background is the risk case. The API can answer `GARMENT_REJECTED`, which means this item is not available for try-on and the button should be hidden for it.
- `consent: true` is mandatory on every create call. By sending it you assert the person in the photo is an adult who agreed to the photo being used, and that you have the rights to both images.
- `title` is optional, up to 120 characters, and it changes the result: a title like "cropped denim jacket" tells the engine what kind of garment it is placing. For Ek Jaisa, the design name is the title, and it should be a plain garment noun, not a marketing name.
- An `Idempotency-Key` of 8 to 128 characters, letters, digits, underscore or hyphen, is required on every create. Use one key per (member, design) pair, generated once and stored, so a retry after a timeout never costs a second credit.

### 4.5 What comes out, and what you must do with it

`resultUrl` is a public image URL, no key needed, valid for 24 hours. Nothing keeps it longer. If the board is to survive the judging period, the bytes have to be copied to your own storage within the 24 hours, exactly as downloaded.

Every result image carries an XMP metadata label saying it was made with AI, and the label cannot be switched off. There is no option for a visible watermark or badge on the image itself, and re-encoding or resizing can strip the metadata. So the application must show a visible caption such as "AI-generated try-on" next to every image, and say the same in the alt text. This is not optional politeness: the rules require honest handling of AI output, and the vendor's own guide says to do it.

### 4.6 The parts that will bite

- No size or measurement output of any kind. The product cannot tell anyone what size to order. It shows drape and colour on a real body, and that is all it shows. Any claim beyond that is a lie the judge can check.
- No confidence score. A render that is badly wrong comes back as `success` with a plausible looking image. The product cannot know, and must not pretend to.
- No webhooks. Polling is the only way to learn a result.
- One active API key per account, shown once, and it must never reach a browser or a public repo. The Devpost rules say the same thing from their side.
- Uploaded photos are deleted at the latest 35 days after upload, and an image id cannot be revived. If the product needs the photo later, it stores its own copy, with its own retention rule and its own consent record.
- The API key draws on the account, so a leaked key spends real credits. Server side only, and rotate it if it ever lands in a commit.

### 4.7 The honest summary

Clothsy gives you one reliable verb: person plus garment in, image out, about 30 seconds, one credit, twelve a minute. Everything else in Ek Jaisa is work you do yourself: the group, the invites, the consent, the queue, the storage, the board, the order sheet, the budget. That is good news for this competition, because the rubric is 25 percent technological implementation and the technology here is the part around the API that the API does not do.

## 5. The feature surface

Grouped by what the organizer does, not by what the software is called. Each group lists the minimum that makes it useful and the trap that makes it fail.

### 5.1 The group and the roster

A group has a name ("Ananya's sangeet, 6 people"), a date, an organizer, and a roster. Each member row carries a display name, an optional phone number, a state (invited, photo received, rendering, ready, failed), and nothing else about her body. No measurements are collected, because the product has no use for them and collecting them makes the consent problem worse.

The minimum: create a group, add members by name, get one link per member and one link for the whole group. Trap: the roster is the only place where a real person is identified, so it is also the only place where a mistake becomes a privacy problem. Deleting a member must delete her photo and her renders, not just hide the row.

### 5.2 The member link, the consent and the photo

Each member gets a single-use or time limited token link. It opens a page with four things: what this is, what will happen to her photo, a consent checkbox with the exact wording, and a file input. One tap to upload, one screen to confirm, done. No account, no password, no app.

The photo is resized to about 1600 pixels on the long side and re-encoded to JPEG in the browser before it leaves the phone. That keeps it under the 4 MB limit and drops camera metadata including GPS. The server uploads it to Clothsy once, keeps the returned image id for 24 hours, and stores its own copy only if the organizer's board needs it later.

The minimum: link, consent, upload, confirm. Trap: consent is per person and per photo, and the API's `consent: true` flag is the organizer's assertion, not the member's. The member's own checkbox has to be recorded with a timestamp, the wording she saw, and the IP or user agent, because that record is the only thing standing between a demo and a privacy complaint. A group link that anyone can forward is not acceptable for photos of people who did not choose to be in the group; use per member tokens with an expiry.

### 5.3 Designs

A design is one garment image plus a plain noun title plus a price and a fabric note. The organizer picks two or three from a catalogue that the app ships with, or uploads her own garment photo.

The minimum: a seeded catalogue of eight to twelve designs with clean, single garment images, each with a documented licence. Trap: garment images decide whether this product works at all. A flat lay on white, one item, no model, no hanger shadow, is the good case. An on-model photo, a layered lehenga with a dupatta, or a busy background is the case that comes back wrong or comes back `GARMENT_REJECTED`. The catalogue has to be chosen by testing, not by taste, and the app has to hide the try-on button for a design the API has refused rather than retrying forever.

### 5.4 The render engine

This is the core. A render is one (member, design) pair. Creating one costs a credit and takes about 30 seconds. The engine does five things:

1. Reserves a credit in a ledger before it queues anything, and refuses to queue if the group's budget would be exceeded.
2. Queues pairs in an order the organizer can predict (member by member, or design by design) and drains the queue at no more than 12 starts a minute.
3. Creates each try-on with a stored, deterministic `Idempotency-Key` so a retry after a timeout cannot double charge.
4. Polls every 2 to 3 seconds, writes the status to the database, and on success downloads the result bytes to its own storage immediately, because the URL dies in 24 hours.
5. Records every failure with its API code, refunds the reserved credit for a failed try-on, and exposes one retry action per failed cell.

The minimum: a queue that survives a page refresh, a visible credit count, and per cell status. Trap: the queue is where a hackathon build quietly breaks. An in-process timer dies on redeploy and leaves rows stuck in `pending` forever; a naive retry loop spends credits twice; a poll loop that ignores the per-try-on poll limit gets `429` and then reports a false failure. Write the queue against the database, with a `claimed_at` and a stale claim recovery, even if the worker itself is a simple loop.

### 5.5 The board

The board is the product. Rows are members, columns are designs, cells are previews. It fills in as renders land. Every cell carries the "AI-generated try-on" caption, a small mark for a failed render, and a tap to see the full image.

Above the board: the group name, the number of members with photos, the credit spend so far and the projected spend, and one primary action, "choose this design". Choosing a design highlights its column and dims the others.

The minimum: a grid that reads at a glance on a phone, a visible difference between "not rendered yet", "rendering", "failed" and "done", and one decision. Trap: renders come back at different crops and scales, so a raw grid looks broken. Normalise every result into a fixed aspect box with `object-fit: cover` and a consistent background, or the board reads as a collage of mistakes.

### 5.6 The order sheet

When the organizer chooses a design, the app produces one artifact: the chosen design, the roster with sizes, the previews, the date, and the group name, as a single page she can download as a PDF or send as a link. A second, shop-facing version omits phone numbers and shows only what the boutique needs.

The minimum: one page, printable, shareable, with the previews on it. Trap: this artifact is the reason the product has value beyond a preview, so it must look like a document a shop would keep, not a screenshot of an app.

### 5.7 Limits, health and admin

One screen for the operator: credits remaining from `GET /account`, renders started in the last minute, failures by API code, and the queue depth. A hard switch that stops all spending. A demo mode that replays stored result bytes instead of calling the API, so the video can be shot more than once without burning credits.

Trap: without the hard switch, a bug in a retry loop can empty 20 credits in two minutes, and the demo is dead with no way to buy more without an email.

### 5.8 Deliberately out of scope

- Size recommendation. The API gives no measurements and any inference from an image would be a guess dressed as advice.
- Fit guarantee. The preview shows drape and colour on a body. It does not show how a specific size will fit.
- Payment. The order sheet is a document, not a checkout. Money is the boutique's problem in this build.
- Real catalogue integration. Shopify or WooCommerce catalogue sync is a good second week feature and a bad first week distraction.
- Video or 3D. The API returns still images.

## 6. The data model

Postgres. The schema exists to settle four arguments: who agreed to what, what was spent, what the API actually returned, and what the organizer decided. Everything else is presentation.

### 6.1 Core entities

```
organizer(id, email, name, created_at)

group(id, organizer_id, name, event_date, status, created_at)
  status: draft | collecting | rendering | decided | ordered | archived

member(id, group_id, display_name, phone, size_label, state, created_at, deleted_at)
  state: invited | consented | photo_ready | rendering | ready | failed | removed
  size_label is free text typed by the organizer. It is not derived from anything.

invite_token(id, member_id, token_hash, expires_at, used_at, revoked_at)
  One live token per member. The token is stored hashed, never in clear.

consent_event(id, member_id, version, wording, accepted_at, ip, user_agent)
  version points at the exact consent text shown. Never edit a version; add a new one.

photo(id, member_id, storage_key, width, height, bytes, sha256, exif_stripped, created_at, delete_after)
  The app's own copy. delete_after is set to 35 days from upload at most, and may be shorter.

clothsy_image(id, photo_id, clothsy_image_id, uploaded_at, expires_at)
  The img_... id from POST /images. expires_at is 24 hours after upload. Never reuse after expiry.

design(id, name, title_for_api, price_inr, fabric_note, garment_storage_key, licence_source, status)
  status: ready | rejected_by_api | retired
  title_for_api is a plain garment noun, max 120 characters, and is what gets sent as `title`.

render(id, group_id, member_id, design_id, idempotency_key, status, clothsy_tryon_id,
       result_storage_key, error_code, error_message, credits_reserved, credits_spent,
       queued_at, started_at, finished_at, attempts)
  status: queued | starting | polling | success | failed | cancelled
  Unique on (member_id, design_id, attempt_epoch) so a deliberate re-render is a new epoch.

decision(id, group_id, design_id, decided_by, decided_at, note)

order_sheet(id, group_id, decision_id, version, pdf_storage_key, public_token_hash, created_at)

credit_ledger(id, group_id, render_id, delta, reason, balance_after, created_at)
  reason: reserve | spend | refund | manual_topup | adjustment

api_call(id, render_id, endpoint, http_status, code, latency_ms, created_at)
  Every call to Clothsy, including uploads and account checks. This table is how the demo proves
  the integration is real, and how a failure is diagnosed without guessing.

queue_claim(id, render_id, worker_id, claimed_at, heartbeat_at)
  A row per in-flight render. Stale claims are recovered by comparing heartbeat_at.
```

### 6.2 Rules the schema must enforce

1. No render without a consent event for that member, and no consent event without a stored consent version.
2. No render without a reserved credit in the ledger. The sum of reservations minus spends minus refunds must never exceed the configured budget for the group or the account.
3. One render per (member, design) per epoch. The `idempotency_key` is generated once and stored; retries reuse it.
4. A render in `success` must have `result_storage_key` set before it can be shown on the board. If the download failed, the render is `failed` with `error_code = RESULT_COPY_FAILED`, because a result that exists only at Clothsy dies in 24 hours and would break the board during judging.
5. Deleting a member deletes her photos, her Clothsy image ids, her renders and her storage objects, and keeps the consent event as a tombstone with the member id, because the record that consent existed is itself a compliance artifact.
6. Credits are integers. Never floats, never computed from a price.

### 6.3 Identifiers and matching

The member is the unit, not the person: the same person in two groups is two members, because consent, deletion and photo retention are per group. The Clothsy `img_...` id is opaque, up to 600 characters, and belongs to one account, so it is stored as text and never parsed. The try-on id is a UUID and is stored as text for the same reason. `resultUrl` is never stored as the source of truth for display; the stored copy is.

## 7. The stack

Chosen for one person building in five days, and for a judge who will open the link on a laptop during judging and expect it to work.

| Layer | Choice | Why |
| --- | --- | --- |
| App | Next.js 15, App Router, TypeScript | One codebase for the organizer UI, the member link and the API routes. Server actions cover most mutations. |
| Runtime | Node 20 on Render, single web service | A long running process can host the queue worker. Vercel serverless cannot. |
| Database | Postgres on Neon | Free tier, branching, and SQL that can express the ledger and the queue claims. |
| Queue | A table, drained by a loop in the same process | No extra service, no extra failure mode. Claims and heartbeats are in the database so a redeploy recovers. |
| Storage | Cloudflare R2 or Supabase Storage | Result bytes have to live somewhere the app controls for longer than 24 hours. |
| UI | Tailwind plus a small set of shadcn components | Speed. The board is the only screen that needs real design attention. |
| Clothsy | `clothsy-ai` SDK, or plain `fetch` | The SDK handles retries, backoff, `Retry-After` and idempotency. Use it unless a specific behaviour needs to be explicit. |
| Images | Browser side resize to 1600 px JPEG before upload | Under the 4 MB limit, strips EXIF, and keeps the phone out of the upload path. |
| Order sheet | A server rendered page with a print stylesheet, saved as PDF | One page, no PDF library, and it prints correctly from any browser. |
| Deploy | Render for the app, Neon for the database, R2 for assets | All free tier, all reachable in an evening. |

Two honest notes on the stack. First, the in-process worker is a compromise: a deploy or a crash mid render leaves a claimed row behind, which is why `claimed_at` and `heartbeat_at` exist and why the recovery sweep runs on boot. Second, if the app is deployed on a platform that sleeps the process, the queue stops when the process sleeps, so either keep it awake or use a paid instance for the judging period. The rules require the project to stay accessible through judging, so a sleeping free instance is a real risk to the submission, not a theoretical one.

### 7.1 Environment and secrets

```
CLOTHSY_API_KEY=clothsy_live_...        # server only, never in the client bundle, never in git
DATABASE_URL=postgres://...
R2_ACCOUNT_ID=...  R2_ACCESS_KEY_ID=...  R2_SECRET_ACCESS_KEY=...  R2_BUCKET=...
APP_BASE_URL=https://...
CREDIT_BUDGET=20
QUEUE_MAX_STARTS_PER_MINUTE=12
```

`.env.example` ships with the repo and contains placeholders only. `.gitignore` covers `.env`, `.env.local`, `node_modules`, `.next`, and any `*.result.jpg` captured during testing. If the key ever lands in a commit, rotate it in the Clothsy platform before doing anything else.

## 8. Build order

Sequenced so that the riskiest assumption is tested on day one, and so that every day ends with something that can be filmed.

### Day 1: prove the API works on the garments and the bodies this product needs

Not a single line of UI. One script, one photo of a real adult who has agreed, three garment images from the catalogue candidates, three renders. Check: does the render look like the person, is the garment placed plausibly, what latency, what failures, what the credit balance is afterwards.

Exit criteria: at least six catalogue designs that render well, a written note of which designs failed and why, and a decision on whether the catalogue is shirts and dresses only or includes ethnic wear. If the API cannot handle the ethnic wear that the whole idea depends on, the product still works with dresses and kurta sets that photograph flat, and the demo uses those.

### Day 2: the member path

Group creation, roster, per member invite token, the member page, the consent record, the photo resize and upload to Clothsy, the image id stored with its expiry. No rendering yet.

Exit criteria: a stranger's phone can open the link, consent, upload, and the row moves to `photo_ready`.

### Day 3: the engine

The queue, the ledger, the reservation, the create and poll loop, the result download, the failure taxonomy, the retry action, the recovery sweep.

Exit criteria: eighteen renders queued at once complete in order, no double charges, a forced 500 is retried with the same key and does not spend twice, a `GARMENT_REJECTED` marks the design as refused rather than retrying.

### Day 4: the board and the decision

The grid, the states, the captions, the credit spend display, the design choice, the order sheet page and its PDF.

Exit criteria: the board reads correctly on a phone and a laptop, and the order sheet prints to one page.

### Day 5: demo mode, deploy, screenshots, video

Demo mode that replays stored bytes with no API calls. Deploy. Take the screenshots the submission needs. Write and shoot the video against the script in section 9. Stop coding at the time set for the video, because the video is a quarter of the score and a broken feature is worth less than a clear one.

### What to cut if a day slips

Cut the shop-facing order sheet version and the admin health screen. Keep the member path, the engine, the board, and one artifact. The board is the submission; the rest is support.

## 9. The demo video, one to three minutes

Judges may not watch past three minutes, so the video is 2 minutes 40 at most, and every second is planned. Shot as screen recording with one phone segment, no music that needs a licence, no brand logos that are not ours.

| Time | On screen | Voice or caption |
| --- | --- | --- |
| 0:00 | A family group chat, six names, one message: "which one for the sangeet?" Three outfit screenshots, no faces. | "Six people, one outfit. Nobody in this chat has seen it on any of them." |
| 0:10 | The app. New group, name typed, six names added in a row. | "One person is buying for six bodies. She adds the roster." |
| 0:25 | Three designs picked from the catalogue. The cost line appears: 18 previews, 18 credits. | "Three designs, eighteen previews. The cost is shown before anything is spent." |
| 0:35 | Phone screen: the member link opens, consent box, photo chosen, upload bar, "done". | "Each person gets one link. One photo. One consent screen. No account." |
| 0:50 | The board. Cells are grey. Then they start landing, one by one, with a queue counter and the credit counter moving. | "The board fills in as the queue runs. Twelve renders a minute is the API's limit, so the queue is the product." |
| 1:10 | The board complete: six rows, three columns, real faces in real garments. | "Eighteen previews of six real people in three real outfits." |
| 1:25 | Tap a column to compare. Dim design two and three. Zoom one member where the design clearly does not work. | "She is not deciding on a model anymore. She is deciding on her people." |
| 1:40 | Choose design one. The order sheet builds: previews, sizes, date, group name. Download. | "The choice becomes one page the boutique can keep." |
| 1:55 | The shop view: same design, sizes, previews, no phone numbers. | "The shop sees what was approved, so the argument about what was promised has an answer." |
| 2:10 | A small overlay of the code: the queue claim, the idempotency key, the credit ledger. Ten seconds, no scrolling. | "Every render is one credit, one idempotency key, one stored copy inside the 24 hours the result URL lives." |
| 2:25 | The board again, with the "AI-generated try-on" caption visible. | "This shows drape and colour on a real body. It does not tell anyone what size to order, and the app says so on every cell." |
| 2:35 | Title card. | "Ek Jaisa. Group try-on for outfits bought in more than one size." |

Two rules for the shoot. Use only photographs of people who have agreed, in writing, to appear, and use only garment images whose licence the repo records. The competition rules prohibit unauthorised trademarks and require consent from every person whose image is processed, and a demo video is exactly where that gets checked.

## 10. The hard problems that decide whether this ships

**10.1 Twenty credits is the entire budget.** A new account starts with 20 free credits, the hackathon allocation is closed, and more credits need an email to support. Eighteen renders is one board. That means: build against a budget constant, show the spend before it happens, and build a demo mode that replays stored bytes so the video can be shot five times without spending anything. The most likely way this project fails is running out of credits on the day before the deadline.

**10.2 Latency is the interface.** A render takes about 30 seconds and the account can start 12 a minute. An eighteen cell board cannot be faster than about 90 seconds plus the slowest render. Do not design a spinner. Design a board that fills, with a visible queue position and a credit counter, and rehearse the demo so the wait is part of the story rather than dead air.

**10.3 The garment image decides everything.** The API places a garment from an image. A flat lay on a plain background works. An on-model photo, a layered outfit, a busy background, or a garment with heavy structure may come back wrong or come back `GARMENT_REJECTED`. The catalogue is a technical decision made on day one by testing, not a design decision made on day four by taste. If ethnic wear fails, the product is still valid with dresses and kurta sets, and the honest note in the submission says which.

**10.4 Consent is per person and the group link is a privacy trap.** The organizer's `consent: true` is an assertion about someone else. The member's own agreement has to be captured with the wording, the time and the context. A single forwardable group link lets anyone upload a photo of anyone. Per member tokens with expiry, deletion that actually deletes, and a retention clock shorter than the vendor's 35 days.

**10.5 The result URL dies in 24 hours, judging lasts a week.** A board built on `resultUrl` will be a wall of broken images when a judge opens it during the judging period. Copy the bytes at the moment of success, store them, serve them from the app. This is the single most likely cause of a submission that looks broken to a judge who opens it late.

**10.6 Nothing here knows about fit.** The preview shows drape, colour and proportion on a body. It does not show whether a size will fit, and an image cannot tell you that. Every claim in the UI, the description and the video has to stay inside that line, because the judge is the person who built the API and knows exactly what it returns.

**10.7 Grid consistency.** Every render comes back at its own crop and scale. A raw grid looks like a bug. Normalise to a fixed aspect box, keep the face in a consistent position, and use one background.

**10.8 Who pays, in a real deployment.** In this build the organizer spends the app's credits. In a product, the boutique pays per board, or the render is bundled into the order. The honest version in the submission: this is a store side tool, priced per group, and the API's lack of self-serve credit purchase means the vendor relationship is commercial, not a signup.

**10.9 Deletion against the artifact.** The order sheet is meant to be kept; the photo is meant to be deleted. Those pull in opposite directions. Decide explicitly: the sheet keeps previews for the group's retention window, the source photo is deleted at that window, and the consent record outlives both as a tombstone.

**10.10 The temptation to fake it.** A board of pre-rendered images is easy to build and impossible to defend in a two minute interview with the API's author, which the rules say winners may be invited to. Every cell has to be produced by a real call whose `api_call` row exists.

## 11. Why this is not the obvious entry, and what it is up against

The obvious entry for a try-on hackathon is a button on a product page: upload your photo, see the shirt on you, add to cart. That entry is crowded to the point of being furniture. Public lists of brand launches in 2026 name Zara, ASOS, Walmart, H&M, Gucci, Diesel, Jil Sander and Victoria Beckham, Google puts try-on inside Shopping, and a paid app store search returns dozens of consumer apps. A judge who works in this space has seen that entry a hundred times.

Adjacent ground is also taken, and it is worth naming honestly so that nobody mistakes this project for one of them:

- Rental: Rent the Runway has been adding AI personalisation and try-on through 2026, Twirldress sells try-on for dress rental specifically, and UK rental sites advertise "try before you rent". Rental is done.
- Resale: Tryft renders a secondhand listing onto the buyer, WeartyAI does the same from any photo, and OnAgain turns one resale haul photo into listings with try-on. Done.
- Family and multi-person: MOYO describes itself as a fitting room for you and the people you love, showing outfits on family members' own photos. This is the closest thing found to Ek Jaisa, and it should be checked directly before the submission claims novelty. From its own description it is a consumer wardrobe app for dressing yourself and your family, not a group purchase decision with a comparison board, a budget and a shop handoff.
- Boutique and tailoring: Faaya sells AI visualisation to boutiques so customers see a garment before it is stitched. The tailor's approval problem is taken.
- Accessibility and inclusion: the recent YouCam API hackathon was won by InclusiFit (adaptive fashion for people with disabilities) and ShadeSpan (garments that disappear against certain skin tones). That ground is taken by better positioned entries, and this project does not compete there.

What is left, and what Ek Jaisa claims: the unit of decision is a group, not a person. The organizer is deciding for bodies she cannot see, the purchase is a multiple of one design, the artifact is a comparison across people rather than a preview for one, and the output is an order the shop keeps. Every product found so far optimises the single shopper's view of a single garment. None of them renders one design across several bodies so that the buyer can pick the design that works for all of them.

That claim is a claim about what a search found, not proof that nothing exists. A two day search cannot prove absence, and the submission should not pretend otherwise. What it can do is show the board, because the board is the thing none of the above has.

## 12. The competition rules that constrain the build

Read from the event's Devpost page and its official rules page on 25 December 2026. These are the constraints that change what gets built, not a summary of the whole rules.

**Dates.** Submission period runs to 21 January 2027, 23:45 UTC, which is 22 January 2027, 5:15 AM IST. Judging runs 22 to 29 January, winners on or around 31 January. Registration stays open until the same closing time. Any earlier note that put this deadline in early January is wrong; the live rules page is the source.

**Who can enter.** Students only, above the legal age of majority, companies excluded. Solo is allowed, and a team may have a designated representative. Devpost registration does not grant hackathon API credits any more.

**What counts as work.** New projects, or significant improvements to an existing one. Any substantial improvement made during the submission period must be clearly documented. Multiple submissions are allowed only if they are substantially different from each other. Projects must not have been funded or commissioned by the sponsor before the end of the submission period.

**What must be submitted.** A source code repository with the code, assets and setup instructions, and public repositories must include a licence. A project description covering the solution, key features, the selected track and the API integration. Screenshots of the working app. A demo video of one to three minutes, public on YouTube or Vimeo. Testing access: a working link or build, with credentials if needed. One designated team representative.

**Responsible AI, which is a hard requirement.** Consent from every individual whose image is processed or displayed. No images of minors. No deceptive, defamatory, sexually explicit or hateful content. The API's own `consent: true` flag is an assertion by the developer, not a substitute for the member's agreement.

**Secrets.** The rules say explicitly that API credentials must not be exposed in public repositories or client side code. A public repo plus a client side key is a rule violation, not just bad practice.

**Judging.** Two stages. Stage one is eligibility and technical compliance: does it align with the theme, does it integrate the API, does it meet the requirements. Failing stage one means disqualification, so the API integration has to be visible in the code and in the video. Stage two scores four criteria at 25 percent each: technological implementation, design and user experience, potential impact, and quality and originality of the idea.

**Prizes.** 2,500 dollars for the winner, 2,000 for first runner up, 500 for second runner up. Winners may be invited to a short interview about the project and its use of the API, which is why nothing in the board may be pre-rendered theatre.

**What this means for the build, concretely.** Ship a licence file. Keep the key server side. Use only garment images and people whose permissions are recorded in the repo. Keep the app live and awake through 29 January, because a sleeping instance during judging reads as a broken submission. Keep the video under three minutes and make the API integration visible in it.

## 13. Assumptions this document could not verify

These are the places where a build could go wrong because of something nobody checked. Each one has a way to check it.

1. **Credits.** A new account starts with 20 free credits and more are bought by emailing support. Whether a support email produces credits before the deadline, and at what price, is unknown. Plan for 20 and treat anything more as a bonus. Check by calling `GET /account` after the first sign in.
2. **Price per credit.** There is no public per credit price, so this document never states a cost per board in money. Do not invent one in the submission.
3. **Sync wait.** The docs say about 45 seconds in two places and about 55 in another. Build to 45 with a 70 second client timeout, and treat 202 as normal.
4. **Ethnic wear.** Nobody has confirmed that the API handles a lehenga, a sherwani or a layered kurta set well. This is the single biggest product risk and it is settled on day one by testing, not by argument.
5. **Garment image sources.** The catalogue needs eight to twelve garment images with a licence that permits use in a public repo and a demo video. That is a sourcing job, not a design job, and it has to be done before day two. Do not scrape a boutique's catalogue.
6. **Absence of prior art.** The novelty claim in section 11 rests on a two day search. Check MOYO and any Indian group ordering tool directly before the submission claims to be first.
7. **Rate limit increases.** The docs say to email support to raise the 12 a minute limit. Whether that happens in time is unknown. Design for 12.
8. **Testing access.** The submission needs a working link with credentials if required. The plan assumes a shared demo group with pre-rendered results in demo mode, plus a real render the judge can trigger themselves, and that this satisfies "working link" without handing out the API key.
9. **AI-generated garment images.** Whether Clothsy accepts a synthetic garment image as the garment input is untested. Do not put generated garments in the catalogue until it is.
