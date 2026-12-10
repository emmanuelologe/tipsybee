import type { ReactNode } from "react";
import Link from "next/link";

import { TipsyBeeLogo } from "@/components/branding/tipsybee-logo";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface AdminShellProps {
  children: ReactNode;
  title?: string;
  className?: string;
}

/**
 * Mobile-first private admin controller shell (Soft Cream + White cards + Deep Navy).
 * Prepared in Phase 1 for Phase 4 protected admin routes.
 */
export function AdminShell({
  children,
  title = "Host Controller",
  className,
}: AdminShellProps) {
  return (
    <div className="min-h-screen overflow-x-hidden bg-tb-cream text-tb-navy">
      <header className="sticky top-0 z-30 border-b border-border bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex min-w-0 max-w-lg items-center justify-between gap-3 px-4 py-3">
          <Link
            href="/"
            aria-label="TipsyBee Home"
            className="inline-flex cursor-pointer items-center rounded-xl transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <TipsyBeeLogo size="sm" />
          </Link>
          <Badge variant="blue" className="shrink-0">
            {title}
          </Badge>
        </div>
      </header>

      <main className={cn("mx-auto w-full max-w-lg px-4 py-6", className)}>
        {children}
      </main>
    </div>
  );
}
