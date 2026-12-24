// Line icons of the interface, drawn in one style (24 × 24, stroke only).
const ICONS = {
  garden: '<path d="M4 5h16v14H4zM4 12h7M11 5v14M15 9h2M15 13h2"/>', crops: '<path d="M12 21V11M12 13c-5 0-7-3-7-7 5 0 7 3 7 7zM12 11c0-4 2-7 7-7 0 4-2 7-7 7z"/>', calendar: '<path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4"/>',
  tasks: '<path d="M9 6h11M9 12h11M9 18h11M3.5 6l1.3 1.3L7 5M3.5 12l1.3 1.3L7 11M3.5 18l1.3 1.3L7 17"/>', diary: '<path d="M6 3h12v18H6a2 2 0 01-2-2V5a2 2 0 012-2zM8 3v18M11.5 8h3.5M11.5 12h3.5"/>', pantry: '<path d="M7 3h10v3H7zM8 6c-2 1-2.5 2-2.5 4v9a2 2 0 002 2h9a2 2 0 002-2v-9c0-2-.5-3-2.5-4M5.5 12h13"/>',
  recipes: '<path d="M4 11h16v4a5 5 0 01-5 5H9a5 5 0 01-5-5zM2 11h20M9 7c0-2 1.5-2 1.5-4M13.5 7c0-2 1.5-2 1.5-4"/>', shop: '<path d="M3 4h2.5l2 11h10.5l2-8H6.5"/><circle cx="9" cy="19" r="1.5"/><circle cx="16.5" cy="19" r="1.5"/>', self: '<path d="M12 21V8M12 12c-3 0-4-2-4-4 3 0 4 2 4 4zM12 12c3 0 4-2 4-4-3 0-4 2-4 4zM12 17c-3 0-4-2-4-4 3 0 4 2 4 4zM12 17c3 0 4-2 4-4-3 0-4 2-4 4zM12 8c-1.5-1.5-1.5-3.5 0-5 1.5 1.5 1.5 3.5 0 5z"/>',
  more: '<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>', menu: '<path d="M4 7h16M4 12h16M4 17h16"/>', undo: '<path d="M8 5L4 9l4 4M4 9h10a5.5 5.5 0 010 11h-3"/>', redo: '<path d="M16 5l4 4-4 4M20 9H10a5.5 5.5 0 000 11h3"/>',
  open: '<path d="M3 6h6l2 2h10v11H3z"/>', save: '<path d="M12 4v11M7.5 11l4.5 4.5 4.5-4.5M4 20h16"/>', share: '<path d="M10 14a4 4 0 005.7 0l3-3A4 4 0 0013 5.3l-1 1M14 10a4 4 0 00-5.7 0l-3 3A4 4 0 0011 18.7l1-1"/>', print: '<path d="M7 9V4h10v5M7 17H4V9h16v8h-3M7 14h10v6H7z"/>', place: '<path d="M12 21c-4-5-6.5-8-6.5-11.5a6.5 6.5 0 0113 0C18.5 13 16 16 12 21z"/><circle cx="12" cy="9.5" r="2.3"/>', help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 115 0c0 1.7-2.5 2-2.5 3.8M12 16.5v.200"/>',
  draw: '<path d="M4 20l1-4L16.5 4.5l3 3L8 19zM14 7l3 3"/>', left: '<path d="M14.5 6l-6 6 6 6"/>', right: '<path d="M9.5 6l6 6-6 6"/>', down: '<path d="M6 9.5l6 6 6-6"/>',
};
export const icon = (k) => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${ICONS[k]}</svg>`;
/** Fill in the icons of the fixed part of the page: data-icon="undo". */
export function drawIcons(root = document) { for (const el of root.querySelectorAll('[data-icon]')) if (!el.querySelector('.icon')) el.insertAdjacentHTML('afterbegin', icon(el.dataset.icon)); }
