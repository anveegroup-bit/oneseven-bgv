"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { IconApprove, IconHome, IconPeople, IconUpload, IconUserPlus } from "./icons";

const TABS = [
  { href: "/bgv", label: "Home", Icon: IconHome },
  { href: "/bgv/candidates", label: "Candidates", Icon: IconPeople },
  { href: "/bgv/candidates/new", label: "New", Icon: IconUserPlus },
  { href: "/bgv/bulk", label: "Bulk", Icon: IconUpload },
  { href: "/bgv/checks", label: "Checks", Icon: IconApprove },
];

/** Phone-only tab bar. */
export function BottomNav() {
  const path = usePathname();
  return (
    <nav aria-label="Quick" className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-line bg-navy/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
      <ul className="mx-auto grid max-w-[560px] grid-cols-5">
        {TABS.map(({ href, label, Icon }) => {
          const on = href === "/bgv" || href.endsWith("/new") ? path === href : (path === href || path.startsWith(href + "/")) && !path.endsWith("/new");
          return (
            <li key={href}>
              <Link href={href} aria-current={on ? "page" : undefined}
                className={`flex flex-col items-center gap-0.5 py-2 text-[11.5px] ${on ? "text-focus" : "text-muted hover:text-ink"}`}>
                <Icon className="h-[22px] w-[22px]" />{label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
