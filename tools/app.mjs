// What the tools that every app shares (npm run common) have to know about this one.
import { newProject } from '../app/js/core/model.js';

export default {
  repo: 'moestuin_planner', home: 'app', js: 'app/js', main: 'js/ui/main.js',
  /** What belongs to the site, and so to the copy for offline use and to the package for Nextcloud. */
  folders: ['app'],
  // tools/layers.mjs: a module imports only from its own layer or from these
  layers: {
    allow: { core: ['data'], data: ['core'], plan: ['core', 'data'], analysis: ['core', 'data', 'plan'], output: ['core', 'data', 'plan', 'analysis'], ui: ['core', 'data', 'plan', 'analysis', 'output'] },
    browser: ['ui'], lines: 150, chars: 15000,
  },
  nextcloud: {
    id: 'moestuin',
    /** The plan of + in the Nextcloud app of a phone (nextcloud/lib/Direct/Creator.php). */
    empty: () => { const { id, year, ...plan } = newProject(); return plan; },
  },
};
