# Setup

You need Node 20.12 or newer and a Postgres database.

## Run it locally

```bash
npm install
cp .env.example .env.local   # then fill in DATABASE_URL and APP_SECRET
npm run db:migrate
npm run dev
```

Migrations also load the garment catalogue. `npm run model` fetches the 44 MB model behind the group
picture. A build does this for you. Without it, or with `CUTOUTS=off`, the board works but has no group picture. In development anyone can create an account.

### Without spending credits

The mock follows the documented API contract and returns flat cards stamped MOCK.

```bash
npm run mock:clothsy
```

Then set `CLOTHSY_BASE_URL=http://127.0.0.1:4010/api/v1` and `CLOTHSY_API_KEY=clothsy_live_mock` in `.env.local`.

## Test the garments on the real API first

```bash
npm run day1
npm run day1 -- --person me.jpg --consent --designs rani-mirror-dress,cream-wool-coat
```

The first command checks the key and spends nothing. The second spends one credit per design and
writes the images and a report to `downloads/`, which git ignores.

## Tests

```bash
TEST_DATABASE_URL=postgres://postgres@127.0.0.1:5432/postgres npm test
```

The user in that URL must be able to create databases. Each test file makes its own and drops it.

## Deploy

1. Create a Neon database and an R2 bucket. Keep the bucket private.
2. In Render, create a Blueprint from this repo. `render.yaml` lists the variables it will ask for.
3. Set `APP_BASE_URL` to the public address, then redeploy. Links are built from it.
4. Create the operator account from a machine that can reach the database:

```bash
ORGANIZER_PASSWORD='...' npm run organizer -- you@example.com "Your Name" --admin
```

The blueprint uses the `standard` plan (2 GB). The app reached 520 MB while cutting people out, and
`starter` has 512 MB. To use `starter`, set `CUTOUTS=off`. Cutting takes about 5 seconds a person on two
fast cores and longer on a small server, so people join the picture a little after their preview lands.

Run one instance. The queue limits hold across several, but the login limits are per process.

## For the video and the judges

- Make the demo group's previews for real, once. **Replay the board** on the board page then plays
  them again from storage as often as you like. The board says it is a replay.
- `DEMO_MODE=true` blocks every API call and leaves replay working.
- Photos and previews are deleted after 30 days. For judging that ends on 29 January, make the demo
  group's photos and previews on or after 1 January.
- Give judges a login made with `npm run organizer`. `CREDIT_BUDGET` caps what they can spend.
- Set `EXAMPLE_BOARD_URL` to the demo group's board link. The front page then shows **See a finished
  board**. Everyone in that group has to agree to being public first. Board links last 30 days.
- The Operator page has the switch that stops all spending.
