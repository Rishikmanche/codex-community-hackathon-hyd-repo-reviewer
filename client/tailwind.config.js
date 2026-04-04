/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#06111f',
        ink: '#091427',
        mist: '#eff4fb',
        brand: {
          50: '#eef7ff',
          100: '#dcecff',
          300: '#89c2ff',
          500: '#2b82f6',
          700: '#1f4eb9',
        },
        coral: {
          300: '#ffb29b',
          500: '#ff7a59',
        },
        mint: {
          300: '#9cf0d6',
          500: '#32c997',
        },
        gold: {
          300: '#f5d48e',
          500: '#dfa43a',
        },
        danger: {
          300: '#ff97b6',
          500: '#ff4d7a',
        },
      },
      fontFamily: {
        sans: ['"Manrope"', 'ui-sans-serif', 'system-ui'],
        display: ['"Space Grotesk"', 'ui-sans-serif', 'system-ui'],
      },
      boxShadow: {
        glass: '0 28px 90px rgba(7, 17, 31, 0.18)',
        glow: '0 20px 50px rgba(43, 130, 246, 0.25)',
      },
      keyframes: {
        float: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-10px)' },
        },
        appear: {
          '0%': { opacity: '0', transform: 'translateY(14px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        shimmer: {
          '0%': { backgroundPosition: '200% 0' },
          '100%': { backgroundPosition: '-200% 0' },
        },
      },
      animation: {
        float: 'float 6s ease-in-out infinite',
        appear: 'appear 600ms ease-out both',
        shimmer: 'shimmer 2.5s linear infinite',
      },
    },
  },
  plugins: [],
};
