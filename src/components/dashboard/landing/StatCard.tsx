import { ReactNode } from "react";
import { TrendingUp, TrendingDown } from "lucide-react";

interface StatsCardProps {
  title: string;
  value: string | number;
  subtitle?: ReactNode;
  trend?: "up" | "down" | "neutral" | "none";
  icon?: ReactNode;
  isLoading?: boolean;
  accentColor?: string;
}

export const StatsCard = ({
  title,
  value,
  subtitle,
  trend,
  icon,
  isLoading,
  accentColor = "#087f70",
}: StatsCardProps) => {
  const showTrendIcon = trend === "up" || trend === "down";
  const TrendIcon = trend === "up" ? TrendingUp : TrendingDown;
  const trendColor =
    trend === "up"
      ? "text-[#087f70]"
      : trend === "down"
        ? "text-[#d33d44]"
        : "text-[#84908a]";

  return (
    <div className="flex flex-col justify-between rounded-[14px] border border-black/[0.06] bg-white p-5 shadow-[0_2px_12px_rgba(0,0,0,0.03)]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[13px] font-medium text-[#68726d]">{title}</p>
          {isLoading ? (
            <div className="h-7 w-16 mt-2 animate-pulse rounded-[6px] bg-[#f0f2f1]" />
          ) : (
            <p className="text-[26px] font-bold leading-none text-[#0b100e] mt-2 truncate">
              {value}
            </p>
          )}
        </div>
        {icon && (
          <div
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
            style={{ backgroundColor: `${accentColor}15` }}
          >
            {icon}
          </div>
        )}
      </div>

      {subtitle && (
        <div className={`flex items-center gap-1.5 text-[12px] mt-4 ${trendColor}`}>
          {showTrendIcon && <TrendIcon className="size-3.5 shrink-0" strokeWidth={2.5} />}
          {isLoading ? (
            <div className="h-3 w-24 animate-pulse rounded-[4px] bg-[#f0f2f1]" />
          ) : (
            <span className="text-[12px] text-[#84908a]">{subtitle}</span>
          )}
        </div>
      )}
    </div>
  );
};
