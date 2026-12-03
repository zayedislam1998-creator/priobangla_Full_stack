import React from 'react';
import clsx from 'clsx';

interface SectionHeaderProps {
  title: string;
  description?: string;
  eyebrow?: string;
  align?: 'left' | 'center';
  className?: string;
}

const SectionHeader: React.FC<SectionHeaderProps> = ({
  title,
  description,
  eyebrow,
  align = 'left',
  className,
}) => (
  <div className={clsx(align === 'center' ? 'text-center' : 'text-left', className)}>
    {eyebrow && (
      <p className="mb-2 text-xs font-bold uppercase tracking-[0.2em] text-brand-600">{eyebrow}</p>
    )}
    <h2 className="text-h3 font-bold text-slate-900">{title}</h2>
    {description && <p className="mt-3 text-small text-slate-600">{description}</p>}
  </div>
);

export default SectionHeader;
