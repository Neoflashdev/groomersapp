/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        accent: {
          50: '#effaf8', 100: '#d7f2ee', 200: '#b0e4dd', 300: '#7fcfc6', 400: '#4bb3aa',
          500: '#2c978f', 600: '#1f7a74', 700: '#1c625e', 800: '#1a4f4c', 900: '#173f3d',
        },
      },
      fontSize: { base: ['1rem', '1.5rem'] },
    },
  },
  plugins: [],
};
