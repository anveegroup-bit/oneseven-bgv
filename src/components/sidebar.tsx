"use client";

/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Logo } from "./ui";

type NavItem = { href: string; label: string };
type NavGroup = { title?: string; icon?: string; items: NavItem[] };

export function Sidebar({
  groups, orgName, userName, role, logoutAction,
}: {
  groups: NavGroup[];
  orgName: string;
  userName: string;
  role: string;
  logoutAction: () => Promise<void>;
}) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const isActive = (href: string) =>
    href === "/bgv" ? path === href : path === href || path.startsWith(href + "/");

  return (
    <div data-sidebar className="shrink-0 border-line bg-navy lg:w-[264px] lg:border-r">
      <div className="flex items-center justify-between border-b border-line px-5 py-3.5 lg:hidden">
        <Logo className="h-8" />
        <button
          type="button"
          className="rounded-lg p-2 text-ink hover:bg-soft"
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          aria-controls="sidebar"
          onClick={() => setOpen(!open)}
        >
          <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
            <path d="M4 7h16M4 12h16M4 17h16" />
          </svg>
        </button>
      </div>
      <aside
        id="sidebar"
        className={`${open ? "flex" : "hidden"} flex-col lg:sticky lg:top-0 lg:flex lg:h-screen`}
      >
        <div className="hidden px-6 pt-6 pb-5 lg:block">
          <Link href="/bgv" aria-label="oneSEVEN Employee BGV home"><Logo className="h-10" /></Link>
        </div>
        <div className="mx-4 mb-4 rounded-[10px] border border-line bg-card px-3.5 py-2.5">
          <p className="text-xs tracking-[1.2px] text-muted-2 uppercase">Organisation</p>
          <p className="truncate text-[15px] text-ink">{orgName}</p>
        </div>
        <nav aria-label="Main" className="flex-1 overflow-y-auto px-4 pb-4">
          {groups.map((g, i) => (
            <div key={i} className="mb-5">
              {g.title && (
                <p className="mb-1.5 flex items-center gap-2 px-3 text-xs tracking-[1.6px] text-link uppercase">
                  {g.icon && <img src={g.icon} alt="" className="h-[18px] w-[17px]" />}
                  {g.title}
                </p>
              )}
              {g.items.map((it) => {
                const on = isActive(it.href);
                return (
                  <Link
                    key={it.href}
                    href={it.href}
                    onClick={() => setOpen(false)}
                    aria-current={on ? "page" : undefined}
                    className={`relative block rounded-lg px-3 py-2 text-[15.5px] transition ${
                      on ? "bg-blue/20 text-ink" : "text-muted hover:bg-soft hover:text-ink"
                    }`}
                  >
                    {on && <span aria-hidden="true" className="absolute top-2 bottom-2 left-0 w-[2px] rounded bg-focus" />}
                    {it.label}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
        <div className="border-t border-line px-6 py-4">
          <p className="truncate text-[15px] text-ink">{userName}</p>
          <p className="text-sm text-muted-2">{role.charAt(0) + role.slice(1).toLowerCase()}</p>
          <form action={logoutAction} className="mt-2">
            <button className="link cursor-pointer text-sm">Sign out</button>
          </form>
        </div>
      </aside>
    </div>
  );
}
