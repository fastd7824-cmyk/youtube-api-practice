import { useEffect, useState } from 'react';

const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });
const full = new Intl.NumberFormat('en');
export const fmtCompact = (n) => compact.format(n ?? 0);
export const fmtFull = (n) => full.format(n ?? 0);

const tz = 'Africa/Addis_Ababa';
export const fmtDate = (d, opts = { day: 'numeric', month: 'short', year: 'numeric' }) =>
  d ? new Date(String(d).length === 10 ? `${d}T12:00:00Z` : d).toLocaleDateString('en-GB', { ...opts, timeZone: tz }) : '';
export const fmtRange = (a, b) => `${fmtDate(a, { day: 'numeric', month: 'short' })} – ${fmtDate(b)}`;

// Ge'ez numerals for ranks 1-10
export const GEEZ = ['', '፩', '፪', '፫', '፬', '፭', '፮', '፯', '፰', '፱', '፲'];

/** Small data-fetching hook: returns { data, error, loading }. */
export function useFetch(fn, deps = []) {
  const [state, setState] = useState({ data: null, error: null, loading: true });
  useEffect(() => {
    let live = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    fn().then((data) => live && setState({ data, error: null, loading: false }))
      .catch((error) => live && setState({ data: null, error, loading: false }));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return state;
}

export function useTitle(t) {
  useEffect(() => { document.title = t ? `${t} · Ethiopian Top 10` : 'Ethiopian Top 10'; }, [t]);
}
