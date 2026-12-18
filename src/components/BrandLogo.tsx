import React from 'react';

interface BrandLogoProps {
  compact?: boolean;
  accentColor?: string;
  inverted?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  compact = false,
  accentColor = '#0f766e',
  inverted = false,
  size = 'md',
}) => {
  const iconBox =
    size === 'sm' ? 'w-8 h-8 rounded-xl' : size === 'lg' ? 'w-11 h-11 rounded-2xl' : 'w-9 h-9 rounded-xl';
  const textSize =
    size === 'sm' ? 'text-base' : size === 'lg' ? 'text-2xl' : 'text-lg';

  return (
    <div className="inline-flex items-center gap-2.5 select-none shrink-0">
      <div
        className={`${iconBox} flex items-center justify-center shadow-xs shrink-0`}
        style={{ backgroundColor: accentColor }}
      >
        <svg
          viewBox="0 0 32 32"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="w-[62%] h-[62%]"
          aria-hidden="true"
        >
          {/* Acoustic wave G monogram */}
          <path
            d="M22.5 11.2C20.9 8.7 18.2 7.2 15.1 7.2C10.2 7.2 6.5 11.1 6.5 16C6.5 20.9 10.2 24.8 15.1 24.8C19.5 24.8 23.1 21.8 23.5 17.5H16"
            stroke="#FFFFFF"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="24.2" cy="8.5" r="2.1" fill="#99F6E4" />
        </svg>
      </div>
      {!compact && (
        <span
          className={`${textSize} font-bold tracking-[0.06em] font-display whitespace-nowrap ${
            inverted ? 'text-white' : 'text-slate-900 dark:text-white'
          }`}
        >
          GUNJAN
        </span>
      )}
    </div>
  );
};
