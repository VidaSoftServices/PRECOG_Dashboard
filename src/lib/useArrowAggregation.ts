import { useEffect, useRef } from 'react';

/**
 * While a large chart window is open, Left / Right choose the previous / next aggregation of its aggregation select (Raw readings first, then the levels shortest
 * bucket first; the first and the last stay where they are). Listens on the document, like the Up / Down arrows of `useArrowStep`, so it works wherever the focus is
 * inside the window - on the select, on the "Target and tolerance" switch or on a button - and the key never reaches that element (a button is not pressed by an
 * arrow, a select does not move twice). A text field keeps its arrows.
 */
export function useArrowAggregation(active: boolean, keys: readonly string[], value: string, onChange: (key: string) => void) {
  const latest = useRef({ keys, value, onChange });
  useEffect(() => {
    latest.current = { keys, value, onChange };
  });
  useEffect(() => {
    if (!active) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const { keys: options, value: current, onChange: change } = latest.current;
      e.preventDefault();
      const next = options.indexOf(current) + (e.key === 'ArrowRight' ? 1 : -1);
      if (next >= 0 && next < options.length) change(options[next]!);
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [active]);
}
