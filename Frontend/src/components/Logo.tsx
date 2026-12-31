import React from 'react';
import logoDark from '../assets/redhill-logo-dark.svg';
import logoIvory from '../assets/redhill-logo-ivory.svg';
import logoChampagne from '../assets/redhill-logo-champagne.svg';

interface LogoProps {
  className?: string;
  light?: boolean;
  variant?: 'dark' | 'ivory' | 'champagne';
}

export default function Logo({ className = '', light = false, variant }: LogoProps) {
  const resolvedVariant = variant || (light ? 'ivory' : 'dark');
  const src =
    resolvedVariant === 'champagne'
      ? logoChampagne
      : resolvedVariant === 'ivory'
      ? logoIvory
      : logoDark;

  return (
    <img
      src={src}
      alt="Red Hill Infra Pvt Ltd"
      className={`h-11 sm:h-13 w-auto object-contain select-none ${className}`}
      draggable={false}
    />
  );
}
