import "./load-env";
import { closeDb } from "../lib/db";
import { createOrganizer } from "../lib/organizers";

// ORGANIZER_PASSWORD=... npm run organizer -- someone@example.com "Their Name" [--admin]
const args = process.argv.slice(2);
const admin = args.includes("--admin");
const [email, name] = args.filter((a) => !a.startsWith("--"));
const password = process.env.ORGANIZER_PASSWORD;
if (!email || !name || !password) {
  console.error('Usage: ORGANIZER_PASSWORD=... npm run organizer -- someone@example.com "Their Name" [--admin]');
  process.exit(1);
}
try {
  await createOrganizer(email, name, password, admin);
  console.log(`Created ${email}${admin ? " as an operator" : ""}.`);
} catch (e) {
  console.error((e as Error).message);
  process.exitCode = 1;
}
await closeDb();
