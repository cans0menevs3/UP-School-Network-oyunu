interface SnowCapProps {
  visible?: boolean;
  variant?: "primary" | "light";
}

/**
 * Subtle, cozy snowdrift accent perched neatly on the top edge of buttons.
 */
export default function SnowCap({
  visible = true,
  variant = "primary",
}: SnowCapProps) {
  if (!visible) return null;

  const fill = variant === "primary" ? "#FFFFFF" : "#E0F0FF";

  return (
    <svg
      viewBox="0 0 120 14"
      preserveAspectRatio="none"
      aria-hidden="true"
      className="pointer-events-none absolute -top-[3px] left-3 right-3 h-3 w-[calc(100%-24px)] drop-shadow-2xs"
    >
      <path
        d="M2,5 C10,1 18,1 27,4 C36,7 45,1 58,3 C71,5 80,1 93,4 C104,6 112,2 118,5 C115,9 107,10 99,7 C91,4 82,11 72,8 C61,5 52,11 41,7 C31,4 22,10 13,7 C7,5 4,7 2,5 Z"
        fill={fill}
        opacity={variant === "primary" ? "0.92" : "0.95"}
      />
    </svg>
  );
}
