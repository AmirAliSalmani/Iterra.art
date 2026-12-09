"""Draws the Iterra spiral mark from real dynamics.

The orbit of z0 = 0 under f(z) = z^2 + c, with c just inside the period-2 bulb
near Seahorse Valley, falls into an attracting 2-cycle. Taking every second
point gives the orbit under f∘f, which winds into the cycle point along a
logarithmic spiral (the cycle's multiplier is a complex number just under 1 in
modulus). The mark is that spiral, traced exactly, then scaled to the icon box.
"""
import cmath, math, sys

c = complex(-0.7768, 0.0815)
z = 0j
pts = []
for n in range(4000):
    z = z * z + c
    if n % 2 == 1:
        pts.append(z)
# Fixed point of the second iterate (the 2-cycle point we spiral into).
end = pts[-1]
# Keep the visible winding: from the first time we are within r0 of the end.
rel = [p - end for p in pts]
r0 = max(abs(p) for p in rel[30:])
start = next(i for i, p in enumerate(rel) if i > 10 and abs(p) < r0)
rel = rel[start:]
rel = [p for p in rel if abs(p) > r0 / 18]
# Densify between orbit points with log-spiral interpolation for a smooth path.
dense = []
for a, b in zip(rel, rel[1:]):
    la, lb = cmath.log(a), cmath.log(b)
    if lb.imag - la.imag > math.pi: lb -= 2j * math.pi
    if la.imag - lb.imag > math.pi: lb += 2j * math.pi
    for t in range(6):
        dense.append(cmath.exp(la + (lb - la) * t / 6))
dense.append(rel[-1])
# Normalise into a 64x64 box with padding; orient the spiral to open upward-right.
m = max(abs(p) for p in dense)
rot = cmath.exp(1j * (math.pi / 2 - cmath.phase(dense[0])))
out = [(p / m) * rot for p in dense]
xs = [p.real for p in out]; ys = [p.imag for p in out]
cx, cy = (max(xs) + min(xs)) / 2, (max(ys) + min(ys)) / 2
k = 54 / max(max(xs) - min(xs), max(ys) - min(ys))
out = [complex((p.real - cx) * k, (p.imag - cy) * k) for p in out]
ox, oy = -cx * k, -cy * k  # where the cycle point lands
# Thin the polyline: keep points at least 0.6 units apart.
thin = [out[0]]
for p in out[1:]:
    if abs(p - thin[-1]) >= 0.6: thin.append(p)
out = thin + [out[-1]]
d = 'M' + ' L'.join(f'{32 + p.real:.1f} {32 - p.imag:.1f}' for p in out)
sys.stdout.write(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-label="Iterra">\n'
    f'  <path d="{d}" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>\n'
    f'  <circle cx="{32 + ox:.1f}" cy="{32 - oy:.1f}" r="3" fill="var(--gold, #d9a93a)"/>\n'
    '</svg>\n')
print(f'points={len(out)} start={start}', file=sys.stderr)
