/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      colors: {
        ink: {
          950: '#101714',
          900: '#17201E',
          800: '#202B28',
          700: '#34413B',
        },
        canvas: {
          DEFAULT: '#F5F6F3',
          subtle: '#F0F2EE',
          border: '#DFE4DE',
        },
        accent: {
          50: '#EDF6F1',
          100: '#D9EAE0',
          200: '#B7D6C5',
          300: '#8AB9A1',
          400: '#56A486',
          500: '#328D70',
          600: '#197E68',
          700: '#12634F',
          800: '#174C3F',
        },
      },
    },
  },
  plugins: [],
};
