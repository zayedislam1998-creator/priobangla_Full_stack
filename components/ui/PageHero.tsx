import React from 'react';
import clsx from 'clsx';
import Button from './Button';

interface PageHeroProps {
  title: string;
  subtitle?: string;
  primaryAction?: {
    label: string;
    onClick: () => void;
  };
  secondaryAction?: {
    label: string;
    onClick: () => void;
  };
  className?: string;
}

const PageHero: React.FC<PageHeroProps> = ({
  title,
  subtitle,
  primaryAction,
  secondaryAction,
  className,
}) => (
  <section
    className={clsx(
      'rounded-3xl border border-brand-100 bg-gradient-to-br from-white to-brand-50/40 px-6 py-12 shadow-card md:px-10',
      className,
    )}
  >
    <div className="max-w-3xl">
      <h1 className="text-h1 font-bold text-slate-900">{title}</h1>
      {subtitle && <p className="mt-4 text-body text-slate-600">{subtitle}</p>}
      {(primaryAction || secondaryAction) && (
        <div className="mt-8 flex flex-wrap gap-3">
          {primaryAction && <Button onClick={primaryAction.onClick}>{primaryAction.label}</Button>}
          {secondaryAction && (
            <Button variant="outline" onClick={secondaryAction.onClick}>
              {secondaryAction.label}
            </Button>
          )}
        </div>
      )}
    </div>
  </section>
);

export default PageHero;
