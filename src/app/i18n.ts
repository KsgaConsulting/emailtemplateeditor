import { signal } from '@angular/core';
import { DICT } from './i18n-dict';

export type Lang = 'en' | 'fr' | 'es' | 'pt' | 'it';

export const LANGS: { code: Lang; label: string }[] = [
  { code: 'en', label: 'English' },
  { code: 'fr', label: 'Français' },
  { code: 'es', label: 'Español' },
  { code: 'pt', label: 'Português' },
  { code: 'it', label: 'Italiano' },
];

const COLUMN: Record<Exclude<Lang, 'fr'>, number> = { en: 0, es: 1, pt: 2, it: 3 };
const KEY = 'ksga.lang';

const BY_PRIMARY: Record<number, Lang> = { 9: 'en', 12: 'fr', 10: 'es', 22: 'pt', 16: 'it' };

function crmLang(): Lang {
  for (const get of [() => window, () => window.parent, () => window.top]) {
    try {
      const lcid = (get() as any)?.Xrm?.Utility?.getGlobalContext?.()?.userSettings?.languageId;
      if (typeof lcid === 'number') return BY_PRIMARY[lcid & 0x3ff] ?? 'en';
    } catch {  }
  }
  return 'en';
}

function initial(): Lang {
  try {
    const v = localStorage.getItem(KEY);
    if (LANGS.some((l) => l.code === v)) return v as Lang;
  } catch {  }
  return crmLang();
}

export const lang = signal<Lang>(initial());

export function setLang(l: Lang): void {
  lang.set(l);
  try { localStorage.setItem(KEY, l); } catch {  }
  if (typeof document !== 'undefined') document.documentElement.lang = l;
}

export function tr(key: string, ...args: (string | number)[]): string {
  const l = lang();
  const text = l === 'fr' ? key : (DICT[key]?.[COLUMN[l]] ?? key);
  return args.length ? text.replace(/\{(\d+)\}/g, (_m, i) => String(args[Number(i)] ?? '')) : text;
}
