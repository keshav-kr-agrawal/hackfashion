import "server-only";
import { currentOrganizer } from "./auth";
import { db } from "./db";
import { findInvite, findSharedGroup, ownGroup } from "./groups";
import { findSheet } from "./orders";

/** May this request see images of this group? Its organizer, a live board link, or a live shop link. */
export async function canSeeGroup(req: Request, groupId: string, renderId?: string): Promise<boolean> {
  const q = new URL(req.url).searchParams;
  const board = q.get("b");
  if (board && (await findSharedGroup(board))?.id === groupId) return true;
  const sheet = q.get("o");
  if (sheet) {
    const s = await findSheet(sheet);
    // The shop sees the previews on its order and no others.
    if (s?.group_id === groupId && (!renderId || s.snapshot.members.some((m) => m.renderId === renderId))) return true;
  }
  const own = q.get("m");
  if (own && renderId) {
    // A member's link opens her own previews, not the rest of the group's.
    const invite = await findInvite(own);
    if (invite && (await db()`select 1 from render where id = ${renderId} and member_id = ${invite.member_id}`).length) return true;
  }
  const me = await currentOrganizer();
  return Boolean(me && (await ownGroup(me.id, groupId)));
}
