// Vitest setup for every test file (see vite.config.ts → test).
// jest-dom adds DOM matchers (toBeInTheDocument, toHaveTextContent, ...);
// RTL's cleanup unmounts what each test rendered (vitest globals are off,
// so RTL can't register it by itself).
import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';

afterEach(() => {
  cleanup();
});
