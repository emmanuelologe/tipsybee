export interface BrandColorToken {
  name: string;
  hex: string;
  cssVar: string;
  purpose: string;
  textContrastClass: string;
}

export const TIPSYBEE_COLORS: readonly BrandColorToken[] = [
  {
    name: "Sunshine Yellow",
    hex: "#FFD43B",
    cssVar: "--tb-yellow",
    purpose: "Primary brand colour",
    textContrastClass: "text-[#172554]",
  },
  {
    name: "Electric Blue",
    hex: "#3478F6",
    cssVar: "--tb-blue",
    purpose: "Secondary brand colour",
    textContrastClass: "text-white",
  },
  {
    name: "Tangerine Orange",
    hex: "#FF8736",
    cssVar: "--tb-orange",
    purpose: "Highlights and actions",
    textContrastClass: "text-white",
  },
  {
    name: "Soft Cream",
    hex: "#FFF9E9",
    cssVar: "--tb-cream",
    purpose: "Main background",
    textContrastClass: "text-[#172554]",
  },
  {
    name: "White",
    hex: "#FFFFFF",
    cssVar: "--tb-white",
    purpose: "Cards and surfaces",
    textContrastClass: "text-[#172554]",
  },
  {
    name: "Deep Navy",
    hex: "#172554",
    cssVar: "--tb-navy",
    purpose: "Primary text",
    textContrastClass: "text-white",
  },
  {
    name: "Mint Green",
    hex: "#69D6A5",
    cssVar: "--tb-mint",
    purpose: "Success states",
    textContrastClass: "text-[#172554]",
  },
  {
    name: "Coral",
    hex: "#FF6B6B",
    cssVar: "--tb-coral",
    purpose: "Errors and warnings",
    textContrastClass: "text-white",
  },
  {
    name: "Lavender",
    hex: "#A78BFA",
    cssVar: "--tb-lavender",
    purpose: "Secondary accents",
    textContrastClass: "text-white",
  },
] as const;

export interface ScoringPreviewRow {
  difficulty: "Easy" | "Medium" | "Hard";
  badgeVariant: "mint" | "yellow" | "coral";
  noHint: number;
  hintOne: number;
  hintTwo: number;
  steal: number;
}

export const SCORING_PREVIEW: readonly ScoringPreviewRow[] = [
  {
    difficulty: "Easy",
    badgeVariant: "mint",
    noHint: 10,
    hintOne: 8,
    hintTwo: 5,
    steal: 5,
  },
  {
    difficulty: "Medium",
    badgeVariant: "yellow",
    noHint: 20,
    hintOne: 15,
    hintTwo: 10,
    steal: 10,
  },
  {
    difficulty: "Hard",
    badgeVariant: "coral",
    noHint: 30,
    hintOne: 23,
    hintTwo: 15,
    steal: 15,
  },
] as const;
