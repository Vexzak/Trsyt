/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        ivory: '#FFE9F0',
        paper: '#FFFFFF',
        cream: '#FFF0F5',
        beige: '#FFD9E6',
        sand: '#FFBDD4',
        ink: '#4A2236',
        muted: '#80496A',
        wine: { DEFAULT: '#C72A63', dark: '#A31F50' },
        blush: '#FFD6E5',
        petal: '#FF9CC0',
        candy: '#E9548C',
        sunny: '#FFF36B',
        brick: '#A3242B',
        // rose 500+ is the primary raspberry
        rose: {
          50: '#FFF0F4',
          100: '#FFDCE6',
          200: '#FBC1D2',
          300: '#F7A3BC',
          400: '#E86C93',
          500: '#D6336C',
          600: '#C72A63',
          700: '#A31F50',
          800: '#801840',
          900: '#520E2C'
        },
        sage: {
          50: '#F2F4EF',
          100: '#E3E8DC',
          200: '#C8D1BC',
          300: '#A9B79A',
          400: '#8A9A7B',
          500: '#6F8060',
          600: '#58674C',
          700: '#43503B'
        },
        charcoal: {
          DEFAULT: '#3F1729',
          light: '#5C2E43',
          muted: '#80546A'
        },
        gold: {
          400: '#C9974A',
          500: '#A97B33',
          600: '#85601F'
        }
      },
      fontFamily: {
        serif: ['Fredoka', 'ui-rounded', 'system-ui', 'sans-serif'],
        script: ['Fredoka', 'ui-rounded', 'system-ui', 'sans-serif'],
        sans: ['Nunito', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif']
      },
      boxShadow: {
        soft: '0 4px 0 rgba(163, 31, 80, 0.22)',
        card: '0 4px 0 rgba(233, 84, 140, 0.22)',
        lift: '0 7px 0 rgba(163, 31, 80, 0.22)'
      },
      borderRadius: {
        print: '18px',
        field: '20px',
        card: '28px',
        sheet: '36px',
        '4xl': '2rem'
      },
      keyframes: {
        'fade-in': {
          from: { opacity: '0' },
          to: { opacity: '1' }
        },
        'slide-up': {
          from: { opacity: '0', transform: 'translateY(14px)' },
          to: { opacity: '1', transform: 'translateY(0)' }
        },
        'scale-in': {
          from: { opacity: '0', transform: 'scale(0.97)' },
          to: { opacity: '1', transform: 'scale(1)' }
        }
      },
      animation: {
        'fade-in': 'fade-in 0.25s ease-out',
        'slide-up': 'slide-up 0.3s ease-out',
        'scale-in': 'scale-in 0.2s ease-out'
      }
    }
  },
  plugins: []
};
