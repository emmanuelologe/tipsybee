import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import WelcomePage from "@/app/page";

describe("WelcomePage landing copy & rules", () => {
  it("renders party-game copy, Tipsy Mode rules, and omits Phase 1 dev artifacts", () => {
    const html = renderToStaticMarkup(<WelcomePage />);

    expect(html).toContain("Game Night Edition");
    expect(html).toContain("Spell it right, or take a sip.");
    expect(html).toContain("Built for loud living rooms");
    expect(html).toContain("Shared TV Display");
    expect(html).toContain("Secret Host Phone");
    expect(html).toContain("Steals &amp; Shots");

    expect(html).toContain("Tipsy Mode Rules");
    expect(html).toContain("Fumble an Easy word");
    expect(html).toContain("2 Shots");
    expect(html).toContain("½ Shot");
    expect(html).toContain("Assign 1 Shot");
    expect(html).toContain("Clean Mode (Off)");
    expect(html).toContain("Points &amp; Hint Modifiers");
    expect(html).toContain("TipsyBee • Spell loud. Sip responsibly.");

    expect(html).not.toContain("Phase 1");
    expect(html).not.toContain("Design System");
    expect(html).not.toContain("Typography Specimen");
    expect(html).not.toContain("PID §7");
    expect(html).not.toContain("Neon PostgreSQL");
    expect(html).not.toContain("10-second");
  });
});
