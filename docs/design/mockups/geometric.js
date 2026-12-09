// Geometric thumbnails for the mock-ups (Canvas 2D, drawn once, no animation).
(function () {
  function drawGeometric(canvas, kind) {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const W = (canvas.width = Math.max(1, Math.round(canvas.clientWidth * dpr)));
    const H = (canvas.height = Math.max(1, Math.round(canvas.clientHeight * dpr)));
    const g = canvas.getContext('2d');
    g.clearRect(0, 0, W, H);
    const grad = g.createLinearGradient(0, H, W, 0);
    grad.addColorStop(0, '#0f5c63');
    grad.addColorStop(0.55, '#55218c');
    grad.addColorStop(1, '#d9a93a');
    g.fillStyle = grad;
    g.strokeStyle = grad;
    g.lineJoin = 'round';
    g.lineCap = 'round';
    const pad = W * 0.12;

    if (kind === 'tri') {
      const rec = (ax, ay, bx, by, cx, cy, d) => {
        if (d === 0) {
          g.beginPath();
          g.moveTo(ax, ay);
          g.lineTo(bx, by);
          g.lineTo(cx, cy);
          g.fill();
          return;
        }
        const abx = (ax + bx) / 2, aby = (ay + by) / 2;
        const bcx = (bx + cx) / 2, bcy = (by + cy) / 2;
        const cax = (cx + ax) / 2, cay = (cy + ay) / 2;
        rec(ax, ay, abx, aby, cax, cay, d - 1);
        rec(abx, aby, bx, by, bcx, bcy, d - 1);
        rec(cax, cay, bcx, bcy, cx, cy, d - 1);
      };
      const side = W - 2 * pad;
      const top = H / 2 - (side * 0.866) / 2;
      rec(pad, top + side * 0.866, W - pad, top + side * 0.866, W / 2, top, 5);
    } else if (kind === 'carpet') {
      const rec = (x, y, s, d) => {
        if (d === 0) return g.fillRect(x, y, s, s);
        const t = s / 3;
        for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if (i !== 1 || j !== 1) rec(x + i * t, y + j * t, t, d - 1);
      };
      rec(pad, pad, W - 2 * pad, 4);
    } else if (kind === 'koch' || kind === 'dragon') {
      let pts;
      if (kind === 'koch') {
        pts = [
          [0, 0],
          [1, 0],
          [0.5, 0.866],
          [0, 0],
        ];
        for (let d = 0; d < 4; d++) {
          const n = [];
          for (let i = 0; i < pts.length - 1; i++) {
            const [x1, y1] = pts[i];
            const [x2, y2] = pts[i + 1];
            const dx = (x2 - x1) / 3, dy = (y2 - y1) / 3;
            // peak = first third point + the third-vector turned by 60° outward
            const px = x1 + dx + (dx * 0.5 + dy * 0.866);
            const py = y1 + dy + (-dx * 0.866 + dy * 0.5);
            n.push([x1, y1], [x1 + dx, y1 + dy], [px, py], [x1 + 2 * dx, y1 + 2 * dy]);
          }
          n.push(pts[pts.length - 1]);
          pts = n;
        }
        g.lineWidth = Math.max(1, W / 80);
      } else {
        let turns = [];
        for (let i = 0; i < 11; i++) turns = [...turns, 1, ...turns.slice().reverse().map((t) => -t)];
        let x = 0, y = 0, a = 0;
        pts = [[0, 0]];
        for (const t of [0, ...turns]) {
          a += (t * Math.PI) / 2;
          x += Math.cos(a);
          y += Math.sin(a);
          pts.push([x, y]);
        }
        g.lineWidth = Math.max(1, W / 140);
      }
      const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
      const mx = Math.min(...xs), Mx = Math.max(...xs), my = Math.min(...ys), My = Math.max(...ys);
      const s = (W - 2 * pad) / Math.max(Mx - mx, My - my);
      const ox = (W - (Mx - mx) * s) / 2, oy = (H - (My - my) * s) / 2;
      g.beginPath();
      pts.forEach(([px, py], i) => {
        const X = ox + (px - mx) * s, Y = oy + (py - my) * s;
        if (i) g.lineTo(X, Y);
        else g.moveTo(X, Y);
      });
      g.stroke();
    } else if (kind === 'fern') {
      let x = 0, y = 0, seed = 7;
      const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      const s = (H - 2 * pad) / 10;
      const n = Math.round(W * H * 0.6);
      g.globalAlpha = 0.6;
      for (let i = 0; i < n; i++) {
        const r = rnd();
        let nx, ny;
        if (r < 0.01) { nx = 0; ny = 0.16 * y; }
        else if (r < 0.86) { nx = 0.85 * x + 0.04 * y; ny = -0.04 * x + 0.85 * y + 1.6; }
        else if (r < 0.93) { nx = 0.2 * x - 0.26 * y; ny = 0.23 * x + 0.22 * y + 1.6; }
        else { nx = -0.15 * x + 0.28 * y; ny = 0.26 * x + 0.24 * y + 0.44; }
        x = nx;
        y = ny;
        if (i > 20) g.fillRect(W / 2 + x * s, H - pad - y * s, dpr * 0.8, dpr * 0.8);
      }
      g.globalAlpha = 1;
    }
  }
  window.drawGeometric = drawGeometric;
})();
