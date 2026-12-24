// Animals for a household: what one of them gives and eats in a year. Cautious round numbers for hobby keeping, rule of
// practice; a commercial breed gives more, a bad year less. docs/sources.md says where the ranges come from.
//
//   food   what it gives · unit: per piece in the text (eggs) or kg · amount per year · kg edible per year
//   kcal, prot  per 100 g · grain and hay: kg of feed per year · manure: kg fresh per year · poultry: strong manure
import { T } from '../core/text.js';

export const ANIMALS = {
  hen: { icon: '🐔', label: T('Laying hens'), food: T('eggs'), pieces: 200, kg: 10.5, kcal: 140, prot: 12.5, grain: 45, hay: 0, manure: 40, poultry: true },
  duck: { icon: '🦆', label: T('Laying ducks'), food: T('eggs'), pieces: 150, kg: 9, kcal: 185, prot: 13, grain: 60, hay: 0, manure: 55, poultry: true },
  rabbit: { icon: '🐇', label: T('Rabbits: a doe with her young'), food: T('meat'), kg: 28, kcal: 140, prot: 20, grain: 60, hay: 110, manure: 200 },
  goat: { icon: '🐐', label: T('Dairy goats'), food: T('milk'), kg: 500, kcal: 68, prot: 3.4, grain: 165, hay: 500, manure: 700 },
  sheep: { icon: '🐑', label: T('Ewes with lambs'), food: T('meat'), kg: 20, kcal: 235, prot: 18, grain: 25, hay: 250, manure: 500 },
  pig: { icon: '🐖', label: T('Pigs, fattened from spring to autumn'), food: T('meat'), kg: 55, kcal: 240, prot: 18, grain: 260, hay: 0, manure: 450 },
  bees: { icon: '🐝', label: T('Bee colonies'), food: T('honey'), kg: 15, kcal: 320, prot: 0.3, grain: 0, hay: 0, manure: 0 },
};
