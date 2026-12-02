import { BRAND_NAME } from "@/lib/site-content";
import { SITE_LOGO } from "@/lib/site-icons";

interface BrandMarkProps {
  className?: string;
  nameClassName?: string;
  iconClassName?: string;
}

export function BrandMark({
  className = "",
  nameClassName = "font-serif-heading font-bold text-xl text-slate-800",
  iconClassName = "h-8 w-8 rounded-lg",
}: BrandMarkProps) {
  return (
    <div className={`flex items-center gap-2 ${className}`}>
      {/* Empty alt: the brand name is already in the adjacent text (PP-266). */}
      {/* eslint-disable-next-line @next/next/no-img-element -- static public logo; images.unoptimized is on */}
      <img
        src={SITE_LOGO}
        alt=""
        width={32}
        height={32}
        className={iconClassName}
      />
      <span className={nameClassName}>{BRAND_NAME}</span>
    </div>
  );
}
