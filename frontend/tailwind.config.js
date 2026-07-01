/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },
      colors: {
        brand: {
          50:  '#fdf4ff',
          100: '#f3e0ff',
          200: '#e9c7ff',
          300: '#d899ff',
          400: '#c165ff',
          500: '#B13BFF',
          600: '#9620e0',
          700: '#7a10be',
          800: '#620e99',
          900: '#471396',
          950: '#2a0760',
        },
        gold: {
          300: '#ffe566',
          400: '#ffd700',
          500: '#FFCC00',
          600: '#e6b800',
          700: '#c99f00',
        },
        ink: {
          900: '#090040',
          800: '#0d0054',
          700: '#140070',
          600: '#1c0090',
        },
        surface: {
          0:   '#090040',
          1:   'rgba(255,255,255,0.03)',
          2:   'rgba(255,255,255,0.05)',
          3:   'rgba(255,255,255,0.08)',
        },
      },
      backgroundImage: {
        'brand-gradient': 'linear-gradient(135deg, #471396 0%, #B13BFF 100%)',
        'gold-gradient':  'linear-gradient(135deg, #FFCC00 0%, #f5a623 100%)',
        'glass':          'linear-gradient(135deg, rgba(255,255,255,0.05) 0%, rgba(255,255,255,0.02) 100%)',
      },
      boxShadow: {
        'glow-brand': '0 0 20px rgba(177,59,255,0.3), 0 0 60px rgba(177,59,255,0.1)',
        'glow-sm':    '0 0 12px rgba(177,59,255,0.2)',
        'glow-gold':  '0 0 20px rgba(255,204,0,0.3)',
        'card':       '0 2px 20px rgba(0,0,0,0.4), inset 0 1px 0 rgba(255,255,255,0.04)',
        'card-hover': '0 4px 32px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.06)',
        'sidebar':    '2px 0 20px rgba(0,0,0,0.5)',
      },
      animation: {
        'fade-up':    'fadeUp 0.4s cubic-bezier(0.16,1,0.3,1) both',
        'fade-in':    'fadeIn 0.3s ease both',
        'slide-in':   'slideIn 0.25s cubic-bezier(0.16,1,0.3,1) both',
        'scale-in':   'scaleIn 0.2s cubic-bezier(0.16,1,0.3,1) both',
        'shimmer':    'shimmer 1.8s linear infinite',
        'pulse-dot':  'pulseDot 2s ease-in-out infinite',
        'spin-slow':  'spin 4s linear infinite',
      },
      keyframes: {
        fadeUp: {
          from: { opacity: 0, transform: 'translateY(12px)' },
          to:   { opacity: 1, transform: 'translateY(0)' },
        },
        fadeIn: {
          from: { opacity: 0 },
          to:   { opacity: 1 },
        },
        slideIn: {
          from: { opacity: 0, transform: 'translateY(-8px) scale(0.97)' },
          to:   { opacity: 1, transform: 'translateY(0) scale(1)' },
        },
        scaleIn: {
          from: { opacity: 0, transform: 'scale(0.94)' },
          to:   { opacity: 1, transform: 'scale(1)' },
        },
        shimmer: {
          from: { backgroundPosition: '-200% 0' },
          to:   { backgroundPosition: '200% 0' },
        },
        pulseDot: {
          '0%,100%': { opacity: 1,   transform: 'scale(1)' },
          '50%':     { opacity: 0.5, transform: 'scale(0.85)' },
        },
      },
    },
  },
  plugins: [],
};
