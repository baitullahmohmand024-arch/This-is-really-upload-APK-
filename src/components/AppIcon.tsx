import { useState } from 'react';
import { DEFAULT_APP_ICON_SRC } from '../lib/assets';

interface AppIconProps {
  src?: string;
  alt: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<AppIconProps['size']>, string> = {
  sm: 'h-11 w-11 rounded-xl',
  md: 'h-14 w-14 rounded-2xl',
  lg: 'h-20 w-20 rounded-2xl',
  xl: 'h-24 w-24 rounded-3xl',
};

export function AppIcon({ src, alt, size = 'md', className = '' }: AppIconProps) {
  const [failed, setFailed] = useState(false);
  const resolvedSrc = !failed && src ? src : DEFAULT_APP_ICON_SRC;

  return (
    <div
      className={`relative shrink-0 overflow-hidden border border-[#0D1930]/10 bg-[#0D1930] dark:border-white/12 ${SIZE_CLASSES[size]} ${className}`}
    >
      <img
        src={resolvedSrc}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => {
          if (!failed) setFailed(true);
        }}
        className="h-full w-full object-cover"
      />
    </div>
  );
}
