const config = {
  plugins: {
    '@tailwindcss/postcss': {},
    ...(process.env.NODE_ENV === 'production'
      ? {}
      : { 'postcss-light-dark': {} }),
  },
};

export default config;
