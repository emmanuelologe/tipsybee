import type { ReactNode } from "react";
import Link from "next/link";

import { TipsyBeeLogo } from "@/components/branding/tipsybee-logo";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface PublicShellProps {
  children: ReactNode;
  headerBadge?: string;
  className?: string;
}

/**
 * Bright party-game layout wrapper for public pages (Welcome and future TV views).
 * Strictly separated from the private admin controller shell.
 */
export function PublicShell({
  children,
  headerBadge = "Game Night Edition",
  className,
}: PublicShellProps) {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="h-2 w-full bg-tb-yellow" aria-hidden="true" />

      <header className="border-b border-border/80 bg-white/80 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
          <Link
            href="/"
            aria-label="TipsyBee Home"
            className="inline-flex cursor-pointer items-center rounded-xl transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <TipsyBeeLogo size="md" showTagline />
          </Link>
          {headerBadge ? (
            <Badge variant="yellow" className="shrink-0">
              {headerBadge}
            </Badge>
          ) : null}
        </div>
      </header>

      <main
        className={cn(
          "mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8",
          className,
        )}
      >
        {children}
      </main>
    </div>
  );
}
