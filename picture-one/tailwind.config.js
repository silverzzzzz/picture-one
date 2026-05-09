/** @type {import('tailwindcss').Config} */
export default {
  content: ['./src/renderer/index.html', './src/renderer/src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        notion: {
          ink: '#37352f',
          muted: '#787774',
          line: '#e9e9e7',
          paper: '#ffffff',
          canvas: '#f7f6f3',
          hover: '#f1f1ef'
        }
      },
      boxShadow: {
        notion: '0 1px 2px rgba(15, 15, 15, 0.06), 0 4px 12px rgba(15, 15, 15, 0.04)'
      }
    }
  },
  plugins: []
}
