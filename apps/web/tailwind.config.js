/** @type {import('tailwindcss').Config} */
// Colour tokens are RGB channel triplets defined in src/app/globals.css, so opacity
// modifiers (bg-brand/20, text-muted/80, ...) work everywhere.
const token = (name) => `rgb(var(--${name}) / <alpha-value>)`;

module.exports = {
  darkMode: ['selector', '[data-theme="dark"]'],
  content: ['./src/**/*.{ts,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        base: token('bg-base'),
        surface: token('bg-surface'),
        elevated: token('bg-elevated'),
        glass: 'var(--bg-glass)',
        subtle: token('border-subtle'),
        strong: token('border-strong'),
        primary: token('text-primary'),
        secondary: token('text-secondary'),
        muted: token('text-muted'),
        inverse: token('text-inverse'),
        'on-brand': token('text-on-brand'),
        sunken: token('bg-sunken'),
        focus: token('border-focus'),
        link: token('text-link'),
        brand: {
          DEFAULT: token('brand-primary'),
          accent: token('brand-accent'),
          success: token('brand-success'),
          warning: token('brand-warning'),
          danger: token('brand-danger'),
          info: token('brand-info'),
          'accent-fill': token('brand-accent-fill'),
          'success-fill': token('brand-success-fill'),
          'warning-fill': token('brand-warning-fill'),
          'danger-fill': token('brand-danger-fill'),
          'info-fill': token('brand-info-fill'),
        },
      },
      backgroundImage: {
        'brand-gradient': 'var(--gradient-brand)',
        'brand-soft': 'var(--gradient-soft)',
        'bg-mesh': 'var(--gradient-mesh)',
      },
      boxShadow: {
        sm: 'var(--shadow-sm)',
        md: 'var(--shadow-md)',
        lg: 'var(--shadow-lg)',
        xl: 'var(--shadow-xl)',
        glow: 'var(--shadow-glow)',
        inset: 'var(--shadow-inset)',
      },
      borderRadius: {
        xl: 'var(--site-radius, 14px)',
        '2xl': '20px',
        '3xl': '28px',
        '4xl': '36px',
      },
      transitionDuration: {
        fast: 'var(--duration-fast)',
        base: 'var(--duration-base)',
        slow: 'var(--duration-slow)',
      },
      transitionTimingFunction: {
        standard: 'var(--ease-standard)',
        spring: 'var(--ease-spring)',
      },
      fontSize: {
        h1: ['clamp(2.75rem, 6.2vw, 5.25rem)', { lineHeight: '1.02', letterSpacing: '-0.025em', fontWeight: '400' }],
        h2: ['clamp(2.1rem, 4vw, 3.5rem)', { lineHeight: '1.08', letterSpacing: '-0.02em', fontWeight: '400' }],
        h3: ['clamp(1.35rem, 2.2vw, 1.75rem)', { lineHeight: '1.2', letterSpacing: '-0.01em', fontWeight: '500' }],
      },
      fontFamily: {
        sans: 'var(--font-body, Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif)',
        display: 'var(--font-heading, "Instrument Serif", Georgia, "Times New Roman", serif)',
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      keyframes: {
        'fade-up': {
          '0%': { opacity: '0', transform: 'translateY(18px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        marquee: {
          '0%': { transform: 'translateX(0)' },
          '100%': { transform: 'translateX(-50%)' },
        },
        float: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-12px)' },
        },
        drift: {
          '0%, 100%': { transform: 'translate3d(0,0,0) scale(1)' },
          '50%': { transform: 'translate3d(3%,-4%,0) scale(1.06)' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
      },
      animation: {
        'fade-up': 'fade-up 900ms cubic-bezier(0.16, 1, 0.3, 1) both',
        marquee: 'marquee 38s linear infinite',
        float: 'float 9s ease-in-out infinite',
        drift: 'drift 18s ease-in-out infinite',
        shimmer: 'shimmer 4s linear infinite',
      },
    },
  },
  plugins: [require('@tailwindcss/typography')],
};
