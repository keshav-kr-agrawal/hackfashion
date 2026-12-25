"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function Tabs({ groupId }: { groupId: string }) {
  const path = usePathname();
  const base = `/groups/${groupId}`;
  const tabs = [["People", `${base}/people`], ["Designs", `${base}/designs`], ["Board", base], ["Order", `${base}/order`]] as const;
  return (
    <nav aria-label="This group" className="no-print -mb-px flex gap-6 overflow-x-auto">
      {tabs.map(([label, href]) => (
        <Link key={href} href={href} aria-current={path === href ? "page" : undefined}
          className={`flex min-h-11 items-center border-b-2 font-medium ${path === href ? "border-rani text-ink" : "border-transparent text-soft hover:text-ink"}`}>
          {label}
        </Link>
      ))}
    </nav>
  );
}
