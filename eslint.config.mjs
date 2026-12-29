import prettier from 'eslint-config-prettier/flat';
import withNuxt from './.nuxt/eslint.config.mjs';

// Prettier owns formatting (including semicolons), so its config goes last to
// switch off the ESLint rules that would argue with it.
export default withNuxt().append(prettier);
