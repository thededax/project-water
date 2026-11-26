import { beforeEach } from 'vitest';

// Vitest setup
beforeEach(() => {
  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.clear();
  }
});
