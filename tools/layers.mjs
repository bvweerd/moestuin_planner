// npm run layers: the import graph of app/js follows the layers and has no cycles.
//   core, data → plan → analysis → output → ui   (a module imports only from its own or a lower layer)
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, walk } from './lib.mjs';

const RANK = { core: 0, data: 0, plan: 1, analysis: 2, output: 3, ui: 4 };
const base = path.join(ROOT, 'app/js'), files = walk(base, '.js'), graph = new Map(), rel = (f) => path.relative(base, f);
const layer = (f) => rel(f).split(path.sep)[0];
let bad = 0;
const fail = (s) => { console.log(`✗ ${s}`); bad++; };
for (const f of files) {
  const src = fs.readFileSync(f, 'utf8');
  const deps = [...src.matchAll(/(?:import|export)\s[^'";]*?from\s+'(\.[^']+)'/g)].map((m) => path.resolve(path.dirname(f), m[1]));
  graph.set(f, deps);
  if (!(layer(f) in RANK)) fail(`${rel(f)}: not in a layer`);
  if (layer(f) !== 'ui' && /(?<!\.)\b(document|window|localStorage|navigator)\./.test(src)) fail(`${rel(f)}: uses the browser outside ui/`);
  for (const d of deps) {
    if (!fs.existsSync(d)) fail(`${rel(f)}: missing ${rel(d)}`);
    else if (RANK[layer(d)] > RANK[layer(f)]) fail(`${rel(f)} imports ${rel(d)}, a higher layer`);
  }
}
const state = new Map(), stack = [];
(function visit(f) {
  state.set(f, 1); stack.push(f);
  for (const d of graph.get(f) ?? []) if (state.get(d) === 1) fail(`cycle: ${[...stack.slice(stack.indexOf(d)), d].map(rel).join(' → ')}`); else if (!state.get(d)) visit(d);
  stack.pop(); state.set(f, 2);
  if (!stack.length) for (const g of files) if (!state.get(g)) visit(g);
}(files[0]));
console.log(bad ? `${bad} problems` : `✓ ${files.length} modules follow the layers, no cycles`);
process.exit(bad ? 1 : 0);
