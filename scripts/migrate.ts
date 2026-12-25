import "./load-env";
import { closeDb } from "../lib/db";
import { migrate } from "../lib/migrate";

await migrate();
await closeDb();
console.log("[migrate] up to date");
