import { describe, it, expect } from 'vitest';
import { Button } from '../src/index.js';

describe('design-system scaffold', () => {
  it('Button is a callable component with variant prop', () => {
    expect(typeof Button).toBe('function');
  });
});
