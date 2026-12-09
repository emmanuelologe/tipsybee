import Link from "next/link";
import {
  EyeOff,
  History,
  Lock,
  Palette,
  Rocket,
  Smartphone,
  Sparkles,
  Timer,
  Trophy,
  Tv,
  Volume2,
} from "lucide-react";

import { SystemStatusCard } from "@/components/branding/system-status-card";
import { TipsyBeeLogo } from "@/components/branding/tipsybee-logo";
import { PublicShell } from "@/components/layout/public-shell";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { SCORING_PREVIEW, TIPSYBEE_COLORS } from "@/lib/design-tokens";
import { cn } from "@/lib/utils";

export default function WelcomePage() {
  return (
    <PublicShell headerBadge="Phase 1 • Design System">
      <div className="space-y-12">
        {/* Hero Banner */}
        <section className="relative overflow-hidden rounded-3xl border-2 border-tb-navy bg-tb-yellow p-6 sm:p-10 tb-card-shadow">
          <div className="grid items-center gap-8 lg:grid-cols-[1.2fr_0.8fr]">
            <div className="space-y-5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="default">Party Spelling Game</Badge>
                <Badge variant="outline">Shared TV + Mobile Host</Badge>
              </div>

              <h1 className="font-display text-3xl font-extrabold tracking-tight text-tb-navy sm:text-5xl">
                Spell out loud on the big screen. Run the show from your phone.
              </h1>

              <p className="max-w-xl text-base leading-relaxed text-tb-navy/90 sm:text-lg">
                TipsyBee turns game night into a lively spelling showdown. Words
                are spoken aloud on the TV while their spelling stays hidden
                until the host hits <strong>Reveal</strong>.
              </p>

              <div className="flex flex-wrap gap-3 pt-1">
                <Link
                  href="/setup"
                  className={cn(
                    buttonVariants({ variant: "default", size: "lg" }),
                  )}
                >
                  <Rocket />
                  Host a Game
                </Link>
                <Link
                  href="/history"
                  className={cn(
                    buttonVariants({ variant: "accent", size: "lg" }),
                  )}
                >
                  <History />
                  Game History
                </Link>
                <a
                  href="#how-it-works"
                  className={cn(
                    buttonVariants({ variant: "outline", size: "lg" }),
                  )}
                >
                  <Sparkles />
                  How It Works
                </a>
                <a
                  href="#design-system"
                  className={cn(
                    buttonVariants({ variant: "ghost", size: "lg" }),
                  )}
                >
                  <Palette />
                  Design System
                </a>
              </div>
            </div>

            {/* Two-screen preview card */}
            <div className="grid gap-4">
              <Card className="border-2 border-tb-navy bg-white">
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="blue">
                      <Tv className="size-3.5" />
                      Public TV View
                    </Badge>
                    <Badge variant="mint">Word Hidden</Badge>
                  </div>
                  <CardTitle className="pt-2 text-lg">
                    Round 3 • Maya&apos;s Turn
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex items-center justify-between rounded-xl bg-tb-cream px-4 py-3">
                    <div className="flex items-center gap-2.5 text-sm font-semibold text-tb-navy">
                      <Volume2 className="size-5 text-tb-blue" />
                      Pronunciation Ready
                    </div>
                    <div className="flex items-center gap-1.5 text-sm font-bold text-tb-orange">
                      <Timer className="size-4" />
                      45s
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                    <EyeOff className="size-4 text-tb-navy" />
                    Spelling stays hidden from the TV until the host reveals it.
                  </div>
                </CardContent>
              </Card>

              <Card className="border-2 border-tb-navy bg-white">
                <CardContent className="flex items-center justify-between gap-4 p-5">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Badge variant="orange">
                        <Smartphone className="size-3.5" />
                        Private Admin Phone
                      </Badge>
                    </div>
                    <p className="text-sm font-semibold text-tb-navy">
                      Full word, hints, timer &amp; steal controls
                    </p>
                  </div>
                  <Lock className="size-6 shrink-0 text-tb-blue" />
                </CardContent>
              </Card>
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="scroll-mt-8 space-y-5">
          <div className="space-y-1">
            <h2 className="font-display text-2xl font-extrabold text-tb-navy sm:text-3xl">
              Built for living rooms &amp; game nights
            </h2>
            <p className="text-base text-muted-foreground">
              No player accounts, no AI-generated words, and server-authoritative
              game state backed by Neon PostgreSQL.
            </p>
          </div>

          <div className="grid gap-5 md:grid-cols-3">
            <Card>
              <CardHeader>
                <div className="mb-2 flex size-12 items-center justify-center rounded-2xl bg-tb-blue/12 text-tb-blue">
                  <Tv className="size-6" />
                </div>
                <CardTitle>Shared TV Display</CardTitle>
                <CardDescription>
                  Built for 16:9 screens across the room. Pronounces each word
                  via browser speech synthesis while hiding the spelling until
                  reveal.
                </CardDescription>
              </CardHeader>
            </Card>

            <Card>
              <CardHeader>
                <div className="mb-2 flex size-12 items-center justify-center rounded-2xl bg-tb-orange/15 text-tb-orange">
                  <Smartphone className="size-6" />
                </div>
                <CardTitle>Private Phone Controller</CardTitle>
                <CardDescription>
                  One-hand mobile controls with 48px+ touch targets for timing,
                  progressive hints, judging, skips, undo, and reveals.
                </CardDescription>
              </CardHeader>
            </Card>

            <Card>
              <CardHeader>
                <div className="mb-2 flex size-12 items-center justify-center rounded-2xl bg-tb-mint/25 text-tb-navy">
                  <Trophy className="size-6" />
                </div>
                <CardTitle>Same-Word Steals</CardTitle>
                <CardDescription>
                  Missed words stay concealed so another player can jump in during
                  the 10-second volunteer window to steal for 50% points.
                </CardDescription>
              </CardHeader>
            </Card>
          </div>
        </section>

        {/* Word Reveal & Scoring Preview */}
        <section className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <Badge variant="lavender" className="w-fit">
                Typography Specimen
              </Badge>
              <CardTitle className="pt-1">
                Answer Reveal Display
              </CardTitle>
              <CardDescription>
                High-contrast oversized display typography reserved strictly for
                post-turn reveals on the TV screen.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="rounded-2xl border-2 border-tb-navy/15 bg-tb-cream p-6 text-center">
                <p className="text-xs font-bold uppercase tracking-widest text-tb-blue">
                  Sample Revealed Word
                </p>
                <p className="word-reveal-display mt-2 break-words">
                  HONEYCOMB
                </p>
                <p className="mt-2 text-sm text-muted-foreground">
                  A structure of hexagonal wax cells built by bees.
                </p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <Badge variant="mint" className="w-fit">
                Scoring Rules (PID §7)
              </Badge>
              <CardTitle className="pt-1">
                Points &amp; Hint Modifiers
              </CardTitle>
              <CardDescription>
                Fractional points round to the nearest whole number (with .5
                rounded upward). Successful steals always award 50% of base
                points.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      <th className="pb-2.5 pr-3">Tier</th>
                      <th className="pb-2.5 px-2">No Hint</th>
                      <th className="pb-2.5 px-2">Hint 1</th>
                      <th className="pb-2.5 px-2">Hint 2</th>
                      <th className="pb-2.5 pl-2">Steal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/70">
                    {SCORING_PREVIEW.map((row) => (
                      <tr key={row.difficulty} className="font-semibold">
                        <td className="py-3 pr-3">
                          <Badge variant={row.badgeVariant}>
                            {row.difficulty}
                          </Badge>
                        </td>
                        <td className="py-3 px-2 text-tb-navy">{row.noHint}</td>
                        <td className="py-3 px-2 text-tb-navy">{row.hintOne}</td>
                        <td className="py-3 px-2 text-tb-navy">{row.hintTwo}</td>
                        <td className="py-3 pl-2 text-tb-blue">{row.steal}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </section>

        <Separator />

        {/* Design System & Live Status */}
        <section id="design-system" className="scroll-mt-8 space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1">
              <h2 className="font-display text-2xl font-extrabold text-tb-navy sm:text-3xl">
                TipsyBee Design System
              </h2>
              <p className="text-base text-muted-foreground">
                Bright party palette, 48px minimum touch targets, and Neon
                PostgreSQL + Drizzle foundation.
              </p>
            </div>
            <TipsyBeeLogo size="sm" />
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {TIPSYBEE_COLORS.map((token) => (
              <div
                key={token.name}
                className="flex items-center gap-3.5 rounded-2xl border border-border bg-white p-3.5 tb-card-shadow"
              >
                <div
                  className={cn(
                    "flex size-12 shrink-0 items-center justify-center rounded-xl border border-tb-navy/15 text-[11px] font-bold",
                    token.textContrastClass,
                  )}
                  style={{ backgroundColor: token.hex }}
                >
                  Aa
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="truncate font-display text-sm font-bold text-tb-navy">
                      {token.name}
                    </span>
                    <code className="rounded bg-muted px-1.5 py-0.5 text-[11px] font-semibold text-tb-navy">
                      {token.hex}
                    </code>
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {token.purpose}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <SystemStatusCard />
        </section>

        {/* Footer */}
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-6 text-xs text-muted-foreground">
          <span>TipsyBee • Phase 1: Foundation &amp; Design System</span>
          <span>
            Source of truth: <code className="font-semibold text-tb-navy">TIPSYBEE_PID.md</code> (v1.1)
          </span>
        </footer>
      </div>
    </PublicShell>
  );
}
