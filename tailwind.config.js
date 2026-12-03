/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './app/**/*.{js,ts,jsx,tsx}',
    './App.tsx',
    './components/**/*.{js,ts,jsx,tsx}',
    './services/**/*.{js,ts,jsx,tsx}',
    './domain/**/*.{js,ts,jsx,tsx}',
    './hooks/**/*.{js,ts,jsx,tsx}',
    './lib/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    container: {
      center: true,
      padding: {
        DEFAULT: '1rem',
        sm: '1.5rem',
        lg: '2rem',
      },
    },
    extend: {
      colors: {
        brand: {
          50: '#FFF3ED',
          100: '#FFE2D4',
          200: '#FFC0A3',
          300: '#FF9B70',
          400: '#F37E50',
          500: '#E86A33',
          600: '#D65924',
          700: '#B3471D',
          800: '#8E391B',
          900: '#722F1A',
        },
        accent: {
          50: '#EDFCFD',
          100: '#D3F5F7',
          200: '#AEEAF0',
          300: '#7FD8E2',
          400: '#4DC2D1',
          500: '#2BAAB9',
          600: '#1E8A97',
          700: '#176F7A',
          800: '#145863',
          900: '#124A53',
        },
        success: '#1F9D66',
        warning: '#D97706',
        danger: '#DC2626',
        background: '#ffffff',
        charcoal: '#0E0E10',
      },
      fontFamily: {
        sans: ['Outfit', 'system-ui', 'sans-serif'],
        heading: ['Outfit', 'sans-serif'],
      },
      boxShadow: {
        card: '0 8px 24px rgba(15, 23, 42, 0.08)',
        'card-hover': '0 16px 40px rgba(15, 23, 42, 0.14)',
        glow: '0 0 20px rgba(232, 106, 51, 0.35)',
        'glow-lg': '0 0 40px rgba(232, 106, 51, 0.25)',
      },
      transitionTimingFunction: {
        standard: 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
      keyframes: {
        'fade-up': {
          '0%': { opacity: '0', transform: 'translateY(16px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'fade-in-soft': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
      },
      animation: {
        'fade-up': 'fade-up 400ms cubic-bezier(0.22, 1, 0.36, 1) both',
        'fade-in-soft': 'fade-in-soft 250ms ease both',
      },
    },
  },
  plugins: [],
};
