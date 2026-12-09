import { describe, it, expect } from 'vitest';
import App from '../src/App.js';

describe('portal scaffold', () => {
  it('App is a callable component', () => {
    expect(typeof App).toBe('function');
  });
});
