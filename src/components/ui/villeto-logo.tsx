import Image from "next/image";
import { cn } from "@/lib/utils";

interface VilletoLogoProps {
  showWordmark?: boolean;
  inverted?: boolean;
  iconWidth?: number;
  iconHeight?: number;
  className?: string;
  wordmarkClassName?: string;
  priority?: boolean;
}

export function VilletoLogo({
  showWordmark = true,
  inverted = false,
  iconWidth = 28,
  iconHeight = 22,
  className,
  wordmarkClassName,
  priority = true,
}: VilletoLogoProps) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <Image
        src="/images/Villeto.svg"
        alt={showWordmark ? "" : "Villeto"}
        aria-hidden={showWordmark ? true : undefined}
        width={iconWidth}
        height={iconHeight}
        className="object-contain shrink-0"
        priority={priority}
      />
      {showWordmark && (
        <span
          className={cn(
            "text-[20px] font-semibold tracking-[-0.04em] leading-none",
            inverted ? "text-white" : "text-[#0b100e]",
            wordmarkClassName,
          )}
        >
          Villeto
        </span>
      )}
    </span>
  );
}
