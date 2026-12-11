import React from 'react';
import clsx from 'clsx';

interface SectionHeaderProps {
  title: string;
  description?: string;
  eyebrow?: string;
  align?: 'left' | 'center';
  compactMobile?: boolean;
  className?: string;
}

const SectionHeader: React.FC<SectionHeaderProps> = ({
  title,
  description,
  eyebrow,
  align = 'left',
  compactMobile = false,
  className,
}) => (
  <div className={clsx(align === 'center' ? 'text-center' : 'text-left', className)}>
    {eyebrow && (
      <p className={clsx(
        'text-[10px] sm:text-xs font-bold uppercase tracking-[0.18em] sm:tracking-[0.2em] text-brand-600',
        compactMobile ? 'hidden sm:block mb-1.5 sm:mb-2' : 'mb-1 sm:mb-2',
      )}>
        {eyebrow}
      </p>
    )}
    <h2 className={clsx(
      'font-bold text-slate-900',
      compactMobile ? 'text-xl sm:text-h3 leading-tight' : 'text-xl sm:text-h3 leading-tight',
    )}>
      {title}
    </h2>
    {description && (
      <p className={clsx(
        'text-slate-600',
        compactMobile
          ? 'mt-0.5 text-[11px] truncate sm:whitespace-normal sm:mt-2.5 sm:text-small'
          : 'mt-1.5 sm:mt-3 text-xs sm:text-small',
      )}>
        {description}
      </p>
    )}
  </div>
);

export default SectionHeader;
