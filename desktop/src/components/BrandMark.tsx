import { cn } from '../lib/utils';

interface BrandMarkProps {
  size?: number;
  className?: string;
}

export function BrandMark({ size = 28, className }: BrandMarkProps) {
  return (
    <span
      className={cn('brand-mark', className)}
      style={{ width: size, height: size, borderRadius: Math.max(7, Math.round(size * 0.29)) }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 38 38" width={Math.round(size * 0.68)} height={Math.round(size * 0.68)} fill="none">
        <path
          d="M19 3.5c1.3 8.4 6.1 13.2 15.5 15.5-9.4 2.3-14.2 7.1-15.5 15.5C17.7 26.1 12.9 21.3 3.5 19 12.9 16.7 17.7 11.9 19 3.5Z"
          fill="#071124"
        />
        <circle cx="28.5" cy="8.5" r="2.3" fill="#071124" opacity=".85" />
      </svg>
    </span>
  );
}
