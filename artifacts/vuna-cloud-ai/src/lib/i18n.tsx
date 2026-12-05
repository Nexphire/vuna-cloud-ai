import { createContext, Fragment, type ReactNode, useContext, useState } from 'react';
import { shona } from '@/lib/shona';

export type Language = 'en' | 'sn';
const STORAGE_KEY = 'vuna-language';

function readStoredLanguage(): Language {
  // A ?lang=sn or ?lang=en link switches language and remembers it.
  const fromUrl = new URLSearchParams(window.location.search).get('lang');
  try {
    if (fromUrl === 'sn' || fromUrl === 'en') window.localStorage.setItem(STORAGE_KEY, fromUrl);
    return window.localStorage.getItem(STORAGE_KEY) === 'sn' ? 'sn' : 'en';
  } catch { return fromUrl === 'sn' ? 'sn' : 'en'; }
}

/**
 * The active language lives in a module variable so plain helpers (t, formatDate) work anywhere.
 * The provider remounts its subtree when the language changes, so every component re-renders
 * with the new strings; server data stays cached in React Query above it.
 */
let current: Language = typeof window === 'undefined' ? 'en' : readStoredLanguage();

const missing = new Set<string>();

/** Translate an English UI string. `{name}` placeholders are filled from vars. Unknown strings fall back to English. */
export function t(text: string, vars?: Record<string, string | number>): string {
  let out = text;
  if (current === 'sn') {
    const translated = shona[text];
    if (translated) out = translated;
    else if (import.meta.env.DEV && !missing.has(text)) { missing.add(text); console.debug('[i18n] missing Shona string:', text); }
  }
  if (vars) for (const [key, value] of Object.entries(vars)) out = out.replaceAll(`{${key}}`, String(value));
  return out;
}

export const getLanguage = () => current;

const shonaMonths = ['Ndira', 'Kukadzi', 'Kurume', 'Kubvumbi', 'Chivabvu', 'Chikumi', 'Chikunguru', 'Nyamavhuvhu', 'Gunyana', 'Gumiguru', 'Mbudzi', 'Zvita'];
const shonaWeekdays = ['Svondo', 'Muvhuro', 'Chipiri', 'Chitatu', 'China', 'Chishanu', 'Mugovera'];

/** Formats a date (ISO string or YYYY-MM-DD) in the active language. */
export function formatDate(value: string | Date, style: 'long' | 'short' | 'weekday' = 'long'): string {
  const date = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00`) : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  if (current === 'sn') {
    if (style === 'weekday') return shonaWeekdays[date.getDay()];
    const base = `${date.getDate()} ${shonaMonths[date.getMonth()]}`;
    return style === 'short' ? base : `${base} ${date.getFullYear()}`;
  }
  if (style === 'weekday') return date.toLocaleDateString('en-GB', { weekday: 'short' });
  return date.toLocaleDateString('en-GB', style === 'short' ? { day: 'numeric', month: 'short' } : { day: '2-digit', month: 'short', year: 'numeric' });
}

const LanguageContext = createContext<{ language: Language; setLanguage: (language: Language) => void }>({ language: current, setLanguage: () => undefined });

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setState] = useState<Language>(current);
  const setLanguage = (next: Language) => {
    current = next;
    try { window.localStorage.setItem(STORAGE_KEY, next); } catch { /* storage unavailable: keep for this visit only */ }
    document.documentElement.lang = next;
    setState(next);
  };
  if (typeof document !== 'undefined') document.documentElement.lang = language;
  return <LanguageContext.Provider value={{ language, setLanguage }}><Fragment key={language}>{children}</Fragment></LanguageContext.Provider>;
}

export const useLanguage = () => useContext(LanguageContext);
