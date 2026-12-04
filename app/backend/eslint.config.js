const js = require('@eslint/js');
const globals = require('globals');

/**
 * Configuración ESLint (flat config) para el backend Node/Express.
 * - src: entorno Node (CommonJS).
 * - tests: además de Node, habilita los globales de Jest.
 */
module.exports = [
  { ignores: ['node_modules', 'uploads', 'coverage'] },
  js.configs.recommended,
  {
    files: ['**/*.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'commonjs',
      globals: { ...globals.node },
    },
    rules: {
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      'no-console': 'off',
    },
  },
  {
    files: ['tests/**/*.js'],
    languageOptions: {
      globals: { ...globals.node, ...globals.jest },
    },
  },
];
