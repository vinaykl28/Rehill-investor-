import React from 'react';
import logoDark from '../assets/redhill-logo-dark.svg';
import logoIvory from '../assets/redhill-logo-ivory.svg';

interface LogoProps {
  className?: string;
  light?: boolean;
}

export default function Logo({ className = '', light = false }: LogoProps) {
  return (
    <img
      src={light ? logoIvory : logoDark}
      alt="Red Hill Infra Pvt Ltd"
      className={`h-11 sm:h-14 w-auto object-contain select-none ${className}`}
      draggable={false}
    />
  );
}
