import '@testing-library/jest-dom/vitest';

import { vi } from 'vitest';
// Vitest has no SvelteKit hydration payload. Never inherit real public capture settings.
vi.mock('$env/dynamic/public', () => ({ env: {} }));
