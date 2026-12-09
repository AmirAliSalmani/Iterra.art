// Review-only helper: a floating switcher to read each mock-up in every type pairing.
// Not part of the product. The choice is remembered across the mock-up pages.
(function () {
  const PAIRS = [
    ['bricolage', 'A', 'Bricolage Grotesque'],
    ['syne', 'B', 'Syne + Manrope'],
    ['instrument', 'C', 'Instrument Serif + Hanken Grotesk'],
    ['unbounded', 'D', 'Unbounded + Atkinson Hyperlegible'],
  ];
  const key = 'iterra.review.type';
  let cur = new URLSearchParams(location.search).get('type');
  try {
    cur = cur || localStorage.getItem(key);
  } catch {}
  if (!PAIRS.some((p) => p[0] === cur)) cur = 'bricolage';
  const root = document.documentElement;
  root.dataset.type = cur;
  // Keep every open mock-up (including the review board's iframes) on the same pairing.
  addEventListener('storage', (e) => {
    if (e.key !== key || !PAIRS.some((p) => p[0] === e.newValue)) return;
    cur = e.newValue;
    root.dataset.type = cur;
    document.querySelectorAll('.review-type button').forEach((x) => x.setAttribute('aria-checked', String(x.dataset.id === cur)));
  });
  addEventListener('DOMContentLoaded', () => {
    if (new URLSearchParams(location.search).has('clean')) return;
    const bar = document.createElement('div');
    bar.className = 'review-type';
    bar.setAttribute('role', 'radiogroup');
    bar.setAttribute('aria-label', 'Type pairing for review');
    bar.innerHTML = '<span>Type</span>' + PAIRS.map(([id, l, name]) => `<button type="button" role="radio" data-id="${id}" title="${name}" aria-checked="${id === cur}">${l}</button>`).join('');
    bar.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      cur = b.dataset.id;
      root.dataset.type = cur;
      try {
        localStorage.setItem(key, cur);
      } catch {}
      bar.querySelectorAll('button').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
    });
    if (document.body.dataset.review === 'top') bar.style.cssText = 'top:22px;bottom:auto';
    document.body.append(bar);
    const css = document.createElement('style');
    css.textContent = `.review-type{position:fixed;z-index:999;left:50%;bottom:12px;translate:-50% 0;display:flex;align-items:center;gap:2px;padding:4px 4px 4px 12px;border-radius:999px;background:oklch(0.12 0.01 300/.92);color:#fff;font:600 12px/1 system-ui,sans-serif;box-shadow:0 8px 30px -8px #000a;border:1px dashed oklch(0.82 0.13 85/.6)}
.review-type span{margin-right:6px;opacity:.7}.review-type button{all:unset;cursor:pointer;width:28px;height:28px;display:grid;place-items:center;border-radius:999px}
.review-type button[aria-checked=true]{background:oklch(0.82 0.13 85);color:#1a1424}.review-type button:focus-visible{outline:2px solid #fff}`;
    document.head.append(css);
  });
})();
