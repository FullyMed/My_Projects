/** @type {import('tailwindcss').Config} */

export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  // hover: styles only apply on devices that can really hover, so a tap on a
  // phone doesn't leave a button stuck in its hover state.
  future: {
    hoverOnlyWhenSupported: true,
  },
  theme: {
    screens: {
      xs: '475px',
      sm: '640px',
      md: '768px',
      lg: '1024px',
      xl: '1280px',
      '2xl': '1536px',
    },
    extend: {
      fontFamily: {
        sans: ['Plus Jakarta Sans', 'sans-serif'],
        /* Page titles, big numbers and headlines. */
        display: ['Funnel Display', 'Plus Jakarta Sans', 'sans-serif'],
      },
      colors: {
        /* Text, buttons and beads take their colour from the surface they sit on. */
        ...Object.fromEntries(
          ['fg', 'on-fg', 'bead', 'danger'].map((n) => [n, `rgb(var(--${n}) / <alpha-value>)`])
        ),
        /* The theme's own colours, one set per theme (see src/index.css). */
        land: Object.fromEntries(
          ['bg', 'ink', 'glow', 'lit', 'goal', 'task', 'panel'].map((n) => [n, `rgb(var(--land-${n}) / <alpha-value>)`])
        ),
      },
      minHeight: {
        dvh: '100dvh',
      },
      height: {
        dvh: '100dvh',
      },
    },
  },
  plugins: [],
};
