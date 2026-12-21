/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        stadium: {
          950: '#040812',
          900: '#070e1d',
          850: '#0b1529',
          800: '#101d35',
          700: '#1a2b4a',
        },
        emerald: {
          glow: '#10b981',
          bright: '#34d399',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['Space Grotesk', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'monospace'],
      },
      boxShadow: {
        glow: '0 0 28px -6px rgba(16, 185, 129, 0.35)',
        'glow-sm': '0 0 14px -4px rgba(16, 185, 129, 0.3)',
      },
      animation: {
        'pulse-live': 'pulseLive 1.8s ease-in-out infinite',
        'ball-in': 'ballIn 0.35s cubic-bezier(0.16, 1, 0.3, 1)',
      },
      keyframes: {
        pulseLive: {
          '0%, 100%': { opacity: '1', transform: 'scale(1)' },
          '50%': { opacity: '0.45', transform: 'scale(0.92)' },
        },
        ballIn: {
          '0%': { opacity: '0', transform: 'translateY(-10px) scale(0.98)' },
          '100%': { opacity: '1', transform: 'translateY(0) scale(1)' },
        },
      },
    },
  },
  plugins: [],
};
