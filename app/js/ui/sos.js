// The last resort against a pest: what may be used in a private garden in the country of the plan.
import { SOS, SOS_RULES, SOS_REGISTER } from '../data/families.js';
import { t, L } from './i18n.js';
import { esc } from './dom.js';

export function sosHtml(climate, pest) {
  const land = climate.station.country === 'SE' ? 'SE' : 'NL', what = SOS[pest.id]?.[land];
  if (!what) return '';
  return `<details class="sos"><summary>${esc(t('If it gets out of hand'))}</summary><p>${esc(L(what))}</p><p>${esc(L(SOS_RULES[land]))}</p><p class="hint">${esc(t('Looked up on 30 December 2026; approvals change.'))} <a href="${SOS_REGISTER[land]}" target="_blank" rel="noopener">${esc(t('Check the official register'))}</a></p></details>`;
}
