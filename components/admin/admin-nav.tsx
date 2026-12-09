"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, Gamepad2, Settings, Trophy } from "lucide-react";

import { cn } from "@/lib/utils";

interface AdminNavProps {
  roomCode: string;
}

export function AdminNav({ roomCode }: AdminNavProps) {
  const pathname = usePathname();
  const base = `/admin/${roomCode}`;

  const items = [
    { href: base, label: "Control", icon: Gamepad2, exact: true },
    { href: `${base}/leaderboard`, label: "Board", icon: Trophy, exact: false },
    { href: `${base}/words`, label: "Words", icon: BookOpen, exact: false },
    { href: `${base}/settings`, label: "Settings", icon: Settings, exact: false },
  ] as const;

  return (
    <nav
      aria-label="Admin controller sections"
      className="grid grid-cols-4 gap-2 rounded-2xl border border-border bg-white p-1.5 tb-card-shadow"
    >
      {items.map((item) => {
        const active = item.exact
          ? pathname === item.href
          : pathname.startsWith(item.href);
        const Icon = item.icon;

        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl px-2 py-2 text-xs font-bold transition-colors",
              active
                ? "bg-tb-blue text-white shadow-sm"
                : "text-tb-navy hover:bg-tb-cream",
            )}
          >
            <Icon className="size-4" />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
