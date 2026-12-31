// Motor geométrico: muebles paramétricos, compensación de fresa, acomodo en placas y exportación.
// Unidades: milímetros. Ejes del mueble: x derecha, y arriba, z hacia el frente.
(function (root) {
  'use strict';
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], NX = [-1, 0, 0];
  const CUP = { d: 35, depth: 12.5, edge: 22.5 };

  /* ---------- tableros y uniones ---------- */
  // Un tablero ocupa o + u·U + v·V + n·N, con u en [0,w], v en [0,h], n en [0,t].
  function panel(name, w, h, t, o, U, V, extra) {
    return Object.assign({ name, w, h, t, o, U, V, N: cross(U, V), edges: { bottom: [], right: [], top: [], left: [] }, holes: [], cuts: [], grooves: [], circles: [] }, extra);
  }
  function tabLayout(L) {
    const n = Math.max(1, Math.min(5, Math.round(L / 260)));
    const tw = Math.min(80, L / (2 * n + 1));
    return Array.from({ length: n }, (_, i) => { const c = L * (i + 0.5) / n; return [c - tw / 2, c + tw / 2]; });
  }
  // Espigas en un canto de A que atraviesan B; la caja en B lleva la holgura.
  // Con edgeB, la caja es una muesca abierta en ese canto de B (unión de esquina).
  function joint(A, edge, B, fit, share, edgeB) {
    const vert = edge === 'left' || edge === 'right';
    const L = vert ? A.h : A.w;
    for (const [a, b] of share ? [[L * (1 - share) / 2, L * (1 + share) / 2]] : tabLayout(L)) {
      A.edges[edge].push({ a, b, d: B.t });
      const u = vert ? (edge === 'left' ? [-B.t, 0] : [A.w, A.w + B.t]) : [a, b];
      const v = vert ? [a, b] : (edge === 'bottom' ? [-B.t, 0] : [A.h, A.h + B.t]);
      const pts = [];
      for (const i of u) for (const j of v) for (const k of [0, A.t]) {
        const p = [0, 1, 2].map(q => A.o[q] + i * A.U[q] + j * A.V[q] + k * A.N[q] - B.o[q]);
        pts.push([dot(p, B.U), dot(p, B.V)]);
      }
      const us = pts.map(p => p[0]), vs = pts.map(p => p[1]), g = fit / 2;
      if (edgeB) { const q = edgeB === 'left' || edgeB === 'right' ? vs : us; B.edges[edgeB].push({ a: Math.min(...q) - g, b: Math.max(...q) + g, d: -A.t - g }); }
      else B.holes.push([Math.min(...us) - g, Math.min(...vs) - g, Math.max(...us) + g, Math.max(...vs) + g]);
    }
  }
  function outline(p) {
    if (p.poly) return p.poly;
    const { w, h, edges: e } = p, pts = [], up = (a, b) => a.a - b.a, dn = (a, b) => b.a - a.a;
    pts.push([0, 0]);
    for (const f of [...e.bottom].sort(up)) pts.push([f.a, 0], [f.a, -f.d], [f.b, -f.d], [f.b, 0]);
    pts.push([w, 0]);
    for (const f of [...e.right].sort(up)) pts.push([w, f.a], [w + f.d, f.a], [w + f.d, f.b], [w, f.b]);
    pts.push([w, h]);
    for (const f of [...e.top].sort(dn)) pts.push([f.b, h], [f.b, h + f.d], [f.a, h + f.d], [f.a, h]);
    pts.push([0, h]);
    for (const f of [...e.left].sort(dn)) pts.push([0, f.b], [-f.d, f.b], [-f.d, f.a], [0, f.a]);
    return pts;
  }
  const holePoly = ([a, b, c, d]) => [[a, b], [a, d], [c, d], [c, b]]; // horario: material a la izquierda

  // Recortes grandes (horario): óvalo, o rectángulo de esquinas redondeadas.
  const oval = (x, y, w, h) => Array.from({ length: 120 }, (_, i) => { const a = -i * Math.PI / 60; return [x + w / 2 * Math.cos(a), y + h / 2 * Math.sin(a)]; });
  function roundRect(x, y, w, h, r) {
    const out = [];
    [[1, 1, 90], [1, -1, 0], [-1, -1, -90], [-1, 1, 180]].forEach(([i, j, a0]) => { for (let k = 0; k <= 16; k++) { const a = (a0 - k * 90 / 16) * Math.PI / 180; out.push([x + i * (w / 2 - r) + r * Math.cos(a), y + j * (h / 2 - r) + r * Math.sin(a)]); } });
    return out;
  }
  // Rectángulo redondeado con arcos exactos, antihorario.
  function rrect(x, y, w, h, r) {
    const k = Math.tan(Math.PI / 8), a = w / 2, b = h / 2;
    return [[-a + r, -b, 0], [a - r, -b, k], [a, -b + r, 0], [a, b - r, k], [a - r, b, 0], [-a + r, b, k], [-a, b - r, 0], [-a, -b + r, k]].map(p => ({ x: x + p[0], y: y + p[1], b: p[2] }));
  }
  const grown = (g, o) => rrect(g.x, g.y, g.w + 2 * o, g.h + 2 * o, g.r + o);
  const ANCHOR = 8; // barreno para taquete o pija de muro

  /* ---------- generadores ---------- */
  function carcass(s0) {
    const van = s0.kind === 'vanity', wall = van && s0.mount === 'wall', errs = [];
    // A muro no hay zócalo: los costados solo bajan 20 mm de la base.
    const s = van ? { ...s0, divs: 0, kick: wall ? 20 : s0.kick } : s0;
    const { W, H, D, t, fit } = s, ov = s.over, P = [];
    const front = s.doors ? t + 4 : 0, ds = D - front, hs = H - t, inner = W - 2 * ov - 2 * t, x0 = ov + t;
    const hasBack = s.back !== 'none', inset = 15, zb = hasBack ? inset + t : 0, dd = ds - zb;
    const top = panel('Cubierta', W, D, t, [0, H, 0], X, Z);
    const L = panel('Costado izquierdo', ds, hs, t, [x0, 0, 0], Z, Y);
    const R = panel('Costado derecho', ds, hs, t, [W - ov, 0, 0], Z, Y);
    const base = panel('Base', inner, dd, t, [x0, s.kick + t, zb], X, Z);
    P.push(top, L, R, base);
    joint(L, 'top', top, fit); joint(R, 'top', top, fit);
    joint(base, 'left', L, fit); joint(base, 'right', R, fit);
    const y0 = s.kick + t, clear = hs - y0, gap = (clear - s.shelves * t) / (s.shelves + 1), shelves = [], divs = [];
    for (let i = 0; i < s.shelves; i++) {
      const q = panel('Entrepaño ' + (i + 1), inner, dd, t, [x0, y0 + (i + 1) * (gap + t), zb], X, Z);
      joint(q, 'left', L, fit); joint(q, 'right', R, fit); shelves.push(q); P.push(q);
    }
    if (van) { // paso de plomería en el canto trasero
      const pw = Math.min(300, inner - 160), pd = Math.min(140, dd / 2);
      for (const q of s.drain === 'floor' ? [base, ...shelves] : shelves) q.edges.bottom.push({ a: (inner - pw) / 2, b: (inner + pw) / 2, d: -pd });
    }
    const bay = (inner - s.divs * t) / (s.divs + 1);
    for (let i = 0; i < s.divs; i++) {
      const xr = x0 + (i + 1) * (bay + t);
      const q = panel('División ' + (i + 1), dd, clear, t, [xr, y0, zb], Z, Y);
      joint(q, 'top', top, fit); joint(q, 'bottom', base, fit);
      // Media madera: el entrepaño entra desde el frente.
      for (const e of shelves) {
        const yt = e.o[1] - y0, xl = xr - t - x0, half = dd / 2 + fit / 2, g = fit / 2;
        q.edges.right.push({ a: yt - t - g, b: yt + g, d: -half });
        e.edges.bottom.push({ a: xl - g, b: xl + t + g, d: -half });
      }
      divs.push(q); P.push(q);
    }
    if (hasBack) {
      const full = s.back === 'full', hb = full ? hs - s.kick : Math.min(100, clear);
      const q = panel(full ? 'Trasera' : 'Travesaño trasero', inner, hb, t, [x0, hs - hb, inset], X, Y);
      joint(q, 'left', L, fit); joint(q, 'right', R, fit); joint(q, 'top', top, fit); P.push(q);
      if (van) {
        const us = inner > 700 ? [60, inner / 2, inner - 60] : [60, inner - 60], anchor = (z, v) => us.forEach(x => z.circles.push({ x, y: v, d: ANCHOR, depth: 0 }));
        if (wall) anchor(q, hb - 50);
        if (full) {
          const lo = wall ? t + 90 : t + 30, hi = hb - 110, ch = Math.min(260, hi - lo);
          if (ch < 80 || inner < 420) errs.push('No queda espacio para el paso de plomería en la trasera completa. Usa «Solo travesaño» o aumenta el mueble.');
          else q.cuts.push(roundRect(inner / 2, (lo + hi) / 2, 300, ch, 30));
          if (wall) anchor(q, t + 45);
        } else if (wall) {
          const z = panel('Travesaño inferior', inner, 90, t, [x0, s.kick, inset], X, Y);
          joint(z, 'left', L, fit); joint(z, 'right', R, fit); anchor(z, 45); P.push(z);
        }
      }
    }
    if (van) {
      const zr = ds - 20 - t, fr = panel('Travesaño frontal', inner, 70, t, [x0, hs - 70, zr], X, Y);
      joint(fr, 'left', L, fit); joint(fr, 'right', R, fit); joint(fr, 'top', top, fit); P.push(fr);
      const zf = zb + 42, back = s.faucet ? zf + 42 : zb + 15, front = zr - 10, zc = (back + front) / 2;
      if (s.faucet) top.circles.push({ x: W / 2, y: zf, d: 35, depth: 0 });
      if (s.sink === 'vessel') top.circles.push({ x: W / 2, y: zc, d: 45, depth: 0 });
      else if (s.sink !== 'none') {
        if (s.sinkD > front - back || s.sinkW > inner - 60) errs.push(`El recorte del lavabo no cabe: máximo ${Math.floor(inner - 60)} × ${Math.floor(front - back)} mm con estas medidas. Aumenta el fondo o el ancho.`);
        else top.cuts.push(s.sink === 'oval' ? oval(W / 2, zc, s.sinkW, s.sinkD) : roundRect(W / 2, zc, s.sinkW, s.sinkD, 40));
      }
    }
    const kick = panel('Zócalo', inner, s.kick, t, [x0, 0, ds - 40 - t], X, Y);
    if (!wall) { joint(kick, 'left', L, fit); joint(kick, 'right', R, fit); P.push(kick); }
    if (s.doors) {
      const ow = W - 2 * ov, n = ow > 600 ? 2 : 1, g = 3, dw = (ow - g * (n - 1)) / n, dh = hs - s.kick - g;
      for (let i = 0; i < n; i++) {
        const xl = ov + i * (dw + g), left = i === 0;
        // Cara fresada = cara interior, por eso N apunta hacia atrás.
        const q = panel(n > 1 ? (left ? 'Puerta izquierda' : 'Puerta derecha') : 'Puerta', dw, dh, t, [xl + dw, s.kick, ds + 2 + t], NX, Y,
          { hinge: { x: left ? xl : xl + dw, z: ds + 2, dir: left ? -1 : 1 } });
        const k = dh > 1600 ? 4 : dh > 900 ? 3 : 2, uh = left ? dw - CUP.edge : CUP.edge, ph = left ? 45 : dw - 45;
        for (let j = 0; j < k; j++) q.circles.push({ x: uh, y: 100 + j * (dh - 200) / (k - 1), d: CUP.d, depth: CUP.depth });
        q.circles.push({ x: ph, y: dh > 1200 ? dh / 2 : dh - 70, d: 30, depth: 0 });
        P.push(q);
      }
    }
    return { panels: P, span: bay, gap, dd, errs, lift: wall ? 350 : 0, wall };
  }
  // Repisa flotante: cajón hueco que se desliza sobre un bastidor atornillado al muro.
  function floating(s) {
    const { W, H, D, t, fit, over: ov } = s, P = [], errs = [], cav = H - 2 * t, zf = D - ov - t, inner = W - 2 * ov - 2 * t, c = 1, L = inner - 2 * c, n = s.arms;
    if (cav < 30) errs.push(`El hueco interior queda de ${+cav.toFixed(1)} mm y el bastidor necesita 30. Aumenta el grueso total a ${Math.ceil(2 * t + 30)} mm o usa un tablero más delgado.`);
    if (L / n < 100) errs.push('Los brazos quedan demasiado juntos. Usa menos brazos o una repisa más larga.');
    if (zf - t < 60) errs.push('El fondo es muy corto para el bastidor. Aumenta el fondo.');
    for (let i = 0; i < s.units && !errs.length; i++) {
      const y = i * (H + s.gapY), nm = k => s.units > 1 ? `${k} R${i + 1}` : k;
      const top = panel(nm('Tapa superior'), W, D, t, [0, y + H, 0], X, Z), bot = panel(nm('Tapa inferior'), W, D, t, [0, y + t, 0], X, Z);
      const fr = panel(nm('Frente'), W - 2 * ov, cav, t, [ov, y + t, zf], X, Y);
      const a = panel(nm('Cabecera izquierda'), zf, cav, t, [ov + t, y + t, 0], Z, Y), b = panel(nm('Cabecera derecha'), zf, cav, t, [W - ov, y + t, 0], Z, Y);
      for (const q of [fr, a, b]) { joint(q, 'bottom', bot, fit); if (s.topTabs) joint(q, 'top', top, fit); }
      const hh = cav - c, led = panel(nm('Larguero de muro'), L, hh, t, [ov + t + c, y + t + c / 2, 0], X, Y);
      for (const q of [top, bot, fr, a, b]) q.slide = D * 1.5; // al despiezar, el cajón sale del bastidor
      P.push(top, bot, fr, a, b, led);
      for (let k = 0; k < n; k++) {
        const q = panel(nm('Brazo ' + (k + 1)), zf - t - 2, hh, t, [ov + t + c + L * (k + 0.5) / n + t / 2, y + t + c / 2, t], Z, Y);
        joint(q, 'left', led, fit, 0.6); P.push(q);
      }
      for (let k = 0; k <= n; k++) led.circles.push({ x: k === 0 ? 25 : k === n ? L - 25 : L * k / n, y: hh / 2, d: ANCHOR, depth: 0 });
    }
    return { panels: P, span: L / n, gap: 999, dd: D, errs, lift: 700, wall: true, tall: s.units * H + (s.units - 1) * s.gapY };
  }
  function table(s) {
    const { W, H, D, t, fit } = s, ov = s.over, P = [], fz = 20, ds = D - 2 * fz, hs = H - t, x0 = ov + t, inner = W - 2 * ov - 2 * t;
    const top = panel('Cubierta', W, D, t, [0, H, 0], X, Z);
    const L = panel('Pata izquierda', ds, hs, t, [x0, 0, fz], Z, Y), R = panel('Pata derecha', ds, hs, t, [W - ov, 0, fz], Z, Y);
    P.push(top, L, R);
    for (const q of [L, R]) { if (s.arch > 0) q.edges.bottom.push({ a: 70, b: ds - 70, d: -s.arch }); joint(q, 'top', top, fit); }
    const zs = s.rails === 'two' ? [40, ds - 40 - t] : s.rails === 'back' ? [40] : [(ds - t) / 2];
    zs.forEach((z, i) => {
      const q = panel(zs.length > 1 ? (i ? 'Travesaño frontal' : 'Travesaño trasero') : 'Travesaño', inner, s.railH, t, [x0, hs - s.railH, fz + z], X, Y);
      joint(q, 'left', L, fit); joint(q, 'right', R, fit); joint(q, 'top', top, fit); P.push(q);
    });
    if (s.low) {
      const q = panel('Entrepaño inferior', inner, ds - 60, t, [x0, s.arch + 60 + t, fz + 30], X, Z);
      joint(q, 'left', L, fit); joint(q, 'right', R, fit); P.push(q);
    }
    return { panels: P, span: s.rails === 'two' || s.low ? 0 : 0, gap: hs - s.railH - (s.low ? s.arch + 60 + t : s.arch), dd: ds };
  }

  // Tocador: dos torres de cajones, cajón central y marco de espejo con canal para LED.
  const SLIDES = [250, 300, 350, 400, 450, 500, 550], SLIDE_GAP = 12.7;
  function dresser(s) {
    const { W, H, D, t, fit, over: ov, pedW, rows, kick } = s, P = [], errs = [], notes = [], hw = [], ds = D - 10, hs = H - t, inset = 15, zb = inset + t, zf = ds - t, g = 3;
    const inner = pedW - 2 * t, knee = W - 2 * ov - 2 * pedW, x1 = W - ov - pedW, zr = zb + 10;
    const top = panel('Cubierta', W, D, t, [0, H, 0], X, Z); P.push(top);
    const slide = z0 => SLIDES.filter(l => l <= zf - z0 - 8).pop() || 0, fh = (hs - kick - g) / rows - g, used = {};
    if (inner - 2 * SLIDE_GAP - 2 * t < 80) errs.push('Las torres son muy angostas para un cajón con correderas. Aumenta el ancho de torre.');
    if (knee < 300) errs.push(`Solo quedan ${Math.round(knee)} mm entre torres. Aumenta el ancho del tocador o reduce las torres.`);
    if (fh - t - 23 < 55) errs.push('Los cajones de las torres quedan muy bajos para una corredera de 45 mm. Usa menos cajones o aumenta el alto.');
    if (!slide(zr + t)) errs.push('El fondo no alcanza para correderas de 250 mm. Aumenta el fondo.');
    if (errs.length) return { panels: P, span: 0, gap: 999, dd: ds, errs };
    if (knee < 500) notes.push(`El hueco para las piernas mide ${Math.round(knee)} mm. Para sentarse cómodo conviene tener 500 mm o más.`);
    const free = hs - s.centerH; if (free < 600) notes.push(`Bajo el cajón central quedan ${Math.round(free)} mm libres. Para una silla normal conviene tener 600 mm o más.`);
    // Cajón: x0 y ancho del vano, y del frente, alto del frente, despeje inferior de la caja.
    const drawer = (id, x, w, y, h, lift, z0, pull) => {
      const l = slide(z0), bw = w - 2 * SLIDE_GAP, bx = x + SLIDE_GAP, by = y + lift, bh = h - lift - 15, z1 = zf - l, ex = { pull: pull * l, slide: D * 0.7 }, n = k => `Cajón ${id} ${k}`;
      used[l] = (used[l] || 0) + 1;
      const face = panel(n('frente'), w - 2 * g, h, t, [x + g, y, zf], X, Y, { ...ex, knob: [w / 2 - g, h / 2] });
      const L = panel(n('lateral izq.'), l, bh, t, [bx + t, by, z1], Z, Y, ex), R = panel(n('lateral der.'), l, bh, t, [bx + bw, by, z1], Z, Y, ex);
      const a = panel(n('contrafrente'), bw - 2 * t, bh, t, [bx + t, by, zf - t], X, Y, ex), b = panel(n('respaldo'), bw - 2 * t, bh, t, [bx + t, by, z1], X, Y, ex);
      for (const [q, e] of [[a, 'right'], [b, 'left']]) { joint(q, 'left', L, fit, 1 / 3, e); joint(q, 'right', R, fit, 1 / 3, e); }
      const f = panel(n('fondo'), bw - 2 * t, l - 2 * t, t, [bx + t, by + 10 + t, z1 + t], X, Z, ex);
      joint(f, 'left', L, fit); joint(f, 'right', R, fit);
      face.circles.push({ x: w / 2 - g, y: h / 2, d: 5, depth: 0 }); a.circles.push({ x: a.w / 2, y: y + h / 2 - by, d: 5, depth: 0 });
      P.push(face, a, b, L, R, f);
    };
    const mids = [];
    for (const [k, x] of [['I', ov], ['D', x1]]) {
      const nm = k === 'I' ? 'izquierda' : 'derecha';
      const L = panel(`Torre ${nm} costado izq.`, ds, hs, t, [x + t, 0, 0], Z, Y), R = panel(`Torre ${nm} costado der.`, ds, hs, t, [x + pedW, 0, 0], Z, Y);
      const base = panel(`Torre ${nm} base`, inner, zf - 2 - zb, t, [x + t, kick + t, zb], X, Z), back = panel(`Torre ${nm} trasera`, inner, hs - kick, t, [x + t, kick, inset], X, Y), zo = panel(`Torre ${nm} zócalo`, inner, kick, t, [x + t, 0, ds - 15 - t], X, Y);
      for (const q of [L, R]) joint(q, 'top', top, fit);
      for (const q of [base, back, zo]) { joint(q, 'left', L, fit); joint(q, 'right', R, fit); }
      joint(back, 'top', top, fit); P.push(L, R, base, back, zo); mids.push(k === 'I' ? R : L);
      for (let i = 0; i < rows; i++) drawer(k + (rows - i), x + t, inner, kick + g + i * (fh + g), fh, t + 8, zb, 1 - i / rows * 0.75);
    }
    const kx = ov + pedW, rail = panel('Travesaño del hueco', knee, Math.min(150, free - 50), t, [kx, hs - Math.min(150, free - 50), zr], X, Y);
    joint(rail, 'left', mids[0], fit); joint(rail, 'right', mids[1], fit); joint(rail, 'top', top, fit); P.push(rail);
    drawer('central', kx, knee, hs - s.centerH - g, s.centerH, 10, zr + t, 0.5);
    for (const l in used) hw.push(`${used[l]} ${used[l] > 1 ? 'pares' : 'par'} de correderas telescópicas de ${l} mm (12.7 mm por lado)`);
    hw.push(`${2 * rows + 1} perillas con tornillo de 5 mm`);
    let tall = H;
    if (s.mirror) {
      const { mW, mH, band, ledW, ledZ } = s, r = Math.min(35, band * 0.6), ow = mW - 2 * band, oh = mH - 2 * band, x = (W - mW) / 2;
      if (mW > W) errs.push('El marco del espejo es más ancho que el tocador. Reduce su ancho.');
      if (ow < 150 || oh < 150) errs.push('El marco deja muy poco espejo. Reduce el ancho del borde o aumenta el marco.');
      if (ledZ > t - 5) errs.push(`El canal LED de ${ledZ} mm es muy hondo para tablero de ${t} mm. Deja al menos 5 mm de fondo.`);
      if (ledW > band - 20) errs.push('El canal LED no cabe en el borde del marco. Haz el borde más ancho.');
      if (!errs.length) {
        const shape = () => roundRect(mW / 2, mH / 2, mW, mH, r).reverse();
        const bk = panel('Respaldo de espejo', mW, mH, t, [x, H, 0], X, Y, { poly: shape() }), fr = panel('Marco de espejo', mW, mH, t, [x, H, t], X, Y, { poly: shape(), glass: [mW / 2, mH / 2, ow - 2, oh - 2] });
        fr.cuts.push(roundRect(mW / 2, mH / 2, ow, oh, 12)); fr.grooves.push({ x: mW / 2, y: mH / 2, w: mW - band, h: mH - band, r: Math.max(r - band / 2, ledW / 2 + 6), gw: ledW, depth: ledZ });
        for (const q of [bk, fr]) q.circles.push({ x: mW / 2, y: band / 2, d: 8, depth: 0, cable: true });
        for (const u of [0.25, 0.75]) bk.circles.push({ x: mW * u, y: mH * 0.75, d: ANCHOR, depth: 0 });
        const c = 12, len = 2 * (mW - band + mH - band) / 1000;
        hw.push(`Espejo de ${Math.round(ow - 2)} × ${Math.round(oh - 2)} mm con esquinas de ${c} mm de radio`, `${(Math.ceil(len * 10) / 10).toFixed(1)} m de tira LED flexible para canal de ${ledW} × ${ledZ} mm, con fuente de bajo voltaje`);
        P.push(bk, fr); tall = H + mH;
      }
    }
    return { panels: P, span: 0, gap: 999, dd: ds, errs, notes, hw, tall, wall: s.mirror };
  }

  /* ---------- compensación de fresa ---------- */
  // Vértices {x,y,b}: b es el "bulge" del tramo que sale del vértice (tan de 1/4 del ángulo; + antihorario).
  // Todos los contornos se recorren con el material a la izquierda, así la fresa va siempre a la derecha.
  const unit = (a, b) => { const x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y); return [x / l, y / l]; };
  function corners(poly, fn) {
    const n = poly.length, out = [];
    for (let i = 0; i < n; i++) {
      const p = poly[i], a = unit(poly[(i + n - 1) % n], p), b = unit(p, poly[(i + 1) % n]);
      fn(p, a, b, a[0] * b[1] - a[1] * b[0], (x, y, bulge) => out.push({ x, y, b: bulge || 0 }));
    }
    return out;
  }
  // Forma terminada: cada rincón interior recibe un alivio ("hueso de perro") que pasa justo por la esquina.
  function finished(poly, r, dog) {
    const k = r * Math.SQRT2;
    return corners(poly, (p, a, b, c, add) => {
      if (dog && c < -0.9) { add(p[0] - a[0] * k, p[1] - a[1] * k, -1); add(p[0] + b[0] * k, p[1] + b[1] * k); }
      else add(p[0], p[1]);
    });
  }
  // Centro de la fresa: desplazado un radio fuera del material.
  function toolpath(poly, r, dog) {
    return corners(poly, (p, a, b, c, add) => {
      const n0 = [a[1], -a[0]], n1 = [b[1], -b[0]];
      if (c > 1e-6) { add(p[0] + n0[0] * r, p[1] + n0[1] * r, Math.tan(Math.asin(Math.min(1, c)) / 4)); add(p[0] + n1[0] * r, p[1] + n1[1] * r); return; }
      const m = r / (1 + n0[0] * n1[0] + n0[1] * n1[1]), dx = (n0[0] + n1[0]) * m, dy = (n0[1] + n1[1]) * m;
      add(p[0] + dx, p[1] + dy);
      if (dog && c < -0.9) { const l = r / Math.hypot(dx, dy); add(p[0] + dx * l, p[1] + dy * l); add(p[0] + dx, p[1] + dy); }
    });
  }
  function reverse(v) { const n = v.length; return v.map((_, i) => { const p = v[n - 1 - i], q = v[(2 * n - 2 - i) % n]; return { x: p.x, y: p.y, b: -q.b }; }); }
  function pathLength(v) {
    return v.reduce((s, p, i) => { const q = v[(i + 1) % v.length], c = Math.hypot(q.x - p.x, q.y - p.y); if (!p.b) return s + c; const th = 4 * Math.atan(Math.abs(p.b)); return s + c / (2 * Math.sin(th / 2)) * th; }, 0);
  }
  function flatten(v, step) {
    const out = [];
    v.forEach((p, i) => {
      out.push([p.x, p.y]); if (!p.b) return;
      const q = v[(i + 1) % v.length], th = 4 * Math.atan(p.b), dx = q.x - p.x, dy = q.y - p.y, h = (1 - p.b * p.b) / (4 * p.b);
      const cx = (p.x + q.x) / 2 - dy * h, cy = (p.y + q.y) / 2 + dx * h, n = Math.max(2, Math.ceil(Math.abs(th) / (step || 0.35)));
      for (let k = 1; k < n; k++) { const a = th * k / n, c = Math.cos(a), s = Math.sin(a), x = p.x - cx, y = p.y - cy; out.push([cx + x * c - y * s, cy + x * s + y * c]); }
    });
    return out;
  }

  /* ---------- proyecto completo ---------- */
  const D300 = s => s.D > 300;
  function build(s) {
    const m = s.kind === 'table' ? table(s) : s.kind === 'shelf' ? floating(s) : s.kind === 'dresser' ? dresser(s) : carcass(s), rO = s.dOut / 2, rI = s.dIn / 2, errors = [...(m.errs || [])], warns = [...(m.notes || [])];
    const f = v => +v.toFixed(2);
    // Dos alivios contiguos ocupan 2·√2·r; sin alivios basta el diámetro.
    const need = d => s.dog ? d * Math.SQRT2 : d;
    const slot = Math.min(...m.panels.flatMap(p => p.holes.map(h => Math.min(h[2] - h[0], h[3] - h[1])))), lap = s.t + s.fit;
    if (slot < need(s.dIn)) errors.push(`La fresa de cajas (${f(s.dIn)} mm) no cabe en cajas de ${f(slot)} mm: necesita al menos ${f(need(s.dIn))} mm. Usa la de 1/8" o un tablero más grueso.`);
    if (m.panels.some(p => Object.values(p.edges).flat().some(e => e.d < 0 && e.b - e.a < need(s.dOut)))) errors.push(`La fresa de contorno (${f(s.dOut)} mm) no cabe en las ranuras de ${f(Math.min(lap, ...m.panels.flatMap(p => Object.values(p.edges).flat().filter(e => e.d < 0).map(e => e.b - e.a))))} mm.`);
    if (s.kind !== 'table' && m.gap < 60) errors.push(`Los entrepaños quedan a ${f(m.gap)} mm entre sí. Quita alguno o aumenta el alto.`);
    if (s.kind === 'carcass' && m.span < 80) errors.push('Las divisiones quedan demasiado juntas. Quita alguna o aumenta el ancho.');
    if (s.kind === 'table' && m.gap < 20) errors.push('El travesaño choca con la parte baja de la pata. Reduce su alto o aumenta el alto del mueble.');
    if (s.kind !== 'shelf' && m.panels.some(p => p.w < 60 || p.h < 40 || (s.kind === 'table' && p.name.startsWith('Pata') && p.w < 200))) errors.push('Alguna pieza queda demasiado chica con estas medidas. Aumenta el ancho o el fondo, o reduce el vuelo.');
    if (s.doors && s.t < 15) errors.push('La cazoleta de bisagra mide 12.5 mm de profundidad: con puertas usa tablero de 15 mm o más.');
    if (m.span > 50 * s.t) warns.push(`Claro de ${Math.round(m.span)} mm entre apoyos con tablero de ${f(s.t)} mm: puede pandearse con peso. ${s.kind === 'carcass' ? 'Agrega una división.' : s.kind === 'shelf' ? 'Agrega un brazo.' : 'Usa tablero más grueso.'}`);
    if (s.kind === 'shelf' && D300(s)) warns.push(`Con ${s.D} mm de fondo la palanca sobre el muro es grande. Para carga pesada usa soportes de acero ocultos.`);
    const small = Math.min(...m.panels.flatMap(p => p.circles.map(c => c.d)));
    if (small <= s.dIn) warns.push(`Los barrenos de ${f(small)} mm son menores que la fresa de cajas (${f(s.dIn)} mm) y no llevan recorrido. Hazlos con broca o usa la fresa de 1/8".`);
    if (m.panels.some(p => p.grooves.some(g => g.gw < s.dIn))) errors.push(`La fresa de cajas (${f(s.dIn)} mm) no cabe en el canal LED.`);
    m.panels.forEach((p, i) => {
      // Canal ciego: pasadas paralelas a lo ancho, con 20 % de traslape o más.
      p.grv = p.grooves.map(g => { const e = Math.max(0, g.gw / 2 - rI), n = Math.ceil(2 * e / (rI * 1.6)); return { depth: g.depth, tool: Array.from({ length: n + 1 }, (_, k) => grown(g, n ? -e + 2 * e * k / n : 0)), part: [grown(g, -g.gw / 2), grown(g, g.gw / 2)] }; });
      p.id = i; const o = outline(p);
      p.fin = [finished(o, rO, s.dog), ...p.holes.map(h => finished(holePoly(h), rI, s.dog)), ...p.cuts.map(c => finished(c, rO, false))];
      p.cut = [toolpath(o, rO, s.dog), ...p.holes.map(h => toolpath(holePoly(h), rI, s.dog)), ...p.cuts.map(c => toolpath(c, rO, false))];
      if (s.climb) p.cut = p.cut.map(reverse); // material a la derecha = ascendente con giro M3
      const xs = o.map(q => q[0]), ys = o.map(q => q[1]);
      p.box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
      p.sx = p.box[2] - p.box[0]; p.sy = p.box[3] - p.box[1];
    });
    const nest = pack(m.panels, s); 
    if (nest.left.length) errors.push('No caben en la placa: ' + [...new Set(nest.left.map(p => p.name))].join(', ') + '. Usa una placa mayor' + (s.grain ? ', permite girar la veta' : '') + ' o reduce el mueble.');
    let len = 0; for (const p of m.panels) { for (const c of [...p.cut, ...p.grv.flatMap(g => g.tool)]) len += pathLength(c); for (const c of p.circles) for (const r of rings(c, rI)) len += 2 * Math.PI * r; }
    const area = m.panels.reduce((a, p) => a + p.sx * p.sy, 0) * s.qty;
    return { s, lift: m.lift || 0, wall: !!m.wall, tall: m.tall || s.H, hw: m.hw || [], panels: m.panels, sheets: nest.sheets, errors, warns, length: len * s.qty, use: nest.sheets.length ? area / (nest.sheets.length * s.SL * s.SW) : 0 };
  }
  // Radios del centro de fresa: solo contorno si atraviesa; vaciado concéntrico si es ciego.
  function rings(c, r) {
    const R = c.d / 2 - r; if (R <= 0) return []; if (!c.depth) return [R];
    const a = []; for (let q = R; q > 0.05; q -= r * 0.8) a.push(q); return a.reverse();
  }

  /* ---------- acomodo (MaxRects, mejor lado corto) ---------- */
  function pack(panels, s) {
    const gap = s.dOut + s.sep, m = s.margin + s.dOut / 2, FW = s.SL - 2 * m + gap, FH = s.SW - 2 * m + gap, items = [], sheets = [], left = [];
    for (let k = 0; k < s.qty; k++) for (const p of panels) items.push(p);
    items.sort((a, b) => Math.max(b.sx, b.sy) - Math.max(a.sx, a.sy) || b.sx * b.sy - a.sx * a.sy);
    const spot = (sh, w, h) => { let best = null; for (const f of sh.free) if (w <= f[2] + 1e-6 && h <= f[3] + 1e-6) { const q = Math.min(f[2] - w, f[3] - h); if (!best || q < best.q) best = { q, x: f[0], y: f[1] }; } return best; };
    for (const p of items) {
      const rots = s.grain ? [p.sy > p.sx] : [false, true]; // girada 90°: el lado largo va con el largo de la placa
      const tryIn = sh => { let b = null; for (const r of rots) { const w = (r ? p.sy : p.sx) + gap, h = (r ? p.sx : p.sy) + gap, q = spot(sh, w, h); if (q && (!b || q.q < b.q)) b = { ...q, w, h, r }; } return b; };
      let sh, b = null; for (sh of sheets) if ((b = tryIn(sh))) break;
      if (!b) { sh = { free: [[0, 0, FW, FH]], items: [] }; b = tryIn(sh); if (!b) { left.push(p); continue; } sheets.push(sh); }
      sh.items.push({ p, rot: b.r, x: m + b.x, y: m + b.y, w: b.w - gap, h: b.h - gap });
      const nf = [];
      for (const f of sh.free) {
        if (b.x >= f[0] + f[2] || b.x + b.w <= f[0] || b.y >= f[1] + f[3] || b.y + b.h <= f[1]) { nf.push(f); continue; }
        if (b.x > f[0]) nf.push([f[0], f[1], b.x - f[0], f[3]]);
        if (b.x + b.w < f[0] + f[2]) nf.push([b.x + b.w, f[1], f[0] + f[2] - b.x - b.w, f[3]]);
        if (b.y > f[1]) nf.push([f[0], f[1], f[2], b.y - f[1]]);
        if (b.y + b.h < f[1] + f[3]) nf.push([f[0], b.y + b.h, f[2], f[1] + f[3] - b.y - b.h]);
      }
      sh.free = nf.filter((a, i) => !nf.some((c, j) => j !== i && a[0] >= c[0] && a[1] >= c[1] && a[0] + a[2] <= c[0] + c[2] && a[1] + a[3] <= c[1] + c[3] && (j < i || a[2] !== c[2] || a[3] !== c[3] || a[0] !== c[0] || a[1] !== c[1])));
    }
    return { sheets, left };
  }
  // De coordenadas de pieza a placa. Solo gira (nunca espeja), para conservar la cara fresada.
  function place(it) {
    const b = it.p.box;
    return it.rot ? (x, y) => [it.x + b[3] - y, it.y + x - b[0]] : (x, y) => [it.x + x - b[0], it.y + y - b[1]];
  }
  const move = (v, f) => v.map(p => { const q = f(p.x, p.y); return { x: q[0], y: q[1], b: p.b }; });

  /* ---------- exportación ---------- */
  const n3 = v => { const q = Math.round(v * 1000) / 1000; return String(q === 0 ? 0 : q); };
  // Lista de entidades de una placa; mode: 'tool' (centro de fresa) o 'part' (línea de pieza).
  function entities(S, sheet, mode) {
    const s = S.s, E = [], tag = d => n3(d).replace('.', '_') + 'MM', tool = mode === 'tool';
    for (const it of sheet.items) {
      const f = place(it), src = tool ? it.p.cut : it.p.fin;
      src.forEach((v, i) => { const big = i > it.p.holes.length; E.push({ k: 'poly', v: move(v, f), layer: big ? 'RECORTE_INT_F' + tag(s.dOut) : i ? 'CAJAS_INT_F' + tag(s.dIn) : 'CONTORNO_EXT_F' + tag(s.dOut), kind: big ? 'big' : i ? 'in' : 'out' }); });
      for (const g of it.p.grv) for (const v of tool ? g.tool : g.part) E.push({ k: 'poly', v: move(v, f), layer: 'CANAL_LED_PROF_' + tag(g.depth) + '_F' + tag(s.dIn), kind: 'cup' });
      for (const c of it.p.circles) {
        const q = f(c.x, c.y), layer = (c.depth ? 'CAZOLETA_PROF_' + tag(c.depth) : 'BARRENO_PASANTE') + '_F' + tag(s.dIn);
        for (const r of tool ? rings(c, s.dIn / 2) : [c.d / 2]) E.push({ k: 'circle', x: q[0], y: q[1], r, layer, kind: c.depth ? 'cup' : 'in' });
      }
    }
    // Interiores primero, contornos al final: la pieza no se suelta antes de tiempo.
    const rank = { cup: 0, in: 1, big: 2, out: 3 }; return E.sort((a, b) => rank[a.kind] - rank[b.kind]);
  }
  const ascii = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x20-\x7e]/g, '');
  function dxf(S, sheet, mode) {
    const E = entities(S, sheet, mode), s = S.s, o = [], w = (...a) => { for (let i = 0; i < a.length; i += 2) o.push(a[i], a[i + 1]); };
    const col = { out: 1, in: 5, cup: 3, big: 6 }, layers = new Map([['PLACA', 8], ['ETIQUETAS', 9]]); E.forEach(e => layers.set(e.layer, col[e.kind]));
    w(0, 'SECTION', 2, 'HEADER', 9, '$ACADVER', 1, 'AC1009', 9, '$EXTMIN', 10, 0, 20, 0, 9, '$EXTMAX', 10, n3(s.SL), 20, n3(s.SW), 0, 'ENDSEC');
    w(0, 'SECTION', 2, 'TABLES', 0, 'TABLE', 2, 'LTYPE', 70, 1, 0, 'LTYPE', 2, 'CONTINUOUS', 70, 0, 3, 'Solid line', 72, 65, 73, 0, 40, 0, 0, 'ENDTAB');
    w(0, 'TABLE', 2, 'LAYER', 70, layers.size); for (const [n, c] of layers) w(0, 'LAYER', 2, n, 70, 0, 62, c, 6, 'CONTINUOUS'); w(0, 'ENDTAB', 0, 'ENDSEC', 0, 'SECTION', 2, 'ENTITIES');
    const poly = (v, l) => { w(0, 'POLYLINE', 8, l, 66, 1, 10, 0, 20, 0, 30, 0, 70, 1); for (const p of v) { w(0, 'VERTEX', 8, l, 10, n3(p.x), 20, n3(p.y), 30, 0); if (p.b) w(42, p.b.toFixed(8)); } w(0, 'SEQEND', 8, l); };
    poly([[0, 0], [s.SL, 0], [s.SL, s.SW], [0, s.SW]].map(p => ({ x: p[0], y: p[1], b: 0 })), 'PLACA');
    for (const e of E) e.k === 'poly' ? poly(e.v, e.layer) : w(0, 'CIRCLE', 8, e.layer, 10, n3(e.x), 20, n3(e.y), 30, 0, 40, n3(e.r));
    for (const it of sheet.items) w(0, 'TEXT', 8, 'ETIQUETAS', 10, n3(it.x + it.w / 2 - 40), 20, n3(it.y + it.h / 2), 30, 0, 40, 14, 1, ascii(it.p.name));
    w(0, 'ENDSEC', 0, 'EOF'); return o.join('\r\n') + '\r\n';
  }
  // Trazo SVG con eje Y invertido (H = alto de la placa).
  function svgPath(v, H) {
    let d = `M${n3(v[0].x)} ${n3(H - v[0].y)}`;
    v.forEach((p, i) => { const q = v[(i + 1) % v.length], last = i === v.length - 1; if (p.b) { const c = Math.hypot(q.x - p.x, q.y - p.y), R = c * (1 + p.b * p.b) / (4 * Math.abs(p.b)); d += `A${n3(R)} ${n3(R)} 0 ${Math.abs(p.b) > 1 ? 1 : 0} ${p.b > 0 ? 0 : 1} ${n3(q.x)} ${n3(H - q.y)}`; } else if (!last) d += `L${n3(q.x)} ${n3(H - q.y)}`; });
    return d + 'Z';
  }
  function svg(S, sheet, mode) {
    const { SL, SW } = S.s, col = { out: '#ff0000', in: '#0000ff', cup: '#00aa00', big: '#ff00ff' }, g = new Map([]);
    for (const e of entities(S, sheet, mode)) { if (!g.has(e.layer)) g.set(e.layer, [e.kind, '']); g.get(e.layer)[1] += e.k === 'poly' ? `<path d="${svgPath(e.v, SW)}"/>` : `<circle cx="${n3(e.x)}" cy="${n3(SW - e.y)}" r="${n3(e.r)}"/>`; }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${SL}mm" height="${SW}mm" viewBox="0 0 ${SL} ${SW}"><g fill="none" stroke-width="0.1">` + [...g].map(([n, [k, b]]) => `<g id="${n}" stroke="${col[k]}">${b}</g>`).join('') + '</g></svg>';
  }
  function csv(S) {
    const q = v => '"' + String(v).replace(/"/g, '""') + '"', s = S.s;
    return '\ufeff' + [['Pieza', 'Cantidad', 'Largo con espigas (mm)', 'Ancho con espigas (mm)', 'Espesor (mm)', 'Cajas', 'Barrenos'], ...S.panels.map(p => [p.name, s.qty, Math.max(p.sx, p.sy).toFixed(1), Math.min(p.sx, p.sy).toFixed(1), s.t, p.holes.length, p.circles.length])].map(r => r.map(q).join(',')).join('\r\n');
  }
  const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  function zip(files) {
    const te = new TextEncoder(), parts = [], dir = []; let off = 0, dl = 0;
    for (const [name, text] of files) {
      const n = te.encode(name), d = te.encode(text); let c = 0xffffffff; for (const b of d) c = CRC[(c ^ b) & 255] ^ (c >>> 8); c = (c ^ 0xffffffff) >>> 0;
      const head = (sig, cen) => { const h = new DataView(new ArrayBuffer(cen ? 46 : 30)); let i = 0; const u4 = v => { h.setUint32(i, v, true); i += 4; }, u2 = v => { h.setUint16(i, v, true); i += 2; }; u4(sig); if (cen) u2(20); u2(20); u2(0x800); u2(0); u2(0); u2(0x21); u4(c); u4(d.length); u4(d.length); u2(n.length); u2(0); if (cen) { u2(0); u2(0); u2(0); u4(0); u4(off); } return new Uint8Array(h.buffer); };
      const l = head(0x04034b50), z = head(0x02014b50, 1); parts.push(l, n, d); dir.push(z, n); dl += z.length + n.length; off += l.length + n.length + d.length;
    }
    const e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, dl, true); e.setUint32(16, off, true);
    return new Blob([...parts, ...dir, new Uint8Array(e.buffer)], { type: 'application/zip' });
  }

  const base = { t: 18, fit: 0.2, dog: true, climb: true, tOut: '1/4', tIn: '1/8', d8: 3.175, d4: 6.35, SL: 2440, SW: 1220, margin: 10, sep: 6, grain: true, qty: 1, wood: 'abedul',
    over: 20, kick: 80, shelves: 3, divs: 0, back: 'full', doors: false, arch: 60, rails: 'center', railH: 140, low: false,
    mount: 'floor', sink: 'vessel', sinkW: 420, sinkD: 300, faucet: true, drain: 'wall', units: 1, gapY: 300, arms: 3, topTabs: false,
    pedW: 320, rows: 3, centerH: 100, mirror: true, mW: 800, mH: 600, band: 60, ledW: 12, ledZ: 8 };
  const presets = {
    librero: { label: 'Librero', kind: 'carcass', W: 900, H: 1800, D: 320, shelves: 4, divs: 1 },
    gabinete: { label: 'Gabinete', kind: 'carcass', W: 900, H: 850, D: 420, shelves: 1, doors: true },
    buro: { label: 'Buró', kind: 'carcass', W: 480, H: 550, D: 400, shelves: 1, kick: 100 },
    mesa: { label: 'Mesa', kind: 'table', W: 1400, H: 750, D: 800, over: 150, rails: 'center', railH: 180, arch: 80 },
    escritorio: { label: 'Escritorio', kind: 'table', W: 1200, H: 750, D: 600, over: 40, rails: 'back', railH: 300, arch: 60 },
    banco: { label: 'Banco', kind: 'table', W: 420, H: 450, D: 320, over: 40, rails: 'center', railH: 120, arch: 60 },
    vanity: { label: 'Vanity', kind: 'vanity', W: 900, H: 800, D: 520, shelves: 1, doors: true, kick: 100, back: 'rail' },
    repisa: { label: 'Repisa flotante', kind: 'shelf', W: 900, H: 80, D: 250, over: 15, units: 2 },
    tocador: { label: 'Tocador', kind: 'dresser', W: 1200, H: 760, D: 450, over: 20, kick: 80, wood: 'rosa' }
  };
  const resolve = s => ({ ...s, dOut: s.tOut === '1/8' ? s.d8 : s.d4, dIn: s.tIn === '1/8' ? s.d8 : s.d4 });
  const API = { build: s => build(resolve(s)), base, presets, outline, holePoly, finished, toolpath, reverse, flatten, place, move, rings, entities, dxf, svg, svgPath, grown, csv, zip, pathLength, CUP };
  if (typeof module !== 'undefined') module.exports = API; else root.CNC = API;
})(this);
