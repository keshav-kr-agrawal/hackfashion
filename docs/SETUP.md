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

## Put it online

You need a Render account and your Clothsy key. The free plan is enough to start.

1. In Render, choose **New > Blueprint** and pick this repo. If the latest work isn't on `main` yet, pick its branch.
2. Paste the Clothsy key when it asks for `CLOTHSY_API_KEY`. Render makes the database and every other setting.
3. Wait for the build, open the address, and press **Try the demo**.

To open an account of your own, read `SIGNUP_CODE` under **Environment** and use it on **Start a group**.
Anyone with that code can spend your credits, up to `CREDIT_BUDGET`. The blueprint sets that to 6.

**Before judging, move the web service to a paid plan** so the site doesn't sleep. `render.yaml` says
what each plan is good for. The demo works the same on all of them.

- The free database is deleted 30 days after it is made. One made on 1 January lasts through 30 January.
- Photos and previews are kept in the database. Set the `R2_*` variables or `STORAGE_DIR` to keep them elsewhere.
- With your own domain, set `APP_BASE_URL` to it. Links are built from it.
- For an operator account, which has the switch that stops all spending, run this from a machine that can
  reach the database:

```bash
ORGANIZER_PASSWORD='...' npm run organizer -- you@example.com "Your Name" --admin
```

Run one instance. The queue limits hold across several, but the login limits are per process.

## Showing it to people

- **Replay the board** plays finished previews again from storage as often as you like. The board says
  it is a replay.
- `DEMO_MODE=true` blocks every API call and leaves replay and the demo working.
