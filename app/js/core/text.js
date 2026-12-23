// Marks a text for translation without translating it: the engine never knows the language, the interface translates
// with t(). tools/i18n.mjs collects both T('…') and t('…').
export const T = (s) => s;
