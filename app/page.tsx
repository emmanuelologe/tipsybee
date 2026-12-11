import Link from "next/link";
import {
  EyeOff,
  Flame,
  History,
  Lock,
  Rocket,
  Smartphone,
  Sparkles,
  Timer,
  Tv,
  Volume2,
  Wine,
} from "lucide-react";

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
import { SCORING_PREVIEW } from "@/lib/design-tokens";
import { cn } from "@/lib/utils";

const TIPSY_RULES_PREVIEW = [
  {
    action: "Fumble an Easy word",
    note: "The shame penalty",
    penalty: "2 Shots",
    variant: "coral" as const,
  },
  {
    action: "Miss a Medium word",
    note: null,
    penalty: "1 Shot",
    variant: "orange" as const,
  },
  {
    action: "Miss a Hard word",
    note: null,
    penalty: "½ Shot",
    variant: "yellow" as const,
  },
  {
    action: "Botch a Steal",
    note: null,
    penalty: "1 Shot",
    variant: "coral" as const,
  },
  {
    action: "Nail a Steal",
    note: "Pick anyone in the room",
    penalty: "Assign 1 Shot",
    variant: "blue" as const,
  },
];

export default function WelcomePage() {
  return (
    <PublicShell headerBadge="The Outsidaz Edition">
      <div className="space-y-12">
        {/* Hero Banner */}
        <section className="relative overflow-hidden rounded-3xl border-2 border-tb-navy bg-tb-yellow p-6 sm:p-10 tb-card-shadow">
          <div className="grid items-center gap-8 lg:grid-cols-[1.2fr_0.8fr]">
            <div className="space-y-5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="default">Game Night Edition</Badge>
                <Badge variant="outline">Shared TV + Mobile Host</Badge>
              </div>

              <h1 className="font-display text-3xl font-extrabold tracking-tight text-tb-navy sm:text-5xl">
                Spell it right, or take a sip.
              </h1>

              <p className="max-w-xl text-base leading-relaxed text-tb-navy/90 sm:text-lg">
                TipsyBee turns your living room into a loud, chaotic spelling
                bee. The TV calls out the word, the spelling stays hidden until
                the host hits <strong>Reveal</strong>, and every fumble comes
                with a pour.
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
                      Word Spoken Aloud
                    </div>
                    <div className="flex items-center gap-1.5 text-sm font-bold text-tb-orange">
                      <Timer className="size-4" />
                      45s
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                    <EyeOff className="size-4 text-tb-navy" />
                    Spelling stays locked off the TV until the host reveals it.
                  </div>
                </CardContent>
              </Card>

              <Card className="border-2 border-tb-navy bg-white">
                <CardContent className="flex items-center justify-between gap-4 p-5">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Badge variant="orange">
                        <Smartphone className="size-3.5" />
                        Secret Host Phone
                      </Badge>
                    </div>
                    <p className="text-sm font-semibold text-tb-navy">
                      Full word, hints, steal alerts &amp; drink calls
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
              Built for loud living rooms
            </h2>
            <p className="text-base text-muted-foreground">
              No accounts, no app downloads. Put the game on the TV, run the
              chaos from your phone, and keep the drinks close.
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
                  Made for the big screen. Reads every word out loud with
                  definitions and masked clues while keeping the spelling locked
                  until the big Reveal.
                </CardDescription>
              </CardHeader>
            </Card>

            <Card>
              <CardHeader>
                <div className="mb-2 flex size-12 items-center justify-center rounded-2xl bg-tb-orange/15 text-tb-orange">
                  <Smartphone className="size-6" />
                </div>
                <CardTitle>Secret Host Phone</CardTitle>
                <CardDescription>
                  Control the room one-handed from your phone—start the clock,
                  drop hints, judge answers, trigger steals, and reveal the word
                  when the laughter dies down.
                </CardDescription>
              </CardHeader>
            </Card>

            <Card>
              <CardHeader>
                <div className="mb-2 flex size-12 items-center justify-center rounded-2xl bg-tb-coral/15 text-tb-coral">
                  <Flame className="size-6" />
                </div>
                <CardTitle>Steals &amp; Shots</CardTitle>
                <CardDescription>
                  Someone choked? Hit the red Steal alert while the word stays
                  hidden. Nail the steal for 50% points—and pick anyone in the
                  room to drink.
                </CardDescription>
              </CardHeader>
            </Card>
          </div>
        </section>

        {/* Tipsy Mode & Scoring Rules */}
        <section className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <Badge variant="coral" className="w-fit">
                <Wine className="size-3.5" />
                Tipsy Mode Rules
              </Badge>
              <CardTitle className="pt-1">
                Drink Penalties &amp; Steal Pours
              </CardTitle>
              <CardDescription>
                Every missed word comes with a pour—and stealing lets you point
                the finger.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="divide-y divide-border/70 rounded-2xl border border-border bg-tb-cream/65 px-4">
                {TIPSY_RULES_PREVIEW.map((rule) => (
                  <div
                    key={rule.action}
                    className="flex items-center justify-between gap-3 py-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-tb-navy">
                        {rule.action}
                      </p>
                      {rule.note ? (
                        <p className="text-xs font-medium text-muted-foreground">
                          {rule.note}
                        </p>
                      ) : null}
                    </div>
                    <Badge variant={rule.variant} className="shrink-0">
                      {rule.penalty}
                    </Badge>
                  </div>
                ))}
              </div>
              <p className="text-xs font-medium text-muted-foreground">
                Switch between Shots, Sips, or Clean Mode (Off) anytime in Game
                Setup.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <Badge variant="mint" className="w-fit">
                Scoring Rules
              </Badge>
              <CardTitle className="pt-1">
                Points &amp; Hint Modifiers
              </CardTitle>
              <CardDescription>
                Higher tiers pay bigger points, hints take a small cut, and
                successful steals always award 50% of base points.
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

        {/* Footer */}
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-6 text-xs font-medium text-muted-foreground">
          <span>TipsyBee • Spell loud. Sip responsibly.</span>
          <Link
            href="/setup"
            className="font-bold text-tb-navy hover:text-tb-blue hover:underline"
          >
            Start a room →
          </Link>
        </footer>
      </div>
    </PublicShell>
  );
}
