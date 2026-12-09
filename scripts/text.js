/**
 * The module's text comes from lang/en.json (and any other language file). Keys there are "DDMB.<key>".
 *
 * t(key, data)       for the parts that only run in Foundry (the windows, messages, settings)
 * tl(key, en, data)  for the parts that also run outside Foundry (the town and room generators, the checks in tools/):
 *                    the translation when there is one, otherwise the English given here
 *
 * {blanks} in the text are filled from data. This file imports nothing, so every other file can use it.
 */
export const fmt = (s, data) => (data ? String(s).replace(/\{(\w+)\}/g, (m, n) => (data[n] ?? m)) : s);
const has = k => !!globalThis.game?.i18n?.has?.(`DDMB.${k}`);

export const t = (k, data) => {
  const i = globalThis.game?.i18n;
  if (!i) return k;
  return data ? i.format(`DDMB.${k}`, data) : i.localize(`DDMB.${k}`);
};
export const tl = (k, en, data) => (has(k) ? t(k, data) : fmt(en, data));

