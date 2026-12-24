// npm run i18n: collect the interface texts and report what app/i18n/nl.json and sv.json lack or hold too much.
//   node tools/i18n.mjs --list   print all keys as JSON (to start a translation)
// Collected are: T('…') and t('…') · the calls of the form helpers in ui/dom.js · data-t in index.html · lists of labels
// that reach t() through a variable (LABELS below).
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, walk } from './lib.mjs';

export async function collect() {
  const keys = new Set(), add = (s) => { if (s && /\p{L}{2}/u.test(s)) keys.add(s.replace(/\\'/g, "'")); };
  const STR = "'((?:\\\\.|[^'\\\\])*)'";
  for (const f of walk(path.join(ROOT, 'app/js'), '.js')) {
    const src = fs.readFileSync(f, 'utf8');
    for (const re of [`\\b[tT]\\(${STR}`, `\\bfield\\(${STR}`, `\\bbutton\\('\\w+', ${STR}`, `\\btile\\(${STR}`, `\\bfact\\(${STR}`, `\\bline\\(${STR}`, `\\blist\\(${STR}, g\\.`, `title: ${STR},\\n`]) for (const m of src.matchAll(new RegExp(re, 'g'))) add(m[1]);
    // t(condition ? 'a' : 'b'), and the same inside field( and line(
    for (const m of src.matchAll(new RegExp(`(?:\\b[tT]|field|line)\\([^'()]*(?:'\\w+'|\\w+\\('\\w+'\\))?[^'()]*\\? ${STR} : (?:[\\w.]+ \\? )?${STR}(?: : ${STR})?`, 'g'))) for (const x of m.slice(1)) add(x);
  }
  const html = fs.readFileSync(path.join(ROOT, 'app/index.html'), 'utf8');
  for (const m of html.matchAll(/data-t>([^<]+)</g)) add(m[1].trim());
  for (const m of html.matchAll(/data-t-title title="([^"]+)"/g)) add(m[1]);
  const read = (f, name) => { const m = fs.readFileSync(path.join(ROOT, 'app/js/ui', f), 'utf8').match(new RegExp(`const ${name} = ([\\[{][\\s\\S]*?[\\]}]);\\n`)); return Function(`return ${m[1]}`)(); };
  const LABELS = [read('dom.js', 'KIND_NAMES'), read('crops.js', 'LEVEL'), read('garden.js', 'METHOD'), read('garden.js', 'WHY'), read('garden.js', 'TABS').map((x) => x[1]), Object.values(read('diary.js', 'LOG')).map((x) => x[1]), read('shop.js', 'STATE'), read('dialogs.js', 'COUNTRY'),
    ['Crop', 'Variety', 'Sow indoors', 'In the bed', 'First harvest', 'Last harvest', 'Bed free', 'None', 'Light', 'Medium', 'Heavy', 'Little', 'A lot', 'Bears shade', 'Half a day', 'Full sun', 'Select', 'Choose…', 'pcs', 'kg', 'New garden', 'This file is not a garden plan.', 'The file cannot be opened.', 'Sow outside', 'Plant out', 'Sow outside on', 'Plant out on', 'Plant sets or tubers', 'Sow or plant outside', 'Welcome to your kitchen garden', 'Main ingredient', '–']];
  for (const l of LABELS) for (const s of Object.values(l)) add(s);
  return [...keys].sort((a, b) => a.localeCompare(b, 'en'));
}
export async function report() {
  const all = await collect(), out = [];
  for (const lang of ['nl', 'sv']) {
    const dict = JSON.parse(fs.readFileSync(path.join(ROOT, `app/i18n/${lang}.json`), 'utf8'));
    const holes = (s) => [...s.matchAll(/\{\w+\}/g)].map((m) => m[0]).sort().join();
    out.push({ lang, total: all.length, missing: all.filter((k) => !dict[k]), unused: Object.keys(dict).filter((k) => !all.includes(k)), broken: Object.entries(dict).filter(([k, v]) => holes(k) !== holes(v)).map(([k]) => k) });
  }
  return out;
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.includes('--list')) { console.log(JSON.stringify(await collect(), null, 0).replace(/","/g, '",\n"')); process.exit(0); }
  let bad = 0;
  for (const r of await report()) {
    console.log(`${r.lang}: ${r.total} texts · ${r.missing.length} missing · ${r.unused.length} unused · ${r.broken.length} with lost placeholders`);
    for (const [k, l] of [['missing', r.missing], ['unused', r.unused], ['placeholder', r.broken]]) for (const x of l) console.log(`  ${k}: ${x}`);
    bad += r.missing.length + r.unused.length + r.broken.length;
  }
  process.exit(bad ? 1 : 0);
}
