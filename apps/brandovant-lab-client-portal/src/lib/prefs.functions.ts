import { getCookie } from '@tanstack/react-start/server';
import { publicFn } from 'zitejs/start';

/** Language/theme cookies only — never report data or secrets. */
export const getPrefs = publicFn({ method: 'GET', description: 'Reads the visitor language and theme preference' }).handler(async () => ({
  lang: getCookie('bvl_lang') ?? '',
  theme: getCookie('bvl_theme') ?? '',
}));
