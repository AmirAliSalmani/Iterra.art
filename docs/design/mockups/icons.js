// Iterra icon set: one sprite every page shares. Drawn on a 24 px grid with a
// 1.6 px stroke, round caps and joins, optical size checked at 16, 20 and 24 px.
// Use: <svg class="i" aria-hidden="true"><use href="#i-name" /></svg>
(function () {
  const I = {
    sun: '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.8v2M12 19.2v2M2.8 12h2M19.2 12h2M5.5 5.5l1.4 1.4M17.1 17.1l1.4 1.4M5.5 18.5l1.4-1.4M17.1 6.9l1.4-1.4"/>',
    moon: '<path d="M19.6 14.6A7.9 7.9 0 0 1 9.4 4.4a7.9 7.9 0 1 0 10.2 10.2Z"/>',
    menu: '<path d="M4 8h16M4 16h10"/>',
    close: '<path d="m6.5 6.5 11 11M17.5 6.5l-11 11"/>',
    arrow: '<path d="M4.5 12h14.2M13.2 6.5l5.5 5.5-5.5 5.5"/>',
    out: '<path d="M8 16 16.5 7.5M9.5 7.5h7v7"/>',
    play: '<path d="M8 5.8v12.4a.8.8 0 0 0 1.2.7l10-6.2a.8.8 0 0 0 0-1.4l-10-6.2A.8.8 0 0 0 8 5.8Z"/>',
    pause: '<path d="M8.5 5.5v13M15.5 5.5v13"/>',
    dive: '<path d="M12 12.6a.6.6 0 1 1 .6-.6 2.4 2.4 0 1 1-4.8 0 4.2 4.2 0 1 1 8.4 0 6 6 0 1 1-12 0 7.8 7.8 0 0 1 7.8-7.8"/>',
    drift: '<path d="M3 13.5c2.2-4 4.4-4 6.6 0s4.4 4 6.6 0 3.6-3.2 4.8-1.6"/><path d="M3 8.5c1.4-1.6 2.8-1.6 4.2 0" opacity=".55"/>',
    morph: '<path d="M8.2 4.8c3 0 3.4 2.6 5.6 2.6s4.4 1.4 4.4 4.6-2 6.2-5.4 6.2-3-2-6-2-3.6-2.4-3.6-5 1.6-6.4 5-6.4Z"/><circle cx="14.6" cy="12" r="1.6"/>',
    undo: '<path d="M9 14.5 4.5 10 9 5.5"/><path d="M4.5 10h9.2a5.8 5.8 0 0 1 0 11.6H11"/>',
    fit: '<path d="M4 9V5a1 1 0 0 1 1-1h4M15 4h4a1 1 0 0 1 1 1v4M20 15v4a1 1 0 0 1-1 1h-4M9 20H5a1 1 0 0 1-1-1v-4"/><circle cx="12" cy="12" r="2.6"/>',
    eyeoff: '<path d="M10 5.2A9.6 9.6 0 0 1 12 5c5.6 0 9 7 9 7a15.6 15.6 0 0 1-2.4 3.3M6.4 6.5C3.9 8.2 3 12 3 12s3.4 7 9 7a8.7 8.7 0 0 0 4.4-1.2"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2M3.5 3.5l17 17"/>',
    pin: '<path d="M12 21.2s-6.8-5.8-6.8-11a6.8 6.8 0 0 1 13.6 0c0 5.2-6.8 11-6.8 11Z"/><circle cx="12" cy="10.2" r="2.4"/>',
    trophy: '<path d="M7.5 4h9v4.8a4.5 4.5 0 0 1-9 0V4ZM12 13.3V17M8.5 20.5h7M9.5 17h5v3.5h-5z"/><path d="M16.5 5.5h2.8v1.3a3 3 0 0 1-3 3M7.5 5.5H4.7v1.3a3 3 0 0 0 3 3"/>',
    image: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="m3.8 16.2 4.6-4.4a1.2 1.2 0 0 1 1.7 0l3.6 3.6 2-2a1.2 1.2 0 0 1 1.7 0l2.8 2.8"/><circle cx="15.4" cy="9" r="1.5"/>',
    shape: '<path d="M12 3.6 21 19.4H3L12 3.6Z"/><path d="m7.5 11.5h9L12 19.4l-4.5-7.9Z"/>',
    palette: '<path d="M12 3.4a8.6 8.6 0 1 0 0 17.2c1.3 0 1.8-.9 1.8-1.7 0-1.3-1.1-1.5-1.1-2.6 0-.9.7-1.6 1.6-1.6h2.3a3.9 3.9 0 0 0 3.9-3.9c0-4.3-3.8-7.4-8.5-7.4Z"/><circle cx="7.8" cy="11.2" r="1.1"/><circle cx="10.2" cy="7.4" r="1.1"/><circle cx="14.8" cy="7.6" r="1.1"/>',
    surface: '<circle cx="12" cy="12" r="8.4"/><path d="M8.2 8.6a4.6 4.6 0 0 1 3.4-2.1"/><path d="M4.4 15.2c4.8 2.2 10.4 2.2 15.2 0" opacity=".55"/>',
    sliders: '<path d="M4 6.5h9M17.5 6.5H20M4 12h2.5M11 12h9M4 17.5h11.5M20 17.5h0"/><circle cx="15.2" cy="6.5" r="2.2"/><circle cx="8.8" cy="12" r="2.2"/><circle cx="17.8" cy="17.5" r="2.2"/>',
    detail: '<circle cx="10.8" cy="10.8" r="6.6"/><path d="m20 20-4.4-4.4M10.8 8v5.6M8 10.8h5.6"/>',
    search: '<circle cx="10.8" cy="10.8" r="6.6"/><path d="m20 20-4.4-4.4"/>',
    share: '<path d="M12 15V3.8M7.8 7.8 12 3.6l4.2 4.2"/><path d="M8.5 10.5H6.2a1.7 1.7 0 0 0-1.7 1.7v6.6a1.7 1.7 0 0 0 1.7 1.7h11.6a1.7 1.7 0 0 0 1.7-1.7v-6.6a1.7 1.7 0 0 0-1.7-1.7h-2.3"/>',
    download: '<path d="M12 4v11.2M7.8 11 12 15.2l4.2-4.2M4.5 19.5h15"/>',
    heart: '<path d="M12 19.6s-7.6-4.5-7.6-10a4.3 4.3 0 0 1 7.6-2.8 4.3 4.3 0 0 1 7.6 2.8c0 5.5-7.6 10-7.6 10Z"/>',
    mail: '<rect x="3.5" y="5.5" width="17" height="13" rx="2.5"/><path d="m4.5 7.5 7.5 5.6 7.5-5.6"/>',
    sparkle: '<path d="M12 3.5c.6 4.4 2.1 5.9 6.5 6.5-4.4.6-5.9 2.1-6.5 6.5-.6-4.4-2.1-5.9-6.5-6.5 4.4-.6 5.9-2.1 6.5-6.5Z"/><path d="M18.5 15.5c.2 1.6.8 2.2 2.4 2.4-1.6.2-2.2.8-2.4 2.4-.2-1.6-.8-2.2-2.4-2.4 1.6-.2 2.2-.8 2.4-2.4Z"/>',
    check: '<path d="m5 12.6 4.4 4.4L19 7.4"/>',
    globe: '<circle cx="12" cy="12" r="8.6"/><path d="M3.6 12h16.8M12 3.4c2.4 2.4 3.4 5.4 3.4 8.6s-1 6.2-3.4 8.6c-2.4-2.4-3.4-5.4-3.4-8.6s1-6.2 3.4-8.6Z"/>',
    book: '<path d="M4.5 5.6c2.6-1 5.2-1 7.5.8v13c-2.3-1.8-4.9-1.8-7.5-.8v-13ZM19.5 5.6c-2.6-1-5.2-1-7.5.8v13c2.3-1.8 4.9-1.8 7.5-.8v-13Z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
  };
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" style="position:absolute" aria-hidden="true">${Object.entries(I)
    .map(([k, d]) => `<symbol id="i-${k}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${d}</symbol>`)
    .join('')}</svg>`;
  const put = () => document.body.insertAdjacentHTML('afterbegin', svg);
  if (document.body) put();
  else document.addEventListener('DOMContentLoaded', put, { once: true });
  window.ITERRA_ICONS = Object.keys(I);
})();
