import Link from "next/link";
import { signOutAction } from "@/app/actions";
import type { Organizer } from "@/lib/auth";

export function Header({ me, home = "/" }: { me?: Organizer | null; home?: string }) {
  return (
    <header className="no-print">
      <div className="hem" />
      <div className="page flex min-h-16 items-center justify-between gap-4">
        <Link href={home} className="pt-1 font-display text-2xl">Ek Jaisa</Link>
        {me && (
          <nav className="flex items-center gap-4 text-sm">
            <Link href="/groups" className="py-2 hover:underline">Groups</Link>
            {me.is_admin && <Link href="/admin" className="py-2 hover:underline">Operator</Link>}
            <form action={signOutAction}><button className="py-2 text-soft hover:underline">Sign out</button></form>
          </nav>
        )}
      </div>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="no-print mt-auto pt-16">
      <div className="page"><div className="flex flex-wrap gap-x-6 gap-y-1 border-t border-line py-5 text-sm text-soft">
        <span>Previews are AI-generated. They show drape and colour, not how a size fits.</span>
        <Link href="/privacy" className="hover:underline">Privacy</Link>
        <Link href="/garments" className="hover:underline">About the garments</Link>
      </div></div>
    </footer>
  );
}
