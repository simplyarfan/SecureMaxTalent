import { BRAND_RED, MARK_PATHS, MARK_TRANSFORM, MARK_VIEWBOX } from "@/lib/brand-mark";

interface BrandMarkProps {
  size: number;
}

/** The SecureMax mark for next/og image routes (icons and link previews). */
export function BrandMark({ size }: BrandMarkProps) {
  return (
    <svg width={size} height={size} viewBox={MARK_VIEWBOX} fill={BRAND_RED} xmlns="http://www.w3.org/2000/svg">
      <g transform={MARK_TRANSFORM} stroke="none">
        {MARK_PATHS.map((d) => (
          <path key={d.slice(0, 16)} d={d} />
        ))}
      </g>
    </svg>
  );
}
