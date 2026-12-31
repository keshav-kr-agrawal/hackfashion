# Submission kit

Text to paste into Devpost, and what to do before pressing submit.

**Read the [rules page](https://hackthefashion-global-26.devpost.com/rules) first.** Devpost doesn't let
automated readers in, so what this file says about the rules comes from search results. Two things need your eyes:

- **Deadline.** One source says **31 December 2026, 23:45 UTC** (1 January, 5:15 am in India). Devpost's
  listing says 22 January, 5:15 am in India. Until you have checked, work to the earlier one.
- **Who may enter.** One listing says students only.

## Title and tagline

**Ek Jaisa**: see everyone in it before you buy for everyone.

## Track

**Try-On Commerce.** It ends in an order a shop can fill.

## Description

**The problem.** At Indian weddings, dance performances and college events, one person often buys the
same outfit for everyone. They choose from a photo of the garment, for bodies they can't see, and people
say "it's nice" because saying no in the family chat is awkward.

**What it does.** Each person gets a private link and sends one photo. The organizer picks up to three
designs, and Clothsy makes a preview of each person in each one. Ek Jaisa then stands everyone together
in one picture. Tapping another design changes the clothes and leaves the people where they are. Each
person sees their own previews and says privately whether they'd wear it.

If somebody said no, Ek Jaisa offers a mix: the fewest designs that dress everyone in something they
didn't say no to, with as many people as possible in the same one. The organizer can tap anyone to change
what they wear. It uses previews that already exist, so it costs no credits. The choice becomes a one-page
order for the shop, with pieces and sizes for each design.

**How it uses the Clothsy API.** Every preview comes from `POST /tryons`, using images uploaded with
`POST /images`. Each photo and garment is uploaded once and reused: 12 try-ons needed 8 uploads. The app runs
its own queue inside the API's rate limits, stores an idempotency key before each call, copies each
result before its link expires, and keeps a ledger that reserves, spends and refunds credits. Every call
is logged.

**What is ours.** The mix, the group picture and the colour check. Clothsy returns one person per image.
Our server cuts each person out with an open model (ORMBG, Apache 2.0), removes the old wall's colour from
the edges, and refuses a cut-out it isn't sure of. An API can return a wrong picture as a success,
so we also compare the preview's colours with the garment's and tell the organizer to look again when
almost none of them are there. No photo goes to another service for any of this.

**Consent.** Each person agrees for themselves, in Hindi or English, and we store the exact words they
saw. They can delete everything from the same link.

**What it can't do.** It doesn't tell anyone their size. Heights in the group picture aren't real,
because each person is made separately. Every picture says so.

**What we learned from real try-ons.** We made 14, all on 31 December 2026.

- All 14 worked the first time, and each kept the person's face and build. The 12 in the demo took 11 to 23 seconds,
  including the wait in our queue.
- **How you describe the garment matters.** Our first dress came back knee-length over bare legs. The garment
  is a loose dress worn over trousers. Once the title said "calf-length" and "worn over trousers", the previews
  came back that way.
- **It fills in what you don't show.** We sent only the dress and it invented matching trousers, so our order
  sheet now says "Dress only, no trousers".
- **Sleeves often follow the photo, not the garment.** People photographed in long sleeves tended to get long
  sleeves on a short-sleeved dress. We now ask for photos in short sleeves.
- Hems still come out a little shorter than the real garment.

**Is it new?** Trying outfits on as a group isn't, even in this hackathon. Ours starts where a vote ends:
some people said no, one person is paying, and the order still has to go to the shop.

**About the demo.** The five people don't exist. Their photos are AI-generated, and the family chat and
their answers were written for the demo. The narration is a computer voice. The previews are real Clothsy
results, and where the video replays them it says so. Garment photos are museum images used under open licences,
and the prices are samples.

## Built with

TypeScript, Next.js, React, Tailwind CSS, PostgreSQL, Clothsy AI, ONNX Runtime, sharp, Render

## Where each criterion shows (25% each)

| Criterion | In the video and the demo |
| --- | --- |
| Technological Implementation | The API log, one key per try-on, the credit ledger, people cut out and stood together |
| Design | One path from link to order, on a phone, in Hindi or English |
| Quality of the Idea | The mix: try-on used to settle a disagreement |
| Potential Impact | One buyer, a whole group's outfits, chosen before the money is spent |

## Credits

20 to begin with: 2 for tests, 12 for the demo, 6 left. Starting with two people and ruling out the
plum dress saved 3. The hosted app can spend at most the 6 that are left.

## Video

2 minutes 2 seconds, with captions.

| Starts | Scene |
| --- | --- |
| 0:00 | The family chat, where everyone says "nice" |
| 0:11 | The name |
| 0:15 | One person's link, in Hindi: photo, consent, sent |
| 0:25 | Three designs on two people first, with the cost shown |
| 0:33 | The plum dress is ruled out |
| 0:43 | Everyone else steps into the picture (a labelled replay) |
| 0:53 | Another design, same people, same places |
| 1:03 | A private no |
| 1:12 | Each design has two noes |
| 1:18 | The mix nobody said no to |
| 1:32 | The order for the shop |
| 1:39 | The API log: 12 try-ons, 12 keys, 12 credits |
| 1:52 | What it can't do, and the name again |

## Before you submit

- [ ] You have read the rules page, and checked the deadline and who may enter
- [ ] The site is up ([how](SETUP.md#put-it-online)) and **Try the demo** works in a private window
- [ ] The work is on `main`, because that is what judges see on GitHub
- [ ] The video is public on YouTube, and you have watched it once with sound
- [ ] A Hindi speaker has read the member page, the consent text above all
- [ ] Track selected: Try-On Commerce
- [ ] The site stays up through 29 January
