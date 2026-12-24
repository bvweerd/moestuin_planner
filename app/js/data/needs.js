// What one adult eats in a year, per group, when most food comes from the garden and the field; a child counts as 0.6.
// Rounded from the Dutch food consumption survey (RIVM), Livsmedelsverket's advice and homestead practice: a starting
// point, not a diet plan. crops: the share of the group each crop delivers in the suggested self-sufficiency plan.
import { T } from '../core/text.js';

export const KCAL_YEAR = 2300 * 365; // per adult
export const PROTEIN_YEAR = 60 * 0.365; // kg per adult
export const CHILD = 0.6;
export const OIL_KCAL = 270; // per 100 g of seed: a press at home gives about 30 % oil; the cake is feed, not food

export const GROUPS = {
  starch: { label: T('Potatoes'), kg: 90, crops: { potato: 0.85, 'potato-early': 0.15 }, count: ['potato', 'potato-early', 'sweet-potato', 'jerusalem-artichoke'] },
  grain: { label: T('Grain'), kg: 110, crops: { 'winter-wheat': 0.45, 'winter-rye': 0.25, oats: 0.2, barley: 0.1 }, kinds: ['grain'] },
  pulses: { label: T('Dry beans and peas'), kg: 18, crops: { 'dry-pea': 0.5, 'dry-bean': 0.5 }, count: ['dry-pea', 'dry-bean'] },
  oil: { label: T('Oil seeds and nuts'), kg: 40, crops: { 'winter-rape': 0.7, sunflower: 0.3 }, count: ['hazelnut', 'walnut'], kinds: ['oil'] },
  vegetables: { label: T('Vegetables'), kg: 130, crops: { carrot: 0.14, onion: 0.14, cabbage: 0.13, beetroot: 0.07, leek: 0.08, kale: 0.05, pumpkin: 0.1, tomato: 0.13, bean: 0.06, pea: 0.02, courgette: 0.04, swede: 0.04 }, kinds: ['fruit-veg', 'legume', 'cabbage', 'onion', 'root', 'leaf'] },
  fruit: { label: T('Fruit'), kg: 70, crops: { apple: 0.6, strawberry: 0.1, raspberry: 0.08, blackcurrant: 0.12, rhubarb: 0.1 }, kinds: ['berry', 'tree'] },
};
/** “We do not eat this”: several crops at once. */
export const TOGETHER = {
  beans: { label: T('All beans'), crops: ['bean', 'runner-bean', 'broad-bean', 'dry-bean'] },
  pulses: { label: T('All beans and peas'), crops: ['bean', 'runner-bean', 'broad-bean', 'dry-bean', 'pea', 'sugar-pea', 'dry-pea'] },
  gluten: { label: T('Grain with gluten'), crops: ['winter-wheat', 'spring-wheat', 'spelt', 'winter-rye', 'barley', 'oats'] },
  nuts: { label: T('Nuts'), crops: ['hazelnut', 'walnut'] },
  cabbage: { label: T('All cabbages'), crops: ['cabbage', 'pointed-cabbage', 'kale', 'broccoli', 'cauliflower', 'sprouts', 'kohlrabi', 'chinese-cabbage', 'pak-choi'] },
  onion: { label: T('Onions, leek and garlic'), crops: ['onion', 'shallot', 'garlic', 'leek', 'spring-onion'] },
};
/** When a crop does not ripen at the place, or is not eaten, this one takes over, in this order. */
export const INSTEAD = {
  'winter-wheat': ['spring-wheat', 'winter-rye', 'barley'], 'winter-rye': ['barley'], oats: ['barley'], 'winter-rape': ['spring-rape', 'flax'], sunflower: ['spring-rape', 'flax'],
  'dry-bean': ['dry-pea'], pumpkin: ['swede', 'carrot'], courgette: ['kale'], bean: ['sugar-pea', 'broad-bean'], tomato: ['tomato-cherry', 'carrot'],
  apple: ['redcurrant', 'honeyberry'], leek: ['swede'], onion: ['shallot', 'spring-onion'], cabbage: ['pointed-cabbage', 'swede'], raspberry: ['honeyberry'], blackcurrant: ['redcurrant', 'honeyberry'], potato: ['potato-early'],
  strawberry: ['honeyberry'], beetroot: ['turnip'], pea: ['sugar-pea'], carrot: ['turnip'],
};
