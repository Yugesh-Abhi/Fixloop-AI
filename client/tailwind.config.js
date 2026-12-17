/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        obsidian: {
          950: '#07080D',
          900: '#0B0D14',
          850: '#0F121C',
          800: '#141826',
          700: '#1C2135',
        },
        violetAccent: {
          DEFAULT: '#7C5CFF',
          secondary: '#8B75FF',
          muted: '#5B42C7',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        glow: '0 0 32px -8px rgba(124, 92, 255, 0.45)',
        glass: '0 8px 32px rgba(0, 0, 0, 0.4)',
      },
      keyframes: {
        auroraFloat: {
          '0%, 100%': { transform: 'translate3d(0, 0, 0) scale(1)' },
          '50%': { transform: 'translate3d(2%, -2%, 0) scale(1.04)' },
        },
        pulseSoft: {
          '0%, 100%': { opacity: '0.45' },
          '50%': { opacity: '0.9' },
        },
      },
      animation: {
        aurora: 'auroraFloat 16s ease-in-out infinite',
        'pulse-soft': 'pulseSoft 2.4s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
