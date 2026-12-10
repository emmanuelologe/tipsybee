import { ImageResponse } from "next/og";

export const size = {
  width: 180,
  height: 180,
};

export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#FFD43B",
          borderRadius: 36,
          border: "10px solid #172554",
        }}
      >
        <svg
          width="126"
          height="126"
          viewBox="0 0 64 64"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <ellipse
            cx="23"
            cy="20.5"
            rx="8"
            ry="6"
            fill="#FFFFFF"
            stroke="#172554"
            strokeWidth="3.5"
          />
          <ellipse
            cx="41"
            cy="20.5"
            rx="8"
            ry="6"
            fill="#FFFFFF"
            stroke="#172554"
            strokeWidth="3.5"
          />
          <path
            d="M17.5 36.5H11"
            stroke="#FF8736"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <ellipse
            cx="33"
            cy="36.5"
            rx="15"
            ry="12.5"
            fill="#FFD43B"
            stroke="#172554"
            strokeWidth="3.75"
          />
          <path
            d="M22.5 32.5H43.5"
            stroke="#172554"
            strokeWidth="4.25"
            strokeLinecap="round"
          />
          <path
            d="M21 40.5H45"
            stroke="#172554"
            strokeWidth="4.25"
            strokeLinecap="round"
          />
          <circle cx="40.5" cy="32.5" r="2.6" fill="#3478F6" />
        </svg>
      </div>
    ),
    {
      ...size,
    },
  );
}
