"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LiveBadge } from "./LiveBadge";

const links = [
  { href: "/", label: "Dashboard" },
  { href: "/shipments", label: "Shipments" },
  { href: "/alerts", label: "Alerts" }
];

export function Nav() {
  const path = usePathname();
  return (
    <header className="border-b border-ink-700/60 bg-ink-900/60 backdrop-blur sticky top-0 z-30">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center gap-6">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="relative w-7 h-7 rounded-md bg-gradient-to-br from-accent to-cyan-700 grid place-items-center text-ink-950 font-black">
            ❄
          </span>
          <span className="font-semibold tracking-tight">Cold-Chain Sentinel</span>
        </Link>
        <nav className="flex items-center gap-1">
          {links.map((l) => {
            const active =
              l.href === "/" ? path === "/" : path?.startsWith(l.href);
            return (
              <Link
                key={l.href}
                href={l.href}
                className={`px-3 py-1.5 rounded-md text-sm transition-colors ${
                  active
                    ? "bg-ink-700 text-white"
                    : "text-slate-400 hover:text-white hover:bg-ink-800"
                }`}
              >
                {l.label}
              </Link>
            );
          })}
        </nav>
        <div className="ml-auto">
          <LiveBadge />
        </div>
      </div>
    </header>
  );
}
