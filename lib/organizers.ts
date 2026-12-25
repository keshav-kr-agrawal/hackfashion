import { db } from "./db";
import { UserError } from "./errors";
import { hashPassword } from "./tokens";

export async function createOrganizer(emailRaw: string, nameRaw: string, password: string, admin: boolean): Promise<string> {
  const email = emailRaw.trim().toLowerCase();
  const name = nameRaw.trim().slice(0, 60);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new UserError("That email doesn't look right.");
  if (!name) throw new UserError("Enter your name. The people you invite will see it.");
  if (password.length < 8) throw new UserError("Use a password of at least 8 characters.");
  const [o] = await db()<{ id: string }[]>`
    insert into organizer (email, name, password_hash, is_admin) values (${email}, ${name}, ${hashPassword(password)}, ${admin})
    on conflict (email) do nothing returning id`;
  if (!o) throw new UserError("There is already an account with that email. Sign in instead.");
  return o.id;
}
