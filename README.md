# Ek Jaisa

**Group try-on for outfits bought in multiples.** One person is buying the same outfit for the whole
family. Ek Jaisa shows everyone in it, standing together, before the money is spent. It hears the
private no, and finds the mix nobody said no to.

![Five women standing together, three in a pink embroidered dress and two in a yellow one](public/group.jpg)

*Two of them said no to the pink dress and two said no to the yellow one. This is the mix nobody said
no to. The five people are AI-generated and their answers are made up. What they wear are real
previews from the Clothsy AI try-on API.*

Built for HackTheFashion Global '26, track: Try-On Commerce.

## How it works

1. **Each person gets a link.** One photo, no account, in Hindi or English. They agree for themselves
   and can delete everything from the same link.
2. **Start with two people.** The organizer sees the credits before spending them, and rules out a bad
   design before paying to see it on everyone.
3. **See everyone together.** Clothsy returns one person per image. Ek Jaisa cuts each person out and
   stands them in one picture. Tap another design and only the clothes change.
4. **Hear the private no.** Each person sees their own previews and says whether they'd wear it. Only
   the organizer sees the answer.
5. **Find the mix.** The fewest designs that dress everyone in something they didn't refuse. It uses
   previews that already exist, so it costs nothing.
6. **Send the order.** One page for the shop: who wears what, in which size.

## Try it

Open the app and press **Try the demo**. It needs no account and no API key. Every visitor gets their
own copy of a finished group, which can't spend credits and is deleted after three days.

To run it here you need Node 20.12 or newer and Postgres:

```bash
npm install
cp .env.example .env.local   # then fill in DATABASE_URL and APP_SECRET
npm run db:migrate
npm run dev
```

[docs/SETUP.md](docs/SETUP.md) covers a mock API for working without credits, the tests, and putting it online.

## On the real API

On 31 December 2026 we made 14 try-ons with a real key: two tests and the 12 previews in the demo. All 14
succeeded the first time and kept the person's face and build. What we learned from them is in
[docs/SUBMISSION.md](docs/SUBMISSION.md#description).

## The parts worth reading

| Where | What |
| --- | --- |
| `lib/engine/` | The queue and the worker: claims, idempotency keys, retries, recovery, replay |
| `lib/clothsy.ts` | The only door to the API: rate limits, the spending switch, the `api_call` log |
| `lib/ledger.ts` | Reserve, spend, refund. The database refuses a real preview that nobody paid for |
| `lib/cutout.ts`, `components/together.tsx` | The group picture: cutting people out, standing them together |
| `lib/mix.ts` | The fewest designs that nobody said no to |
| `lib/colour.ts` | Notices a preview that lost the garment's colour |
| `lib/groups.ts`, `lib/consent.ts` | Links, consent, photos, deletion |
| `lib/demo.ts`, `demo/` | The demo and its pictures |
| `db/migrations/` | The schema and the rules it enforces |
| `tests/` | 38 tests: the engine, privacy, the group picture, the mix and the demo |

## What it doesn't do

It doesn't tell anyone their size, and heights in the group picture aren't real, because each person is
made separately. Every picture says so. Photos and previews are deleted after 30 days.

## More

- [Decisions along the way](docs/DECISIONS.md) and [the original brief](docs/BRIEF.md)
- [Submission text and video script](docs/SUBMISSION.md)
- [Garment image licences](catalogue/LICENCES.md)
- Code licence: [MIT](LICENSE)
