# Submission kit

Draft text for Devpost, a video script and a plan for the credits. Lines marked **[check]** can
only be filled in after real try-ons exist. Don't submit with one of them still open.

Devpost doesn't let automated readers in, so what this file says about the rules comes from search
results. **Read the rules page yourself before relying on it**, above all the two points here:

- **Deadline.** Devpost's listing says 21 January. A copy of the rules page says **31 December 2026,
  23:45 UTC**. Until you have checked, work to the earlier one.
- **Credits.** Another team writes that a form on the page gives 100 free try-ons, and one source
  says they last 96 hours. If so, ask for the key only once the demo group's photos are in.

## The one sentence

A vote picks one outfit and somebody hates it. Ek Jaisa shows the whole group together before the
money is spent, hears the private no, and finds the mix nobody said no to.

## Track

**Try-On Commerce.** It asks for try-on that helps people buy, and this ends in an order a shop can
fill. *Fashion for Everyone* is about sizing, adaptive clothing and resale. *Styling & Wardrobe* is
about clothes one person already has.

## How it meets the four criteria (25% each)

| Criterion | Show the judges |
| --- | --- |
| Technological Implementation | Real calls through a queue, one idempotency key per try-on, a credit ledger, and a colour check that catches a preview that came back wrong |
| Design | One path from link to order, on a phone, in Hindi or English |
| Quality of the Idea | The mix: try-on used to settle a disagreement, not to show one shopper one dress |
| Potential Impact | One buyer, six outfits, usually no returns. **[check]** One real organizer saying what they'd have bought without it |

Judges may decide from the text, pictures and video alone, so each row has to be visible there.

## Plan for 20 credits

| Step | Credits | Left |
| --- | --- | --- |
| `npm run day1` with 4 garments on one person who agreed | 4 | 16 |
| Demo group of 5: start with two people in 3 designs | 6 | 10 |
| Rule out the weakest design, make the other 3 people in the 2 that are left | 6 | 4 |
| Kept for a preview that comes back wrong | | 4 |

All 15 would have cost 15. Failed try-ons are refunded by Clothsy. Bad-looking ones are not.
Make the demo group on or after 1 January, because everything is deleted after 30 days.
Everyone in it needs to be 18 or over, and needs to agree **in writing to being in a public video and
on a public board**. The consent box in the app covers neither.

Ask for photos taken head to toe, facing the camera, with some space below the feet. If someone's
feet are cut off, the group picture is cropped for everyone.

## Video, 2 minutes 30

The app's name should not be the first thing said. The problem is.

| Time | On screen | Voice |
| --- | --- | --- |
| 0:00 | A family chat (made for the video). "Which one for the sangeet?" Three dress photos. Replies: "Nice", "Nice", "Anything is fine". | "Five people. One outfit. Everyone says it's nice. Nobody has seen it on anyone." |
| 0:12 | Phone. A member link opens in Hindi. Consent, photo, sent. | "Each person gets a link. One photo, no account, in Hindi or English." |
| 0:28 | Board. *Start with two people*, 6 credits, confirm. | "She tries three designs on two people first. It costs six credits, and she sees that before she spends it." |
| 0:40 | Two people land in the picture. Tap between designs. *Rule out* one. | "One is clearly wrong. She rules it out and never pays to see it on the rest." |
| 0:55 | The other three are made. People appear in the picture one at a time. | "Each preview is a real call to the Clothsy API. It allows twelve a minute, so a queue runs them." |
| 1:15 | The full picture. Tap the other design. Everyone stays put and the clothes change. **Hold for three seconds without talking.** | "This is what she could never see in a shop." |
| 1:25 | Phone. One member sees their own preview and taps *I wouldn't*: "The neck is too deep for me." | "And this is what nobody says in the family chat. Only the organizer sees it." |
| 1:38 | Back on the board: a name, and "told you they wouldn't wear this". The other design has a no as well, from someone else. | "Someone dislikes each one. A vote would just pick who loses." |
| 1:48 | Tap **Show a mix nobody said no to**. One person's clothes change. **Hold for three seconds.** | "So it finds the fewest designs that nobody said no to. Alike, not identical. It costs nothing, because the previews already exist." |
| 2:02 | *Choose this mix*. The order sheet, then the shop's copy: pieces and sizes for each design. | "The shop gets one page: who wears what, in which size." |
| 2:12 | Code: idempotency key, ledger, `api_call` rows. | "One credit, one key, one stored copy. A retry can't charge twice." |
| 2:22 | The group picture, with its caption readable. | "It shows drape and colour, not size, and it says so on every picture. Ek Jaisa." |

The noes in the film should be real ones. If you act them, say so in the description.

If you use **Replay the board** for the filling shot, the board shows that it is a replay. Leave
that in, or film the real run.

## Description

**The problem.** At Indian weddings, dance performances and college events, one person often buys
the same outfit for everyone. They choose from a photo of the garment, for bodies they can't see,
and people say "it's nice" because saying no in the family chat is awkward.

**What it does.** Each person gets a private link and sends one photo. The organizer picks up to
three designs, and Clothsy makes a preview of each person in each one. Ek Jaisa then stands everyone
together in one picture. Tapping another design changes the clothes and leaves the people where they
are. Each person sees their own previews and says privately whether they'd wear it.

If somebody said no, Ek Jaisa offers a mix: the fewest designs that dress everyone in something they
didn't say no to, with as many people as possible in the same one. The organizer can tap anyone to
change what they wear. It uses previews that already exist, so it costs no credits. The choice becomes
a one-page order for the shop, with pieces and sizes for each design.

**How it uses the Clothsy API.** Every preview comes from `POST /tryons`, using images uploaded with
`POST /images`. The app runs its own queue inside the API's rate limits, stores an idempotency key
before each call, copies each result before its link expires, and keeps a ledger that reserves,
spends and refunds credits. Every call is logged in `api_call`.

**What is ours.** The mix, the group picture and the colour check. Clothsy returns one person per image. Our server cuts each
person out with an open model (ORMBG, Apache 2.0) and refuses a cut-out it isn't sure of, so nobody
appears see-through or with a piece missing. The API can return a wrong picture as a success, so we
also compare the preview's colours with the garment's and tell the organizer to look again when almost
none of them are there. No photo goes to another service for any of this.

**Consent.** Each person agrees for themselves, in their own language, and we store the exact words
they saw. They can delete everything from the same link.

**What it can't do.** It doesn't tell anyone their size. Heights in the group picture aren't real,
because each person is made separately.

**What we learned.** **[check]** Which garments came out well on the real API, which didn't, and why.

**Is it new?** Trying outfits on as a group isn't, even in this hackathon. StyleCircle puts friends on
one runway and lets them vote. Coverline checks one outfit against each person's own coverage line.
Ours starts where a vote ends: some people said no, one person is paying, and the order still has to
go to the shop. **[check]** We know these two only from their public pages. Look at both again before
you submit, and don't write "first" or "only".

## Before you submit

- [ ] A real preview for everyone in the demo group, and the group picture looks right
- [ ] A Hindi speaker has read the member page, the consent text above all
- [ ] The site opens in a private window, and *See a finished board* works
- [ ] A login for judges, with `CREDIT_BUDGET` set to what you can afford them to spend
- [ ] The repo is public and has no key in it
- [ ] Video public on YouTube or Vimeo, under 3 minutes, everyone in it agreed
- [ ] Track selected: Try-On Commerce
- [ ] You have read the rules page, and checked the deadline and who may enter (one listing says students only)
- [ ] Submitted before the deadline on the rules page
- [ ] Site stays up through 29 January
