import React from 'react';
import clsx from 'clsx';

type CardVariant = 'default' | 'elevated' | 'bordered';

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: CardVariant;
}

const variantClasses: Record<CardVariant, string> = {
  default: 'bg-white shadow-card',
  elevated: 'bg-white shadow-card hover:shadow-card-hover transition-shadow duration-300',
  bordered: 'bg-white border border-slate-200 shadow-sm',
};

const Card: React.FC<CardProps> = ({ className, variant = 'default', ...props }) => (
  <div className={clsx('rounded-2xl', variantClasses[variant], className)} {...props} />
);

export default Card;
