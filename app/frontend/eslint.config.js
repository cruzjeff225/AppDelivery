import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{js,jsx}'],
    extends: [
      js.configs.recommended,
      reactHooks.configs['recommended-latest'],
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    rules: {
      // Ignora identificadores PascalCase/MAYÚSCULAS no usados (componentes importados
      // referenciados en JSX): es el ajuste estándar de la plantilla de Vite y evita
      // falsos positivos de no-unused-vars al analizar JSX con ESLint 9.
      'no-unused-vars': ['error', { varsIgnorePattern: '^[A-Z_]', argsIgnorePattern: '^[A-Z_]' }],
      // react-refresh marca como error los archivos que exportan un componente y,
      // además, hooks o constantes (p. ej. los contextos). Se deja como advertencia
      // para no forzar la división de esos archivos que ya funcionan.
      'react-refresh/only-export-components': 'warn',
    },
  },
])
