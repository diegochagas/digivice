// Flat config (ESLint 9). Ported from .eslintrc.json when Next 16 dropped `next lint`:
// same rule set, limits from AGENTS.md (warnings until the big files are split).
import nextVitals from 'eslint-config-next/core-web-vitals'

const cleanCodeLimits = {
  'max-lines': ['error', { max: 500, skipBlankLines: true, skipComments: true }],
  'max-lines-per-function': ['warn', { max: 40, skipBlankLines: true, skipComments: true, IIFEs: true }],
  'max-depth': ['warn', 3],
  complexity: ['warn', 10],
  'max-params': ['warn', 4],
  'no-nested-ternary': 'warn',
}

// React Compiler rules new in eslint-plugin-react-hooks 7 (eslint-config-next 16). They flag
// patterns that predate the upgrade (setState in effects, Date.now() and refs read in render)
// in page.tsx, digivice-screen.tsx and pixel-digimon.tsx; the app does not use the React
// Compiler, so they are warnings until those files are split, like the limits above.
const reactCompilerAdvice = {
  'react-hooks/set-state-in-effect': 'warn',
  'react-hooks/purity': 'warn',
  'react-hooks/refs': 'warn',
}

export default [
  { ignores: ['.next/**', 'node_modules/**', 'coverage/**', 'playwright-report/**', 'test-results/**', '.venv-tools/**'] },
  ...nextVitals,
  { rules: { ...cleanCodeLimits, ...reactCompilerAdvice } },
  { files: ['**/*.ts', '**/*.tsx'], rules: { '@typescript-eslint/no-explicit-any': 'error' } },
  {
    files: ['**/*.test.*', '**/*.spec.*', 'tests/**', 'e2e/**', 'scripts/**'],
    rules: { 'max-lines-per-function': 'off', 'max-lines': 'off' },
  },
]
