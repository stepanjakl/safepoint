/** @type {import("prettier").Config} */
const config = {
  singleQuote: true,
  plugins: ['prettier-plugin-tailwindcss'],
  overrides: [{ files: '*.css', options: { printWidth: 100 } }],
};

export default config;
