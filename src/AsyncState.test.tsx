// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import { LoadingState } from './AsyncState';

afterEach(() => vi.useRealTimers());

it('shows a slow-loading message after five seconds', () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  vi.useFakeTimers();
  const container = document.createElement('div');
  const root = createRoot(container);
  act(() => root.render(<LoadingState label="Loading data" />));
  act(() => vi.advanceTimersByTime(4_999));
  expect(container.textContent).not.toContain('Still loading…');
  act(() => vi.advanceTimersByTime(1));
  expect(container.textContent).toContain('Still loading…');
  act(() => root.unmount());
});
