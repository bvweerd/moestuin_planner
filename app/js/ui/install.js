// “Install as an app” in the menu. Chrome, Edge and Samsung Internet hand over their own window (beforeinstallprompt); an iPhone
// and the other browsers of a phone do not, so there the button tells where to find it. Hidden inside the installed app.
import { host } from './common/host.js';
import { t } from './i18n.js';
import { $, esc, dialog } from './dom.js';

const nav = globalThis.navigator, apple = /iPhone|iPad|iPod/.test(nav?.userAgent) || (/Macintosh/.test(nav?.userAgent) && nav.maxTouchPoints > 1); // an iPad says it is a Mac
const phone = apple || /Android/.test(nav?.userAgent), inApp = matchMedia('(display-mode: standalone)');
let offer = null, done = false;

const draw = () => { $('#install').hidden = Boolean(host) || done || inApp.matches || nav.standalone === true || !(offer || phone); };

async function install() {
  if (offer) {
    const e = offer; offer = null; // the browser takes it only once; after a “no” it may come with a new one
    try { await e.prompt(); await e.userChoice; draw(); return; } catch { draw(); }
  }
  const steps = apple
    ? [t('Open this page in Safari and tap the share button (a square with an arrow up).'), t('Choose “Add to Home Screen”, and then “Add”.')]
    : [t('Open the menu of the browser, often ⋮ at the top right.'), t('Choose “Install app” or “Add to Home screen”.')];
  const note = apple
    ? t('On an iPhone or iPad the app on the home screen starts empty. Save your garden as a file first, and open that file in the app.')
    : t('Is it not there? Then the app may be installed already, or this page is open inside another app: open it in Chrome.');
  await dialog(`<h2>${esc(t('Install as an app'))}</h2><ol class="steps">${steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol><p>${esc(note)}</p><div class="buttons"><button class="btn primary" value="">${esc(t('Close'))}</button></div>`);
}

// At once, not after the start: the event comes only one time and the welcome dialog can stay open for long.
if (!host) {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); offer = e; draw(); });
  window.addEventListener('appinstalled', () => { offer = null; done = true; draw(); });
  inApp.addEventListener('change', draw);
}
$('#install').addEventListener('click', install);
draw();
