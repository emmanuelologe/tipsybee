import { cn } from "@/lib/utils";

interface TipsyBeeLogoProps {
  size?: "sm" | "md" | "lg";
  showTagline?: boolean;
  className?: string;
}

const SIZE_CONFIG = {
  sm: {
    mark: "size-9",
    title: "text-xl",
    tagline: "text-xs",
  },
  md: {
    mark: "size-11",
    title: "text-2xl",
    tagline: "text-xs",
  },
  lg: {
    mark: "size-14",
    title: "text-3xl sm:text-4xl",
    tagline: "text-sm",
  },
} as const;

export function TipsyBeeLogo({
  size = "md",
  showTagline = false,
  className,
}: TipsyBeeLogoProps) {
  const styles = SIZE_CONFIG[size];

  return (
    <div className={cn("inline-flex items-center gap-3", className)}>
      <div
        className={cn(
          "relative flex shrink-0 items-center justify-center rounded-2xl border-2 border-tb-navy bg-tb-yellow shadow-sm",
          styles.mark,
        )}
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 48 48"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="size-3/4"
        >
          {/* Wings */}
          <ellipse
            cx="17"
            cy="15"
            rx="7"
            ry="5"
            transform="rotate(-24 17 15)"
            fill="#FFFFFF"
            stroke="#172554"
            strokeWidth="2.5"
          />
          <ellipse
            cx="31"
            cy="15"
            rx="7"
            ry="5"
            transform="rotate(24 31 15)"
            fill="#FFFFFF"
            stroke="#172554"
            strokeWidth="2.5"
          />
          {/* Body */}
          <ellipse
            cx="24"
            cy="27"
            rx="11"
            ry="9.5"
            fill="#FFD43B"
            stroke="#172554"
            strokeWidth="2.5"
          />
          {/* Stripes */}
          <path
            d="M16.5 23.5H31.5"
            stroke="#172554"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <path
            d="M15.5 29.5H32.5"
            stroke="#172554"
            strokeWidth="3"
            strokeLinecap="round"
          />
          {/* Rosy party cheek / stinger accent */}
          <circle cx="29" cy="24" r="1.8" fill="#3478F6" />
          <path
            d="M13 27L9.5 27"
            stroke="#FF8736"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </svg>
      </div>

      <div className="flex flex-col">
        <span
          className={cn(
            "font-display font-extrabold leading-none tracking-tight text-tb-navy",
            styles.title,
          )}
        >
          Tipsy<span className="text-tb-blue">Bee</span>
        </span>
        {showTagline ? (
          <span
            className={cn(
              "mt-1 font-medium text-muted-foreground",
              styles.tagline,
            )}
          >
            Party Spelling Game
          </span>
        ) : null}
      </div>
    </div>
  );
}
