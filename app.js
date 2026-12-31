{
  const $ = id => document.getElementById(id), KEY = 'taller-cnc-v1';
  const fresh = type => { const { label, ...p } = CNC.presets[type]; return { ...CNC.base, ...p, type }; };
  const inch = '″', name = { '1/8': '1/8' + inch, '1/4': '1/4' + inch };
  // [campo, etiqueta, mín, máx, paso, ancho completo]; con opciones en vez de mín = lista
  const G = [
    ['Medidas de la repisa (mm)', [['W', 'Largo', 300, 2400, 10], ['H', 'Grueso total', 40, 200, 1], ['D', 'Fondo', 120, 400, 5], ['over', 'Vuelo de tapas', 15, 40, 1]], 'shelf'],
    ['Repisas y bastidor', [['units', 'Cuántas repisas', 1, 5, 1], ['gapY', 'Separación (mm)', 150, 800, 10], ['arms', 'Brazos por repisa', 2, 8, 1], ['topTabs', 'Espigas visibles en la tapa superior', 'chk']], 'shelf'],
    ['Medidas del mueble (mm)', [['W', 'Ancho', 300, 2400, 10], ['H', 'Alto', 300, 2400, 10], ['D', 'Fondo', 200, 1200, 10], ['over', 'Vuelo lateral de cubierta', 15, 400, 5]], 'carcass table vanity dresser'],
    ['Cajones', [['pedW', 'Ancho de torre (mm)', 200, 600, 5], ['rows', 'Cajones por torre', 1, 5, 1], ['centerH', 'Alto del cajón central (mm)', 85, 200, 5], ['kick', 'Zócalo (mm)', 60, 200, 5]], 'dresser'],
    ['Espejo con luz', [['mirror', 'Incluir marco de espejo', 'chk'], ['mW', 'Ancho del marco (mm)', 300, 1800, 10], ['mH', 'Alto del marco (mm)', 300, 1200, 10], ['band', 'Borde del marco (mm)', 35, 150, 5], ['ledW', 'Ancho de canal LED (mm)', 4, 30, 0.5], ['ledZ', 'Hondo de canal LED (mm)', 2, 20, 0.5]], 'dresser'],
    ['Lavabo y plomería', [['mount', 'Montaje', [['floor', 'A piso'], ['wall', 'Flotante, a muro']]], ['drain', 'Salida de drenaje', [['wall', 'Al muro'], ['floor', 'Al piso']]], ['sink', 'Lavabo', [['vessel', 'De sobreponer'], ['oval', 'Empotrado ovalado'], ['rect', 'Empotrado rectangular'], ['none', 'Sin recorte']], 'wide'], ['sinkW', 'Ancho de recorte (mm)', 200, 1200, 5], ['sinkD', 'Fondo de recorte (mm)', 150, 600, 5], ['faucet', 'Barreno para llave de 35 mm', 'chk']], 'vanity'],
    ['Interior', [['shelves', 'Entrepaños', 0, 4, 1], ['kick', 'Zócalo, solo a piso (mm)', 60, 200, 5], ['back', 'Trasera', [['rail', 'Solo travesaño'], ['full', 'Completa con paso']], 'wide'], ['doors', 'Puertas con bisagra de cazoleta', 'chk']], 'vanity'],
    ['Interior', [['shelves', 'Entrepaños', 0, 10, 1], ['divs', 'Divisiones', 0, 5, 1], ['kick', 'Zócalo (mm)', 60, 200, 5], ['back', 'Trasera', [['full', 'Completa'], ['rail', 'Solo travesaño'], ['none', 'Sin trasera']]], ['doors', 'Puertas con bisagra de cazoleta', 'chk']], 'carcass'],
    ['Estructura', [['rails', 'Travesaños', [['center', 'Uno al centro'], ['back', 'Uno atrás'], ['two', 'Dos']]], ['railH', 'Alto del travesaño (mm)', 60, 500, 5], ['arch', 'Hueco entre pies (mm)', 0, 200, 5], ['low', 'Entrepaño inferior', 'chk']], 'table'],
    ['Fresas y compensación', [['tOut', 'Fresa de contornos', 'tool'], ['tIn', 'Fresa de cajas y barrenos', 'tool'], ['d8', 'Diámetro real de 1/8″ (mm)', 2.5, 3.5, 0.005], ['d4', 'Diámetro real de 1/4″ (mm)', 5.5, 7, 0.005], ['fit', 'Holgura de unión (mm)', 0, 1, 0.05], ['climb', 'Sentido de corte', [[1, 'Ascendente'], [0, 'Convencional']]], ['dog', 'Aliviar rincones (hueso de perro)', 'chk']]],
    ['Tablero y placa (mm)', [['t', 'Espesor medido', 6, 40, 0.1], ['qty', 'Muebles a cortar', 1, 20, 1], ['SL', 'Largo de placa', 600, 3660, 10], ['SW', 'Ancho de placa', 400, 2440, 10], ['margin', 'Margen de orilla', 0, 60, 1], ['sep', 'Puente entre cortes', 0, 50, 1], ['wood', 'Acabado en 3D', [['abedul', 'Abedul'], ['nogal', 'Nogal'], ['mdf', 'MDF'], ['blanco', 'Blanco'], ['negro', 'Negro'], ['rosa', 'Rosa']]], ['grain', 'Respetar veta (lado largo con la placa)', 'chk']]]
  ];
  const groups = kind => G.filter(g => !g[2] || g[2].split(' ').includes(kind)), fieldsOf = kind => groups(kind).flatMap(g => g[1]), boot = window.claude?.hot;
  // Valida todo lo que llega de fuera (navegador, archivo) contra los límites del formulario.
  const clean = r => {
    if (!r || !Object.hasOwn(CNC.presets, r.type)) return null; const s = fresh(r.type);
    for (const [k, , a, b] of fieldsOf(s.kind)) {
      const v = r[k]; if (v === undefined) continue;
      if (a === 'chk') s[k] = !!v; else if (a === 'tool') { if (Object.hasOwn(name, v)) s[k] = v; }
      else if (Array.isArray(a)) { if (k === 'climb') s[k] = !!v; else if (a.some(o => o[0] === v)) s[k] = v; }
      else if (Number.isFinite(+v)) s[k] = Math.min(b, Math.max(a, +v));
    }
    for (const k of ['shelves', 'divs', 'qty', 'units', 'arms', 'rows']) s[k] = Math.round(s[k]);
    return s;
  };
  let s = fresh('librero'), S, cur = 0, sel = -1, past = [], next = [], vb, dl = null;

  /* ---------- formulario ---------- */
  function form() {
    $('types').innerHTML = Object.entries(CNC.presets).map(([k, p]) => `<button data-t="${k}" aria-pressed="${k === s.type}">${p.label}</button>`).join('');
    $('form').innerHTML = groups(s.kind).map(([title, fs]) => `<fieldset><legend>${title}</legend>` + fs.map(([k, l, a, b, st]) => {
      if (a === 'chk') return `<label class="chk"><input type="checkbox" id="${k}" ${s[k] ? 'checked' : ''}>${l}</label>`;
      if (a === 'tool') return `<div class="f wide"><span>${l}</span><div class="seg" role="group" aria-label="${l}">${Object.keys(name).map(v => `<button data-k="${k}" data-v="${v}" aria-pressed="${s[k] === v}">${name[v]}</button>`).join('')}</div></div>`;
      if (Array.isArray(a)) return `<label class="f ${b || ''}">${l}<select id="${k}">${a.map(([v, n]) => `<option value="${v}" ${String(k === 'climb' ? +s[k] : s[k]) === String(v) ? 'selected' : ''}>${n}</option>`).join('')}</select></label>`;
      return `<label class="f">${l}<input type="number" id="${k}" min="${a}" max="${b}" step="${st}" value="${s[k]}"></label>`;
    }).join('') + '</fieldset>').join('');
  }
  function set(n, redraw) { past.push(s); if (past.length > 60) past.shift(); next = []; s = n; if (redraw) form(); update(); }
  $('types').onclick = e => { const t = e.target.dataset.t; if (!t || t === s.type) return; const keep = {}; for (const k of ['tOut', 'tIn', 'd8', 'd4', 'fit', 'climb', 'dog', 't', 'SL', 'SW', 'margin', 'sep', 'wood', 'grain']) keep[k] = s[k]; const pw = CNC.presets; if (pw[t].wood || pw[s.type].wood === s.wood) delete keep.wood; sel = -1; set({ ...fresh(t), ...keep }, true); frame('iso'); };
  $('form').onclick = e => { const b = e.target.closest('[data-k]'); if (!b) return; const { k, v } = b.dataset; if (s[k] === v) return; set({ ...s, [k]: v }); b.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); };
  $('form').onchange = e => {
    const i = e.target, f = fieldsOf(s.kind).find(f => f[0] === i.id); if (!f) return; let v;
    if (f[2] === 'chk') v = i.checked; else if (f[0] === 'climb') v = i.value === '1'; else if (Array.isArray(f[2])) v = i.value;
    else { v = i.value === '' ? s[f[0]] : Math.min(f[3], Math.max(f[2], +i.value)); if (f[4] === 1) v = Math.round(v); i.value = v; }
    if (v !== s[f[0]]) set({ ...s, [f[0]]: v });
  };
  const hist = (a, b) => { if (!a.length) return; b.push(s); s = a.pop(); sel = -1; form(); update(); };
  $('undo').onclick = () => hist(past, next); $('redo').onclick = () => hist(next, past);
  addEventListener('keydown', e => { if (!(e.ctrlKey || e.metaKey) || /INPUT|SELECT/.test(e.target.tagName)) return; const k = e.key.toLowerCase(); if (k === 'z') { e.preventDefault(); e.shiftKey ? hist(next, past) : hist(past, next); } else if (k === 'y') { e.preventDefault(); hist(next, past); } });

  /* ---------- actualización ---------- */
  function update() {
    S = CNC.build(s); if (cur >= S.sheets.length) cur = 0; if (sel >= S.panels.length) sel = -1;
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {}
    $('undo').disabled = !past.length; $('redo').disabled = !next.length;
    $('dims').textContent = `${s.type === 'repisa' && s.units > 1 ? s.units + ' repisas flotantes' : CNC.presets[s.type].label} de ${s.W} × ${s.H} × ${s.D} mm, tablero de ${s.t} mm`;
    const opens = S.panels.some(p => p.hinge || p.pull); $('doorL').style.display = opens ? '' : 'none'; $('doorT').textContent = s.kind === 'dresser' ? 'Abrir cajones' : 'Abrir puertas';
    $('hw').hidden = !S.hw.length; $('hwL').innerHTML = S.hw.map(x => `<li>${x}</li>`).join('');
    $('msgs').innerHTML = S.errors.map(m => `<p class="e">${m}</p>`).join('') + S.warns.map(m => `<p>${m}</p>`).join('');
    const bad = S.errors.length > 0; for (const b of ['dl', 'dlSvg', 'cp']) $(b).disabled = bad;
    $('stats').innerHTML = [[S.sheets.length, S.sheets.length === 1 ? 'placa' : 'placas'], [S.panels.length * s.qty, 'piezas'], [Math.round(S.use * 100) + ' %', 'de placa aprovechada'], [(S.length / 1000).toFixed(1) + ' m', 'de recorrido por pasada']].map(([v, l]) => `<div><dt>${l}</dt><dd>${v}</dd></div>`).join('');
    $('tabs').innerHTML = S.sheets.length < 2 ? '' : S.sheets.map((_, i) => `<button data-i="${i}" aria-pressed="${i === cur}">Placa ${i + 1}</button>`).join('');
    const r = d => +(d / 2).toFixed(4);
    $('kO').textContent = `Contorno, fresa ${name[s.tOut]}: ${r(S.s.dOut)} mm hacia afuera`; $('kI').textContent = `Cajas, fresa ${name[s.tIn]}: ${r(S.s.dIn)} mm hacia adentro`; const cup = S.panels.some(p => p.circles.some(c => c.depth)), led = S.panels.some(p => p.grooves.length); $('kC').hidden = !cup && !led; $('kCt').textContent = led ? `Canal LED, ${s.ledZ} mm de profundidad` : 'Cazoleta de bisagra, 12.5 mm de profundidad'; $('kB').hidden = !S.panels.some(p => p.cuts.length); $('kBt').textContent = `Recorte grande, fresa ${name[s.tOut]}: ${r(S.s.dOut)} mm hacia adentro`;
    vb = null; list(); draw(); model(); note();
    const b = [s.W, s.D, S.tall, S.lift].join(); if (b !== box) { box = b; frame(last); }
  }
  function list() { $('list').innerHTML = S.panels.map(p => `<tr class="${p.id === sel ? 'sel' : ''}"><td><button data-p="${p.id}">${p.name}</button></td><td>${s.qty}</td><td>${Math.max(p.sx, p.sy).toFixed(1)}</td><td>${Math.min(p.sx, p.sy).toFixed(1)}</td></tr>`).join(''); }
  function pick(id, zoom) {
    sel = id === sel && !zoom ? -1 : id;
    if (sel >= 0) { const i = S.sheets[cur]?.items.some(x => x.p.id === sel) ? cur : S.sheets.findIndex(h => h.items.some(x => x.p.id === sel)); if (i >= 0) { if (i !== cur) vb = null; cur = i; } }
    list(); draw(); tint(); [...$('tabs').children].forEach((b, i) => b.setAttribute('aria-pressed', i === cur));
  }
  $('list').onclick = e => { const b = e.target.closest('[data-p]'); if (b) { const id = +b.dataset.p; pick(id); $('list').querySelector(`[data-p="${id}"]`)?.focus(); } };
  $('tabs').onclick = e => { const i = e.target.dataset.i; if (i === undefined) return; cur = +i; vb = null; pick(-1, true); };

  /* ---------- placa ---------- */
  const P = 20;
  function draw() {
    const g = $('sheet'), sh = S.sheets[cur], { SL, SW } = s; g.style.aspectRatio = `${SL + 2 * P}/${SW + 2 * P}`;
    if (!vb) vb = [-P, -P, SL + 2 * P, SW + 2 * P]; g.setAttribute('viewBox', vb.join(' '));
    let o = `<rect class="b" width="${SL}" height="${SW}"/>`; if (!sh) { g.innerHTML = o; return; }
    for (const it of sh.items) {
      const f = CNC.place(it), path = v => CNC.svgPath(CNC.move(v, f), SW);
      o += `<g data-p="${it.p.id}"><path class="p ${it.p.id === sel ? 'sel' : ''}" d="${path(it.p.fin[0])}"/>` + it.p.fin.slice(1).map(v => `<path class="h" d="${path(v)}"/>`).join('') + it.p.fin.map(v => `<path class="fin" d="${path(v)}"/>`).join('');
      for (const c of it.p.circles) { const q = f(c.x, c.y); o += `<circle class="fin" cx="${q[0]}" cy="${SW - q[1]}" r="${c.d / 2}"/>`; }
      for (const g of it.p.grv) for (const v of g.part) o += `<path class="fin" d="${path(v)}"/>`;
      o += '</g>';
    }
    if (!S.errors.length) for (const e of CNC.entities(S, sh, 'tool')) {
      const d = e.kind === 'out' || e.kind === 'big' ? S.s.dOut : S.s.dIn, t = c => e.k === 'poly' ? `<path class="${c} ${e.kind}" ${c === 'kerf' ? `stroke-width="${d}"` : ''} d="${CNC.svgPath(e.v, SW)}"/>` : `<circle class="${c} ${e.kind}" ${c === 'kerf' ? `stroke-width="${d}"` : ''} cx="${e.x}" cy="${SW - e.y}" r="${e.r}"/>`;
      o += t('kerf') + t('cen');
    }
    for (const it of sh.items) {
      const cx = it.x + it.w / 2, cy = SW - it.y - it.h / 2, v = it.h > it.w, room = v ? it.h : it.w, z = Math.min(34, room / (it.p.name.length * 0.62), Math.min(it.w, it.h) * 0.4);
      o += `<text style="font-size:${z}px" x="${cx}" y="${cy + z / 3}" ${v ? `transform="rotate(-90 ${cx} ${cy})"` : ''}>${it.p.name}</text>`;
    }
    g.innerHTML = o;
  }
  const setVB = v => { vb = v; $('sheet').setAttribute('viewBox', v.join(' ')); };
  const zoom = k => setVB([vb[0] + vb[2] * (1 - k) / 2, vb[1] + vb[3] * (1 - k) / 2, vb[2] * k, vb[3] * k]);
  const focusBox = (cx, cy, w) => { const h = w * (s.SW + 2 * P) / (s.SL + 2 * P); setVB([cx - w / 2, cy - h / 2, w, h]); };
  $('zi').onclick = () => { if (vb[2] > 20) zoom(1 / 1.6); }; $('zo').onclick = () => { if (vb[2] < s.SL * 2) zoom(1.6); }; $('zf').onclick = () => { vb = null; draw(); };
  $('zc').onclick = () => { // rincón de la primera caja de la pieza elegida, o de la primera que tenga
    const its = S.sheets[cur]?.items || [], it = its.find(i => i.p.id === sel && i.p.holes.length) || its.find(i => i.p.holes.length) || its[0]; if (!it) return;
    const h = it.p.holes[0] || [0, 0], q = CNC.place(it)(h[0], h[1]); focusBox(q[0], s.SW - q[1], 60);
  };
  let drag = null; const g = $('sheet');
  g.onpointerdown = e => { drag = { x: e.clientX, y: e.clientY, v: vb, m: 0, p: e.target.closest('[data-p]')?.dataset.p }; };
  g.onpointermove = e => { if (!drag) return; const k = vb[2] / g.clientWidth, dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (!drag.m && Math.hypot(dx, dy) < 5) return; if (!drag.m) { drag.m = 1; g.setPointerCapture(e.pointerId); } setVB([drag.v[0] - dx * k, drag.v[1] - dy * k, vb[2], vb[3]]); };
  g.onpointercancel = () => drag = null;
  g.onpointerup = () => { const d = drag; drag = null; if (!d || d.m || d.p === undefined) return; const id = +d.p, again = id === sel; pick(id); if (again) { vb = null; draw(); return; } const it = S.sheets[cur].items.find(i => i.p.id === id), r = s.SL / s.SW; focusBox(it.x + it.w / 2, s.SW - it.y - it.h / 2, Math.max(it.w, it.h * r) * 1.15); };

  /* ---------- 3D ---------- */
  const T = window.THREE; let last = 'iso', box = '', wall, ren, scene, cam, orb, grp, ray, ghost = [], busy = false;
  const woods = { abedul: ['#e6c894', '#c79f62'], nogal: ['#8a5a3a', '#5e3821'], mdf: ['#bd9a72', '#b08d66'], blanco: ['#f4f3ef', '#eceae4'], negro: ['#34353b', '#2b2c31'], rosa: ['#f2a3ba', '#f2a3ba'] };
  const render = () => { if (!ren || busy) return; busy = true; requestAnimationFrame(() => { busy = false; ren.render(scene, cam); }); };
  function grain(vert) {
    const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), [a, b] = woods[s.wood]; x.fillStyle = a; x.fillRect(0, 0, 256, 256); x.strokeStyle = b;
    if (s.wood !== 'mdf' && s.wood !== 'rosa') for (let i = 0; i < 46; i++) { const y = i * 5.6 + (i * 37 % 5), am = 2 + i % 4; x.globalAlpha = 0.12 + (i * 29 % 10) / 28; x.lineWidth = 0.6 + (i % 3) * 0.5; x.beginPath(); for (let k = 0; k <= 256; k += 16) { const w = y + Math.sin(k / 256 * Math.PI * 2 + i / 5) * am; vert ? x.lineTo(w, k) : x.lineTo(k, w); } x.stroke(); }
    const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(1 / 420, 1 / 420); t.encoding = T.sRGBEncoding; t.anisotropy = 4; return t;
  }
  function init() {
    const el = $('view');
    try { ren = new T.WebGLRenderer({ antialias: true, alpha: true }); } catch { ren = null; $('noGL').hidden = false; return; }
    ren.setPixelRatio(Math.min(2, devicePixelRatio)); ren.outputEncoding = T.sRGBEncoding; ren.shadowMap.enabled = true; ren.shadowMap.type = T.PCFSoftShadowMap; el.append(ren.domElement);
    scene = new T.Scene(); cam = new T.PerspectiveCamera(32, 1, 10, 40000); scene.add(new T.HemisphereLight(0xffffff, 0xb9c0e0, 0.62));
    const sun = new T.DirectionalLight(0xfff8f0, 0.62); sun.position.set(2200, 3600, 3000); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 3; Object.assign(sun.shadow.camera, { left: -2600, right: 2600, top: 2800, bottom: -2200, near: 100, far: 9000 }); scene.add(sun);
    wall = new T.Group(); wall.add(new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.1, depthWrite: false })), new T.Mesh(new T.PlaneGeometry(1, 1), new T.ShadowMaterial({ opacity: 0.25 }))); wall.children[1].receiveShadow = true; wall.children[1].position.z = 0.5; scene.add(wall);
    const floor = new T.Mesh(new T.PlaneGeometry(30000, 30000), new T.ShadowMaterial({ opacity: 0.28 })); floor.rotation.x = -Math.PI / 2; floor.position.y = -1; floor.receiveShadow = true; scene.add(floor);
    orb = new T.OrbitControls(cam, ren.domElement); orb.enableZoom = true; orb.maxPolarAngle = Math.PI * 0.55; orb.addEventListener('change', render);
    ray = new T.Raycaster(); let d; const c = ren.domElement;
    c.addEventListener('pointerdown', e => d = [e.clientX, e.clientY]);
    c.addEventListener('pointerup', e => { if (!d || Math.hypot(e.clientX - d[0], e.clientY - d[1]) > 5) return; const r = c.getBoundingClientRect(); ray.setFromCamera(new T.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), cam); const h = ray.intersectObjects(ghost.flatMap(q => q.meshes))[0]; if (h) pick(h.object.userData.id); else if (sel >= 0) pick(-1, true); });
    const ro = new ResizeObserver(() => { const w = el.clientWidth, h = el.clientHeight; if (!w || !h) return; ren.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); frame(last); }); ro.observe(el);
  }
  function frame(v) {
    last = v; if (!ren) return; const x = 1 + $('explode').value / 100 * 0.9, a = v === 'front' ? [0, 0.08, 1] : v === 'side' ? [1, 0.08, 0.02] : [0.62, 0.42, 1], n = Math.hypot(...a);
    const mid = S.lift + S.tall / 2, R = Math.hypot(s.W, S.tall, s.D) / 2 * x, half = cam.fov * Math.PI / 360, dist = R / Math.sin(Math.min(half, Math.atan(Math.tan(half) * cam.aspect))) * 1.08;
    orb.target.set(0, mid - R * 0.04, 0); cam.position.set(a[0] / n * dist, mid + a[1] / n * dist, a[2] / n * dist); orb.update(); render();
  }
  function model() {
    if (!ren) return; if (grp) { scene.remove(grp); grp.traverse(o => { o.geometry?.dispose(); if (o.material) { o.material.map?.dispose(); o.material.dispose(); } }); }
    grp = new T.Group(); grp.position.set(-s.W / 2, S.lift, -s.D / 2);
    wall.visible = S.wall; const wh = S.lift + S.tall + 450; wall.scale.set(s.W + 1100, wh, 1); wall.position.set(0, wh / 2, -s.D / 2 - 2); scene.add(grp); const tex = [grain(false), grain(true)];
    ghost = S.panels.map(p => {
      const cups = p.circles.filter(c => c.depth), thru = p.circles.filter(c => !c.depth), node = new T.Group(), meshes = [], mat = new T.MeshStandardMaterial({ map: tex[p.h > p.w ? 1 : 0], roughness: 0.75 });
      const slab = (z, h, cs, out, ins) => {
        const sh = new T.Shape((out || CNC.flatten(p.fin[0])).map(q => new T.Vector2(...q)));
        for (const f of ins || p.fin.slice(1)) sh.holes.push(new T.Path(CNC.flatten(f).map(q => new T.Vector2(...q))));
        for (const c of cs) { const q = new T.Path(); q.absarc(c.x, c.y, c.d / 2, 0, Math.PI * 2, true); sh.holes.push(q); }
        const geo = new T.ExtrudeGeometry(sh, { depth: h, bevelEnabled: false, curveSegments: 20 }); geo.translate(0, 0, z);
        const m = new T.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; m.userData.id = p.id; meshes.push(m); node.add(m);
        node.add(new T.LineSegments(new T.EdgesGeometry(geo, 35), new T.LineBasicMaterial({ color: s.wood === 'negro' ? 0x8a8c96 : 0x3a2a18, transparent: true, opacity: 0.45 })));
      };
      const k = cups.length ? p.t - cups[0].depth : 0;
      const gr = p.grooves[0];
      if (gr) { // canal LED: base entera y dos anillos encima
        const z = p.t - gr.depth, [a, b] = p.grv[0].part; slab(0, z, thru); slab(z, gr.depth, [], null, [b]); slab(z, gr.depth, [], CNC.flatten(a));
        const ring = new T.Shape(CNC.flatten(CNC.grown(gr, gr.gw / 2 - 1)).map(q => new T.Vector2(...q))); ring.holes.push(new T.Path(CNC.flatten(CNC.grown(gr, 1 - gr.gw / 2)).map(q => new T.Vector2(...q))));
        const led = new T.Mesh(new T.ExtrudeGeometry(ring, { depth: gr.depth, bevelEnabled: false }), new T.MeshBasicMaterial({ color: 0xfff4f8 })); led.position.z = z + 0.5; node.add(led);
      } else if (k > 0) { slab(0, k, thru); slab(k, p.t - k, p.circles); } else slab(0, p.t, p.circles);
      if (p.glass) { const m = new T.Mesh(new T.PlaneGeometry(p.glass[2], p.glass[3]), new T.MeshBasicMaterial({ color: 0xc4cedd })); m.position.set(p.glass[0], p.glass[1], 4); node.add(m); }
      if (p.knob) { const m = new T.Mesh(new T.SphereGeometry(13, 20, 14), new T.MeshStandardMaterial({ color: 0xf6f8ff, roughness: 0.15, metalness: 0.1 })); m.position.set(p.knob[0], p.knob[1], p.t + 13); m.castShadow = true; node.add(m); }
      const M = new T.Matrix4().makeBasis(new T.Vector3(...p.U), new T.Vector3(...p.V), new T.Vector3(...p.N)).setPosition(...p.o);
      node.matrixAutoUpdate = false; grp.add(node);
      const c = new T.Vector3(p.w / 2, p.h / 2, p.t / 2).applyMatrix4(M); return { p, node, M, c, mat, meshes };
    });
    pose(); tint();
  }
  function pose() {
    if (!ren) return; const k = $('explode').value / 100 * 0.9, a = $('open').value / 100 * 1.75;
    for (const q of ghost) {
      const M = q.M.clone(), h = q.p.hinge;
      if (h) M.premultiply(new T.Matrix4().makeTranslation(-h.x, 0, -h.z)).premultiply(new T.Matrix4().makeRotationY(h.dir * a)).premultiply(new T.Matrix4().makeTranslation(h.x, 0, h.z));
      const f = h ? 1.6 : 1; M.premultiply(new T.Matrix4().makeTranslation((q.c.x - s.W / 2) * k, q.c.y * k * 0.7, (q.c.z - s.D / 2) * k * f + (q.p.slide || 0) * k + (q.p.pull || 0) * $('open').value / 100 * 0.8)); q.node.matrix.copy(M); q.node.matrixWorldNeedsUpdate = true;
    }
    render();
  }
  function tint() { for (const q of ghost) { const on = q.p.id === sel; q.mat.emissive.set(on ? 0xf0321e : 0); q.mat.emissiveIntensity = on ? 0.55 : 0; } render(); }
  $('explode').oninput = () => { pose(); }; $('explode').onchange = () => frame(last); $('open').oninput = pose;
  $('vIso').onclick = () => frame('iso'); $('vFront').onclick = () => frame('front'); $('vSide').onclick = () => frame('side');

  /* ---------- exportar ---------- */
  const say = t => $('say').textContent = t, stem = () => `${s.type}_${s.W}x${s.H}x${s.D}`, mode = () => $('mode').value;
  function note() { $('modeNote').textContent = mode() === 'tool' ? `La línea ya está desplazada el radio de la fresa (${name[s.tOut]} en contornos, ${name[s.tIn]} en cajas). En tu CAM elige corte «sobre la línea», sin compensar otra vez.` : `La línea es el borde real de la pieza. En tu CAM elige «por fuera» en contornos y «por dentro» en cajas. Los alivios de rincón ya vienen calculados para las fresas elegidas.`; }
  $('mode').onchange = note;
  const readme = () => [`${CNC.presets[s.type].label} ${s.W} x ${s.H} x ${s.D} mm`, 'Unidades: milímetros. Al importar el DXF elige mm.', 'Origen: esquina inferior izquierda de la placa.', `Tablero: ${s.t} mm. Holgura de unión: ${s.fit} mm. Muebles: ${s.qty}.`, `Fresa de contornos: ${s.tOut} pulg (${S.s.dOut} mm). Fresa de cajas: ${s.tIn} pulg (${S.s.dIn} mm).`, $('modeNote').textContent, `Sentido de las líneas: ${s.climb ? 'ascendente' : 'convencional'} (giro M3). Tu CAM puede cambiarlo.`, '', 'Orden sugerido: cazoletas, cajas y barrenos, contornos al final.', 'Agrega puentes de sujeción a los contornos en tu CAM si no usas vacío.', 'Velocidades, avances y profundidad por pasada se definen en tu CAM.', 'Las capas llevan la fresa y, en las cazoletas, la profundidad.', s.doors && s.kind !== 'table' && s.kind !== 'shelf' ? 'Puertas: fresar con la cara interior hacia arriba.' : '',
    ...S.hw.map(x => 'Herraje: ' + x),
    ...(s.kind === 'dresser' ? ['Cajones: atornilla cada frente a su contrafrente. Confirma el espacio lateral con las correderas que compres.', s.mirror ? 'Espejo: ancla el respaldo al muro, pega el espejo sobre el respaldo y coloca el marco con la cara del canal al frente.' : 'Sin espejo.'] : []),
    ...(S.wall ? ['Montaje a muro: barrenos de 8 mm. Ancla a muro macizo o a refuerzo dentro de tablaroca, con taquetes para la carga real.'] : []),
    ...(s.kind === 'shelf' ? ['Repisa: pega y prensa el cajón; atornilla el bastidor al muro, desliza el cajón y fíjalo con pijas por abajo a los brazos.'] : []),
    ...(s.kind === 'vanity' ? ['Vanity: compara el recorte con la plantilla del fabricante del lavabo. Usa tablero resistente a humedad y sella todos los cantos.'] : []), 'Corta primero una unión de prueba con tu tablero real.'].filter((x, i) => x || i === 7).join('\r\n');
  async function save(filename, data) {
    if (!window.claude) { // sitio propio: descarga normal del navegador
      const u = URL.createObjectURL(data instanceof Blob ? data : new Blob([data])), l = document.createElement('a');
      l.href = u; l.download = filename; document.body.append(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 10000); say('Descargando ' + filename); return;
    }
    if (!dl) { say('Aquí no se pueden descargar archivos. Usa «Copiar DXF de esta placa» y pégalo en un archivo .dxf.'); return; }
    try { await dl.save({ filename, data }); say('Archivo entregado: ' + filename); }
    catch (e) { say(e?.code === 'declined' ? 'Descarga cancelada.' : e?.code === 'rate_limited' ? 'Ya hay una descarga pendiente. Espera un momento e intenta de nuevo.' : 'No se pudo descargar. Abre la página en un navegador de escritorio o usa «Copiar DXF de esta placa».'); }
  }
  $('dl').onclick = () => save(stem() + '.zip', CNC.zip([...S.sheets.flatMap((h, i) => [[`placa_${i + 1}.dxf`, CNC.dxf(S, h, mode())], [`placa_${i + 1}.svg`, CNC.svg(S, h, mode())]]), ['lista_de_corte.csv', CNC.csv(S)], ['LEEME.txt', readme()]]));
  $('dlSvg').onclick = () => save(`${stem()}_placa_${cur + 1}.svg`, CNC.svg(S, S.sheets[cur], mode()));
  $('sv').onclick = () => save(stem() + '.json', JSON.stringify(s, null, 1));
  $('cp').onclick = async () => { try { await navigator.clipboard.writeText(CNC.dxf(S, S.sheets[cur], mode())); say(`DXF de la placa ${cur + 1} copiado. Pégalo en un archivo de texto y guárdalo como .dxf.`); } catch { say('El navegador no permitió copiar.'); } };
  $('op').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; let n = null; try { n = clean(JSON.parse(await f.text())); } catch {} if (!n) { say('Ese archivo no es un proyecto de esta aplicación.'); return; } sel = -1; set(n, true); frame('iso'); say('Proyecto abierto.'); };

  function start(d) {
    let saved = null; try { saved = JSON.parse(localStorage.getItem(KEY)); } catch {}
    s = clean(d?.s) || clean(saved) || s; form(); if (T && T.OrbitControls) init(); else $('noGL').hidden = false; update(); frame('iso');
    boot?.snapshot(() => ({ s }));
  }
  boot?.ready ? boot.ready(start) : start(boot?.data);
  window.claude?.use?.('downloads').then(d => dl = d).catch(() => {});
}
