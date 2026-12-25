"use client";

import { shareAction } from "@/app/actions";
import { ActionButton, CopyButton } from "./ui";

export function SharePanel({ groupId, url, name }: { groupId: string; url: string | null; name: string }) {
  return (
    <section className="mt-10 border-t border-line pt-6">
      <h2>Show the group</h2>
      {url ? (
        <>
          <p className="mt-1 max-w-prose text-soft">Anyone with this link can see everyone's previews, but can't change anything. It stops working after 30 days.</p>
          <div className="mt-3 flex flex-wrap gap-3">
            <a className="btn" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(`${name}: here is everyone in the outfits. ${url}`)}`}>Send on WhatsApp</a>
            <CopyButton text={url}>Copy board link</CopyButton>
            <ActionButton action={() => shareAction(groupId, false)} confirm="Turn off this link? Everyone who has it loses access.">Turn off the link</ActionButton>
          </div>
        </>
      ) : (
        <>
          <p className="mt-1 max-w-prose text-soft">Make a view-only link to the board for the family chat. Nobody can add a photo with it: each person has their own link for that.</p>
          <div className="mt-3"><ActionButton action={() => shareAction(groupId, true)}>Make a board link</ActionButton></div>
        </>
      )}
    </section>
  );
}
