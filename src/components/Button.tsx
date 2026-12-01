import React from 'react';
import { cn } from '../lib/utils';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger';
  size?: 'sm' | 'md' | 'lg';
}

/**
 * Reusable Button Component
 * Used throughout the application for consistent Glassmorphism styling
 */
export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', ...props }, ref) => {
    const baseStyles =
      'font-semibold rounded-xl transition-all focus:outline-none focus:ring-2 focus:ring-purple-500/40 focus:ring-offset-1';

    const variants = {
      primary:
        'bg-purple-700 text-white hover:bg-purple-600 shadow-[0_8px_20px_-6px_rgba(109,40,217,0.48)]',
      secondary:
        'bg-white/75 text-[#1e1b4b] border border-white/80 hover:bg-white/90 shadow-sm',
      danger:
        'bg-rose-600 text-white hover:bg-rose-500 shadow-[0_8px_20px_-6px_rgba(244,63,94,0.45)]',
    };

    const sizes = {
      sm: 'px-3 py-1.5 text-sm',
      md: 'px-4 py-2 text-sm',
      lg: 'px-6 py-3 text-base',
    };

    return (
      <button
        ref={ref}
        className={cn(baseStyles, variants[variant], sizes[size], className)}
        {...props}
      />
    );
  }
);

Button.displayName = 'Button';
