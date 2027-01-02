// Starting gardens. objects: [type, x, y, w, h, extra] with x, y the corner (easier to write down than the centre).
import { T } from '../core/text.js';

export const TEMPLATES = {
  kitchen: {
    label: T('Kitchen garden'), text: T('Six beds and a compost corner, 10 × 9 m'),
    garden: { w: 10, h: 9 },
    objects: [['bed', 0.8, 1, 1.2, 4], ['bed', 2.6, 1, 1.2, 4], ['bed', 4.4, 1, 1.2, 4], ['bed', 6.2, 1, 1.2, 4], ['bed', 0.8, 5.8, 4.8, 1.2], ['bed', 6.2, 5.8, 3, 1.2, { raised: true, soil: 'compost' }], ['compost', 8.2, 1, 1, 2], ['water', 8.3, 3.6, 0.8, 0.8]],
    wishes: [['carrot', 2], ['onion', 2], ['lettuce', 1], ['beetroot', 1.2], ['bean', 2], ['pea', 2], ['potato-early', 4], ['kale', 2], ['courgette', 1], ['tomato-cherry', 1.5], ['leek', 1.5], ['radish', 0.6], ['spinach', 1], ['strawberry', 3], ['parsley', 0.5], ['dill', 0.5]],
  },
  greenhouse: {
    label: T('Garden with greenhouse'), text: T('Eight beds, a greenhouse, fruit and berries, 16 × 14 m'),
    garden: { w: 16, h: 14 },
    objects: [['building', 0, 0, 7, 2.5, { height: 4.5 }], ['greenhouse', 11.5, 1, 3, 4.5], ['bed', 11.7, 1.3, 1, 3.9], ['bed', 13.3, 1.3, 1, 3.9], ['bed', 1, 4.5, 1.2, 5], ['bed', 2.8, 4.5, 1.2, 5], ['bed', 4.6, 4.5, 1.2, 5], ['bed', 6.4, 4.5, 1.2, 5], ['bed', 8.2, 4.5, 1.2, 5], ['frame', 9.9, 1.2, 1.2, 0.8], ['field', 1, 10.5, 8.4, 2.6, { name: '' }], ['field', 10.4, 7, 5, 6], ['compost', 9.9, 2.6, 1, 1.4], ['water', 10, 4.6, 0.9, 0.9]],
    wishes: [['tomato', 3], ['cucumber', 1], ['pepper', 1.5], ['basil', 0.4], ['carrot', 3], ['onion', 3], ['beetroot', 2], ['cabbage', 3], ['kale', 2], ['broccoli', 2], ['bean', 3], ['runner-bean', 1.5], ['pea', 2.5], ['potato-early', 4], ['courgette', 1], ['pumpkin', 4], ['leek', 2], ['lettuce', 1.5], ['chard', 1], ['garlic', 1.5], ['lambs-lettuce', 1.5], ['strawberry', 5], ['raspberry', 6], ['blackcurrant', 5], ['rhubarb', 3], ['apple', 12]],
  },
  homestead: {
    label: T('Self-sufficient homestead'), text: T('Kitchen garden, polytunnel, orchard and four rotating fields with grain, 50 × 60 m'),
    garden: { w: 50, h: 60 },
    objects: [['building', 2, 2, 12, 8, { height: 6 }], ['greenhouse', 17, 3, 4, 6], ['bed', 17.3, 3.3, 1.4, 5.4], ['bed', 19.3, 3.3, 1.4, 5.4], ['tunnel', 23, 2, 6, 10], ['bed', 23.4, 2.4, 1.2, 9.2], ['bed', 25.4, 2.4, 1.2, 9.2], ['bed', 27.4, 2.4, 1.2, 9.2],
      ...[0, 1, 2, 3, 4, 5].map((i) => ['bed', 2 + i * 1.9, 13, 1.2, 9]), ...[0, 1, 2, 3, 4, 5].map((i) => ['bed', 14 + i * 1.9, 13, 1.2, 9]), ['field', 32, 2, 17, 20], ['field', 1, 25, 23, 16], ['field', 26, 25, 23, 16], ['field', 1, 43, 23, 16], ['field', 26, 43, 23, 16], ['coop', 26, 14, 3, 4], ['compost', 26, 19, 3, 1.5], ['water', 30, 14, 1.2, 1.2]],
    wishes: 'self', share: 90, fill: true,
    extra: [['tomato', 6], ['cucumber', 4], ['pepper', 6], ['basil', 1], ['lettuce', 3], ['garlic', 4], ['parsley', 1], ['dill', 1], ['lambs-lettuce', 4], ['winter-purslane', 3], ['phacelia', 60]],
  },
  empty: { label: T('Empty plot'), text: T('Draw everything yourself'), garden: { w: 12, h: 10 }, objects: [], wishes: [] },
};
