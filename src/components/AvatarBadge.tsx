import type { AvatarId } from "../../shared/types";

interface AvatarBadgeProps {
  avatarId: AvatarId;
  color: string;
  size?: "sm" | "md" | "lg" | "xl";
}

const AVATAR_EMOJI: Record<AvatarId, string> = {
  panda: "🐼",
  fox: "🦊",
  owl: "🦉",
  otter: "🦦",
  koala: "🐨",
  cat: "🐱",
  dolphin: "🐬",
  butterfly: "🦋",
  hedgehog: "🦔",
  swan: "🦢",
  rabbit: "🐰",
  bee: "🐝",
};

const SIZE_CLASSES: Record<NonNullable<AvatarBadgeProps["size"]>, string> = {
  sm: "h-7 w-7 text-sm rounded-xl",
  md: "h-10 w-10 text-xl rounded-2xl",
  lg: "h-14 w-14 text-3xl rounded-2xl",
  xl: "h-20 w-20 text-4xl rounded-3xl",
};

export default function AvatarBadge({
  avatarId,
  color,
  size = "md",
}: AvatarBadgeProps) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center shadow-xs ring-2 ring-white transition-transform duration-200 hover:scale-105 select-none ${SIZE_CLASSES[size]}`}
      style={{
        background: `linear-gradient(145deg, #FFFFFF 0%, ${color}24 100%)`,
        border: `1.5px solid ${color}35`,
      }}
      aria-hidden="true"
    >
      <span className="leading-none drop-shadow-2xs">
        {AVATAR_EMOJI[avatarId] ?? "✨"}
      </span>
    </span>
  );
}
