import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { publishConsentTexts } from "./consent";
import { db, lock, tx } from "./db";
import { seedCatalogue } from "./designs";

/** Applies new migrations, then the consent texts and the shipped catalogue. Safe to run again. */
export async function migrate(root = process.cwd()) {
  const dir = path.join(root, "db/migrations");
  await db()`create table if not exists schema_migration (name text primary key, applied_at timestamptz not null default now())`;
  for (const name of (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort()) {
    const sql = await readFile(path.join(dir, name), "utf8");
    await tx(async (t) => {
      await lock(t, 7100);
      const done = await t`select 1 from schema_migration where name = ${name}`;
      if (done.length) return;
      await t.unsafe(sql).simple();
      await t`insert into schema_migration (name) values (${name})`;
      console.log(`[migrate] applied ${name}`);
    });
  }
  await publishConsentTexts(db());
  await seedCatalogue(root);
}
