import { cn } from "@/lib/utils";
import type { Rep } from "@/lib/types";

const initials = (name: string) =>
  name
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

export function RepAvatar({ rep, size = "md" }: { rep: Rep; size?: "sm" | "md" | "lg" }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white",
        size === "sm" && "size-7 text-xs",
        size === "md" && "size-9 text-sm",
        size === "lg" && "size-14 text-lg",
      )}
      style={{ backgroundColor: rep.avatarColor }}
      aria-hidden
    >
      {initials(rep.name)}
    </span>
  );
}
