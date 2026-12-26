"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Menu, X } from "lucide-react";
import { prewarmApi } from "@/lib/wake";

const links = [
  { href: "#how", label: "How it works" },
  { href: "#roles", label: "Roles" },
  { href: "#features", label: "Features" },
];

/** Landing-page navigation: inline links from sm up, a disclosure menu on phones. */
export function LandingNav() {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);

  // Visitors usually try the demo next, so start waking the API now.
  useEffect(() => prewarmApi(), []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setOpen(false); button.current?.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="flex items-center gap-1 text-sm">
      {links.map((link) => (
        <a key={link.href} href={link.href} className="hidden rounded-lg px-3 py-2 text-muted hover:bg-surface2 hover:text-ink sm:block">{link.label}</a>
      ))}
      <Link href="/login" className="hidden rounded-lg px-3 py-2 font-medium hover:bg-surface2 sm:block">Sign in</Link>
      <Link href="/register" className="whitespace-nowrap rounded-lg bg-brand px-4 py-2 font-medium text-white hover:bg-brandstrong">Get started</Link>
      <button ref={button} type="button" className="inline-grid size-10 place-items-center rounded-lg border border-line hover:bg-surface2 sm:hidden"
        aria-expanded={open} aria-controls="landing-menu" aria-label={open ? "Close menu" : "Open menu"} onClick={() => setOpen((value) => !value)}>
        {open ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
      </button>
      {open && (
        <div id="landing-menu" className="absolute inset-x-0 top-full border-b border-line bg-surface px-4 py-2 shadow-lg sm:hidden">
          {links.map((link) => (
            <a key={link.href} href={link.href} onClick={() => setOpen(false)} className="block rounded-lg px-3 py-3 text-base font-medium hover:bg-surface2">{link.label}</a>
          ))}
          <Link href="/login" className="block rounded-lg px-3 py-3 text-base font-medium hover:bg-surface2">Sign in</Link>
        </div>
      )}
    </div>
  );
}
