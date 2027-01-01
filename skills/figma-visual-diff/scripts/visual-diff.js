async function visualDiff(cfg) {
  const NS = 'visualdiff';
  const B = await figma.getNodeByIdAsync(cfg.after);
  const pageOf = n => { while (n.type !== 'PAGE') n = n.parent; return n; };
  const page = pageOf(B);
  if (cfg.draw !== false) await figma.setCurrentPageAsync(page); else await page.loadAsync();
  if (cfg.draw !== false || cfg.clear) for (const n of [...page.children]) if (n.getSharedPluginData(NS, 'for') === B.id) n.remove();
  if (cfg.clear) return { cleared: true };
  const A = await figma.getNodeByIdAsync(cfg.before || B.getSharedPluginData(NS, 'before'));
  if (!A) throw new Error('Before frame not found. Pass cfg.before.');
  if (pageOf(A) !== page) await pageOf(A).loadAsync();

  // ---------- formatting ----------
  const rgb = h => ({ r: parseInt(h.slice(1, 3), 16) / 255, g: parseInt(h.slice(3, 5), 16) / 255, b: parseInt(h.slice(5, 7), 16) / 255 });
  const P = (h, o = 1) => [{ type: 'SOLID', color: rgb(h), opacity: o }];
  const hx = c => '#' + [c.r, c.g, c.b].map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join('').toUpperCase();
  const pct = v => Math.round(v * 100) + '%';
  const paints = p => !Array.isArray(p) ? 'Mixed' : p.filter(x => x.visible !== false).map(x => x.type === 'SOLID' ? hx(x.color) + ((x.opacity ?? 1) < 1 ? ' ' + pct(x.opacity) : '') : x.type.startsWith('GRADIENT') ? 'Gradient ' + hx(x.gradientStops[0].color) + ' to ' + hx(x.gradientStops[x.gradientStops.length - 1].color) : cap(x.type)).join(', ') || 'None';
  const num = v => typeof v === 'number' ? String(Math.round(v * 100) / 100) : 'Mixed';
  const unit = v => v.unit === 'AUTO' ? 'Auto' : num(v.value) + (v.unit === 'PERCENT' ? '%' : '');
  const cap = s => typeof s === 'string' ? s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, ' ') : 'Mixed';
  const short = (s, m = 40) => { s = s.replace(/\s+/g, ' ').trim(); return s.length > m ? s.slice(0, m - 1).trim() + '…' : s; };
  const nice = s => s.replace(/ \/ /g, ': ');
  const AL_NAME = { MIN: 'Start', MAX: 'End', CENTER: 'Centre', SPACE_BETWEEN: 'Space between', BASELINE: 'Baseline' };
  const TEXT_PROPS = { Colour: ['fills', paints], Font: ['fontName', f => f.family], Weight: ['fontName', f => f.style], 'Font size': ['fontSize', num], 'Line height': ['lineHeight', unit], 'Letter spacing': ['letterSpacing', unit], Decoration: ['textDecoration', cap], Case: ['textCase', cap] };
  const LAYOUT = /^(Gap|Padding|Direction|Distribution|Cross alignment|Wrap|Width|Height|Size|Position|Width sizing|Height sizing|Placement)$/;
  const segs = (n, k, f) => [...new Set(n.getStyledTextSegments([k]).map(s => f(s[k])))].join(', ');
  const perChar = (n, k, f) => { const o = []; for (const s of n.getStyledTextSegments([k])) for (let i = s.start; i < s.end; i++) o.push(f(s[k])); return o; };
  const isAuto = n => !!n && 'layoutMode' in n && n.layoutMode !== 'NONE';
  const clean = v => JSON.stringify(v, (k, x) => k === 'boundVariables' ? undefined : x);

  // ---------- read one layer ----------
  const snap = (n, o) => {
    const r = {};
    r.Opacity = pct(n.opacity ?? 1);
    if ('blendMode' in n) r['Blend mode'] = cap(n.blendMode);
    if ('rotation' in n) r.Rotation = num(n.rotation);
    if (n.type !== 'TEXT' && 'fills' in n) r.Fill = paints(n.fills);
    if ('strokes' in n) {
      r['Border colour'] = paints(n.strokes);
      if (n.strokes.length) {
        r['Border width'] = n.strokeWeight === figma.mixed ? [n.strokeTopWeight, n.strokeRightWeight, n.strokeBottomWeight, n.strokeLeftWeight].map(num).join(' ') : num(n.strokeWeight);
        r['Border position'] = cap(n.strokeAlign); r['Border dash'] = (n.dashPattern || []).join(' ') || 'Solid';
      }
    }
    if ('cornerRadius' in n) r['Corner radius'] = n.cornerRadius === figma.mixed ? [n.topLeftRadius, n.topRightRadius, n.bottomRightRadius, n.bottomLeftRadius].map(num).join(' ') : num(n.cornerRadius);
    if ('effects' in n) r.Effect = n.effects.filter(e => e.visible).map(e => cap(e.type) + (e.radius !== undefined ? ' ' + (e.offset ? num(e.offset.y) + ' / ' : '') + num(e.radius) : '')).join(', ') || 'None';
    if ('clipsContent' in n) r['Clip content'] = n.clipsContent ? 'On' : 'Off';
    if ('layoutMode' in n) {
      r.Direction = cap(n.layoutMode);
      if (isAuto(n)) {
        if (n.primaryAxisAlignItems !== 'SPACE_BETWEEN') r.Gap = num(n.itemSpacing);
        const p = [n.paddingTop, n.paddingRight, n.paddingBottom, n.paddingLeft]; r.Padding = p.every(x => x === p[0]) ? num(p[0]) : p.map(num).join(' ');
        r.Distribution = AL_NAME[n.primaryAxisAlignItems]; r['Cross alignment'] = AL_NAME[n.counterAxisAlignItems]; r.Wrap = cap(n.layoutWrap || 'NO_WRAP');
      }
    }
    if (n.type === 'TEXT') {
      r.Text = n.characters; for (const k in TEXT_PROPS) r[k] = segs(n, ...TEXT_PROPS[k]);
      r['Text align'] = cap(n.textAlignHorizontal); r['Vertical align'] = cap(n.textAlignVertical);
    }
    if (!o.sub) {
      const group = n.type === 'GROUP' || n.type === 'BOOLEAN_OPERATION', par = n.parent, hug = n.type === 'TEXT' && n.textAutoResize === 'WIDTH_AND_HEIGHT';
      if (isAuto(par) || isAuto(n)) { if ('layoutSizingHorizontal' in n) { r['Width sizing'] = cap(n.layoutSizingHorizontal); r['Height sizing'] = cap(n.layoutSizingVertical); } if (isAuto(par)) r.Placement = n.layoutPositioning === 'ABSOLUTE' ? 'Absolute' : 'In flow'; }
      if (!group) {
        if (!hug && n.layoutSizingHorizontal === 'FIXED') r.Width = num(n.width);
        if (n.type !== 'TEXT' && n.layoutSizingVertical === 'FIXED') r.Height = num(n.height);
      }
      if (!o.root && (!isAuto(par) || n.layoutPositioning === 'ABSOLUTE')) { const g = par.type === 'GROUP' ? par : { x: 0, y: 0 }; r.Position = num(n.x - g.x) + ', ' + num(n.y - g.y); }
    }
    return r;
  };

  // ---------- compare one pair of layers ----------
  const delta = (a, b, o = {}) => {
    const x = snap(a, o), y = snap(b, o), ex = {};
    let d = Object.keys(x).filter(k => k in y && x[k] !== y[k]).map(k => [k, x[k], y[k]]);
    if (!('Border width' in x) && /^[\d.]+$/.test(y['Border width'] || '')) d.push(['Border width', '0', y['Border width']]);
    const w = d.find(r => r[0] === 'Width'), h = d.find(r => r[0] === 'Height');
    if (w && h) { d = d.filter(r => r !== w && r !== h); d.push(['Size', w[1] + ' × ' + h[1], w[2] + ' × ' + h[2]]); }
    if (a.type === 'TEXT' && b.type === 'TEXT' && a.characters === b.characters) {
      let lo = 1e9, hi = -1; const ch = {};
      for (const k in TEXT_PROPS) { const p = perChar(a, ...TEXT_PROPS[k]), q = perChar(b, ...TEXT_PROPS[k]); p.forEach((v, i) => { if (v !== q[i]) { lo = Math.min(lo, i); hi = Math.max(hi, i + 1); if (!ch[k]) ch[k] = [p[i], q[i]]; } }); }
      if (hi > 0 && hi - lo < a.characters.length) { d = d.filter(r => !(r[0] in TEXT_PROPS)); for (const k in ch) d.push([k, ...ch[k]]); ex.range = [lo, hi]; }
    }
    if (Array.isArray(a.fills) && Array.isArray(b.fills)) {
      let img = false;
      a.fills.forEach((f, i) => {
        const g = b.fills[i]; if (!g || f.type !== 'IMAGE' || g.type !== 'IMAGE') return; const n0 = d.length;
        if (f.imageHash !== g.imageHash) { d.push(['Image', 'Original', 'Replaced']); ex.content = true; }
        if (f.scaleMode !== g.scaleMode) d.push(['Image fit', cap(f.scaleMode), cap(g.scaleMode)]);
        if ((f.scaleMode === 'CROP' || g.scaleMode === 'CROP') && clean(f.imageTransform) !== clean(g.imageTransform)) d.push(['Image crop', 'Original', 'Changed']);
        const p = f.filters || {}, q = g.filters || {};
        for (const k of new Set([...Object.keys(p), ...Object.keys(q)])) if ((p[k] || 0) !== (q[k] || 0)) d.push(['Image ' + k, num((p[k] || 0) * 100), num((q[k] || 0) * 100)]);
        if (d.length > n0) img = true;
      });
      const vis = p => p.filter(z => z.visible !== false);
      if (!img && a.type !== 'TEXT' && x.Fill === y.Fill && clean(vis(a.fills)) !== clean(vis(b.fills))) d.push(['Fill', 'Original', 'Adjusted']);
    }
    if ('effects' in a && 'effects' in b && x.Effect === y.Effect && clean(a.effects.filter(e => e.visible)) !== clean(b.effects.filter(e => e.visible))) d.push(['Effect', 'Original', 'Adjusted']);
    return { d, ex };
  };

  // ---------- pair layers ----------
  const aBy = new Map(), bBy = new Map(), sm = new Map(), kidsOf = n => n.type !== 'INSTANCE' && 'children' in n ? n.children : [];
  const each = (n, f) => { f(n); kidsOf(n).forEach(c => each(c, f)); };
  each(A, n => aBy.set(n.id, n));
  const link = (a, b) => { bBy.set(a.id, b); sm.set(b.id, a); };
  const tracked = aBy.has(B.getSharedPluginData(NS, 'src'));
  const generic = /^(Frame|Stack|Row|Cell|Group|Rectangle|Ellipse|Vector|Line|Container|Section|Block|Card header)( \d+)?$/i;
  if (tracked) each(B, n => { const s = n.getSharedPluginData(NS, 'src'); if (aBy.has(s) && !bBy.has(s)) link(aBy.get(s), n); });
  else {
    const sc = new Map(), sig = n => { if (!sc.has(n)) sc.set(n, n.type === 'TEXT' ? n.characters : 'children' in n ? n.children.map(sig).join('|') : ''); return sc.get(n); };
    const same = (a, b) => a.type === b.type && a.name === b.name;
    const match = (a, b) => {
      link(a, b); const ka = kidsOf(a).filter(c => !bBy.has(c.id)), free = new Set(kidsOf(b).filter(c => !sm.has(c.id))), pr = [];
      const take = test => ka.forEach(c => { if (pr.some(p => p[0] === c)) return; const i = a.children.indexOf(c), o = [...free].filter(q => test(c, q)).sort((p, q) => Math.abs(b.children.indexOf(p) - i) - Math.abs(b.children.indexOf(q) - i))[0]; if (o) { free.delete(o); pr.push([c, o]); } });
      take((c, q) => same(c, q) && sig(c) === sig(q)); take(same); pr.forEach(([p, q]) => match(p, q));
    };
    match(A, B);
    const left = (r, m) => { const o = []; each(r, n => { if (!m.has(n.id)) o.push(n); }); return o; };
    for (const a of left(A, bBy)) { if (bBy.has(a.id)) continue; const o = left(B, sm).filter(q => same(a, q) && (sig(a) === sig(q) && sig(a) || !generic.test(a.name) && a.type !== 'TEXT')); const hit = o.find(q => sig(q) === sig(a)) || (o.length === 1 && o[0]); if (hit) match(a, hit); }
    for (let go = true; go;) { go = false; for (const a of left(A, bBy)) { const pb = a.parent && bBy.get(a.parent.id); if (bBy.has(a.id) || !pb) continue; const fa = kidsOf(a.parent).filter(c => !bBy.has(c.id) && c.type === a.type), fb = kidsOf(pb).filter(c => !sm.has(c.id) && c.type === a.type); if (fa.length === fb.length) { match(a, fb[fa.indexOf(a)]); go = true; } } }
  }

  // ---------- find changes ----------
  const close = (p, q) => Math.abs(p - q) < .6, abs = n => n.absoluteBoundingBox, sized = (a, b) => close(a.width, b.width) && close(a.height, b.height);
  // Content that shows outside a frame only matters when clipping is off
  const spills = n => { const p = abs(n); return !n.clipsContent && !!p && 'children' in n && n.children.some(c => { const q = c.visible && c.absoluteRenderBounds; return q && (q.x < p.x - .6 || q.y < p.y - .6 || q.x + q.width > p.x + p.width + .6 || q.y + q.height > p.y + p.height + .6); }); };
  const calm = [];
  const items = [], push = (kind, node, rows, ids, x = {}) => items.push({ kind, nodes: [node], rows, ids, ...x });
  const slot = a => {
    const pb = bBy.get(a.parent.id), sib = a.parent.children, i = sib.indexOf(a); let prev = null, next = null; const ok = c => { const q = bBy.get(c.id); return q && q.visible && q.parent === pb ? q : null; };
    for (let j = i - 1; j >= 0 && !prev; j--) prev = ok(sib[j]); for (let j = i + 1; j < sib.length && !next; j++) next = ok(sib[j]);
    const p = pb.absoluteBoundingBox; if (!p) return null; const g = pb.itemSpacing || 0, e = (prev || next || pb).absoluteBoundingBox;
    if (!isAuto(pb)) return { x: p.x + a.x, y: p.y + a.y, w: Math.max(3, a.width), h: 3 };
    if (pb.layoutMode === 'VERTICAL') return { x: p.x + pb.paddingLeft, y: prev ? e.y + e.height + Math.max(4, Math.min(g / 2, 6)) : e.y - 5, w: Math.max(3, p.width - pb.paddingLeft - pb.paddingRight), h: 3 };
    return { x: prev ? e.x + e.width + Math.max(3, Math.min(g / 2, 12)) : e.x - 5, y: e.y, w: 3, h: e.height };
  };
  const firstText = n => n.type === 'TEXT' ? n : 'findOne' in n ? n.findOne(x => x.type === 'TEXT') : null;
  const plain = n => { const t = firstText(n); return !generic.test(n.name) ? nice(n.name) : t ? (n.layoutMode === 'HORIZONTAL' ? 'Row' : 'Block') + ' with “' + short(t.characters, 24) + '”' : n.name; };
  const compare = async (a, b) => {
    if (a.visible !== b.visible) { push(b.visible ? 'Shown' : 'Hidden', b, [], [a.id], b.visible ? {} : { from: a }); return; }
    if (!b.visible) return;
    if (a.type === 'INSTANCE' && b.type === 'INSTANCE') {
      const rows = [], pa = a.componentProperties, pb = b.componentProperties; let variant = false, content = false;
      const [ma, mb] = await Promise.all([a.getMainComponentAsync(), b.getMainComponentAsync()]);
      for (const k in pb) {
        if (!pa[k] || pa[k].value === pb[k].value) continue; content = true; const t = pb[k].type; if (t === 'VARIANT') variant = true;
        const f = async v => t === 'BOOLEAN' ? (v ? 'On' : 'Off') : t === 'INSTANCE_SWAP' ? ((await figma.getNodeByIdAsync(v)) || { name: 'Other' }).name : String(v);
        rows.push([k.split('#')[0], await f(pa[k].value), await f(pb[k].value)]);
      }
      const same = ma && mb && ma.id === mb.id; if (!same && !variant) { content = true; rows.push(['Component', ma ? ma.name : 'Unknown', mb ? mb.name : 'Unknown']); }
      const own = delta(a, b); if (same) rows.push(...own.d); else rows.push(...own.d.filter(r => LAYOUT.test(r[0]) && !/^(Gap|Padding|Direction)$/.test(r[0])));
      const sub = (x, y) => {
        if (!('children' in x) || !('children' in y)) return;
        x.children.forEach((c, i) => {
          const d = y.children[i]; if (!d || d.type !== c.type) return; const ref = d.componentPropertyReferences || {};
          if (c.visible !== d.visible && !ref.visible) rows.push([d.name + ' visibility', c.visible ? 'Visible' : 'Hidden', d.visible ? 'Visible' : 'Hidden']);
          if (!d.visible || !c.visible) return;
          if (!ref.mainComponent) for (const r of delta(c, d, { sub: true }).d) { if (r[0] === 'Text' && ref.characters) continue; if (r[0] === 'Clip content' && !spills(c) && !spills(d)) { calm.push(a.id); continue; } rows.push([r[0] === 'Text' ? 'Text' : d.name + ' ' + r[0].toLowerCase(), r[1], r[2]]); }
          sub(c, d);
        });
      };
      if (same) sub(a, b);
      if (rows.length) push('Edited', b, rows, [a.id], { content }); return;
    }
    if (a.type !== b.type) { push('Edited', b, [['Layer type', cap(a.type), cap(b.type)]], [a.id], { content: true }); return; }
    const { d, ex } = delta(a, b, { root: a === A });
    if (d.some(r => r[0] === 'Distribution' || r[0] === 'Cross alignment')) {
      const mv = kidsOf(b).filter(c => sm.has(c.id) && sm.get(c.id).parent === a && c.visible).map(c => { const s = sm.get(c.id); return [c, Math.round(c.x - s.x), Math.round(c.y - s.y)]; }).filter(m => m[1] || m[2]);
      if (mv.length) { const [c, dx, dy] = mv[0]; ex.shifted = mv.map(m => m[0]); ex.note = (mv.length > 1 ? mv.length + ' items' : 'Item ' + (b.children.indexOf(c) + 1)) + ' moved ' + [dx && Math.abs(dx) + ' px ' + (dx > 0 ? 'right' : 'left'), dy && Math.abs(dy) + ' px ' + (dy > 0 ? 'down' : 'up')].filter(Boolean).join(', '); }
    }
    if (d.length) push('Edited', b, d, [a.id], ex);
  };
  const visit = async b => {
    const a = sm.get(b.id);
    if (a) {
      const pb = b.parent, pa = a.parent;
      if (b !== B && sm.has(pb.id) && bBy.has(pa.id) && sm.get(pb.id) !== pa) push('Moved', b, [['Parent', plain(pa), plain(pb)]], [a.id]);
      await compare(a, b); if (!b.visible) return;
    } else if (!b.visible) return; else if (sm.has(b.parent.id)) { let n = 0; each(b, c => { if (sm.has(c.id)) n++; }); push('Added', b, [], [b.getSharedPluginData(NS, 'added') || b.id], n ? { note: 'New group around existing layers' } : {}); }
    const kids = kidsOf(b);
    if (a) {
      const ks = kids.filter(c => sm.has(c.id) && sm.get(c.id).parent === a), sq = ks.map(c => a.children.indexOf(sm.get(c.id))), len = sq.map(() => 1), pr = sq.map(() => -1);
      for (let i = 0; i < sq.length; i++) for (let j = 0; j < i; j++) if (sq[j] < sq[i] && len[j] + 1 > len[i]) { len[i] = len[j] + 1; pr[i] = j; }
      const keep = new Set(); let t = len.indexOf(Math.max(0, ...len)); while (t >= 0) { keep.add(t); t = pr[t]; }
      ks.forEach((c, i) => { if (!keep.has(i)) push('Moved', c, [[isAuto(b) ? 'Order' : 'Layer order', String(sq[i] + 1), (kids.indexOf(c) + 1) + ' of ' + kids.length]], [sm.get(c.id).id]); });
    }
    for (const c of kids) await visit(c);
  };
  await visit(B);
  each(A, a => { if (!bBy.has(a.id) && a.parent && bBy.has(a.parent.id) && a.visible) { let n = 0; each(a, c => { if (bBy.has(c.id)) n++; }); push('Removed', a, [], [a.id], { from: a, ...(n ? { note: 'Group removed, its layers were kept' } : {}) }); } });

  // ---------- group repeats, split text edits, name, prioritise ----------
  const hunks = (o, n) => {
    const x = o.split(/(\s+)/).filter(s => s !== ''), y = n.split(/(\s+)/).filter(s => s !== ''), m = x.length, k = y.length; if (m * k > 1e6) return null;
    const t = Array.from({ length: m + 1 }, () => new Uint16Array(k + 1)); for (let i = m - 1; i >= 0; i--) for (let j = k - 1; j >= 0; j--) t[i][j] = x[i] === y[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
    const raw = []; let i = 0, j = 0, c = null; while (i < m || j < k) { if (i < m && j < k && x[i] === y[j]) { if (c) { raw.push(c); c = null; } i++; j++; } else { if (!c) c = { i0: i, i1: i, j0: j, j1: j }; if (j >= k || (i < m && t[i + 1][j] >= t[i][j + 1])) i++; else j++; c.i1 = i; c.j1 = j; } } if (c) raw.push(c);
    const h = []; for (const r of raw) { const p = h[h.length - 1]; if (p && x.slice(p.i1, r.i0).join('').trim() === '') { p.i1 = r.i1; p.j1 = r.j1; } else h.push({ ...r }); }
    const pos = [0]; for (const s of y) pos.push(pos[pos.length - 1] + s.length);
    const near = (z, q, dir) => { for (let w = q; w >= 0 && w < z.length; w += dir) if (z[w].trim()) return z[w]; return ''; };
    return h.map(r => {
      const old = x.slice(r.i0, r.i1).join('').trim(), nw = y.slice(r.j0, r.j1).join('').trim(); let s = pos[r.j0], e = pos[r.j1]; while (s < e && /\s/.test(n[s])) s++; while (e > s && /\s/.test(n[e - 1])) e--;
      if (old && nw) return { s, e, old, nw }; const p = near(y, r.j0 - 1, -1), q = near(y, r.j1, 1), j2 = m0 => [p, m0, q].filter(Boolean).join(' ');
      if (!old && !nw) return { s, e, old: 'Spacing', nw: 'Changed' }; if (!nw) { while (s > 0 && /\s/.test(n[s - 1])) s--; e = s; } return { s, e, old: j2(old), nw: j2(nw), gone: !nw && old };
    });
  };
  const rawLog = B.getSharedPluginData(NS, 'log'), log = rawLog ? new Map() : null;
  if (log) for (const e of JSON.parse(rawLog)) { const id = typeof e === 'string' ? e : e.id, k = typeof e === 'string' || !e.kinds ? ['all'] : e.kinds; log.set(id, [...(log.get(id) || []), ...k]); }
  // Same words in new layers: one entry instead of a removed and an added one
  const words = t => t.replace(/\s+/g, ' ').trim(), textsIn = n => n.type === 'TEXT' ? [n] : 'findAllWithCriteria' in n ? n.findAllWithCriteria({ types: ['TEXT'] }) : [], looks = (ts, k) => ts.flatMap(t => perChar(t, ...TEXT_PROPS[k]).filter((v, i) => /\S/.test(t.characters[i]))).join('|');
  for (const it of [...items]) {
    if (it.kind !== 'Removed' || it.from.type !== 'TEXT') continue;
    const hit = items.find(q => { if (q.kind !== 'Added' || q.note) return false; const ts = textsIn(q.nodes[0]); return ts.length && words(ts.map(t => t.characters).join(' ')) === words(it.from.characters) && Object.keys(TEXT_PROPS).every(k => looks(ts, k) === looks([it.from], k)); });
    if (hit) { const k = textsIn(hit.nodes[0]).length; hit.kind = 'Moved'; hit.note = k > 1 ? 'Same words, now in ' + k + ' layers' : 'Same words, in a new layer'; hit.ids.push(...it.ids); items.splice(items.indexOf(it), 1); }
  }
  // A layer resized in proportion: one entry, not one for every value inside it
  const nums = t => (t.match(/-?\d+(\.\d+)?/g) || []).map(Number), bare = t => t.replace(/-?\d+(\.\d+)?/g, '#');
  const scaled = (r, k) => { if (/#[0-9A-F]{6}/.test(r[1] + r[2]) || /^(Opacity|Order|Layer order|Parent|Text|Image.*)$/.test(r[0]) || bare(r[1]) !== bare(r[2])) return false; const p = nums(r[1]), q = nums(r[2]); return p.length > 0 && p.every((v, i) => Math.abs(v * k - q[i]) < .03 + Math.abs(v) * .002); };
  const ratio = (a, b) => { const k = b.width / a.width; return a.width > 40 && a.height > 40 && Math.abs(k - 1) > .03 && Math.abs(b.height / a.height - k) < .01 ? k : 0; };
  const inside = (n, r) => { for (; n && n !== B; n = n.parent) if (n === r) return true; return false; };
  const roots = []; each(B, b => { const a = sm.get(b.id), k = a && a !== A && 'children' in b && b.children.length && ratio(a, b); if (k && !roots.some(r => inside(b, r.b))) roots.push({ a, b, k }); });
  for (const { a, b, k } of roots) {
    const hit = items.filter(it => it.kind === 'Edited' && inside(it.nodes[0], b) && it.rows.some(r => scaled(r, k))); if (hit.length < 3 && !(hit[0] && hit[0].rows.length > 3)) continue;
    for (const it of hit) { it.rows = it.rows.filter(r => !scaled(r, k)); if (!it.rows.length) items.splice(items.indexOf(it), 1); else if (it.rows.every(r => LAYOUT.test(r[0]))) it.shifted = null; }
    const own = items.find(it => it.kind === 'Edited' && it.nodes[0] === b), row = ['Size', num(a.width) + ' × ' + num(a.height), num(b.width) + ' × ' + num(b.height)], note = 'Everything inside scaled to ' + pct(k);
    if (own) { own.rows.unshift(row); own.note = own.note || note; } else items.push({ kind: 'Edited', nodes: [b], rows: [row], ids: [a.id], note, solo: true });
  }
  // Settings that changed without changing how the frame looks: counted, not listed
  const painted = n => n.type === 'INSTANCE' || ['fills', 'strokes'].some(k => Array.isArray(n[k]) && n[k].some(p => p.visible !== false && (p.opacity ?? 1) > 0)) || ('effects' in n && n.effects.some(e => e.visible));
  const SOFT = /^(Gap|Padding|Direction|Distribution|Cross alignment|Wrap|Width|Height|Size|Width sizing|Height sizing|Placement|Clip content|Text align|Vertical align)$/;
  const looksSame = (a, b, rows) => {
    if (a.type === 'TEXT') { const p = a.absoluteRenderBounds, q = b.absoluteRenderBounds, m = abs(a), n = abs(b); return !!(p && q && m && n) && sized(p, q) && close(p.x - m.x, q.x - n.x) && close(p.y - m.y, q.y - n.y); }
    if ((painted(a) || painted(b)) && !sized(a, b)) return false;
    if (spills(a) !== spills(b) && rows.some(r => r[0] === 'Clip content')) return false;
    if (rows.every(r => /sizing$|^(Placement|Wrap|Clip content)$/.test(r[0])) && sized(a, b)) return true;
    const m = abs(a), n = abs(b);
    return !!(m && n) && kidsOf(b).every(c => { const s = sm.get(c.id); if (!c.visible || !s || s.parent !== a || !s.visible) return true; const p = abs(s), q = abs(c); return !!(p && q) && close(p.x - m.x, q.x - n.x) && close(p.y - m.y, q.y - n.y) && sized(p, q); });
  };
  const isQuiet = it => it.kind === 'Edited' ? !it.content && !it.range && !it.solo && it.rows.length > 0 && it.rows.every(r => SOFT.test(r[0])) && looksSame(sm.get(it.nodes[0].id), it.nodes[0], it.rows) : (it.kind === 'Added' || it.kind === 'Removed') && /^(New group|Group removed)/.test(it.note || '') && !painted(it.nodes[0]);
  const quiet = items.filter(isQuiet), toldAbout = it => { const k = it.ids.flatMap(i => log.get(i) || []); return k.includes('all') || (it.kind === 'Edited' ? it.rows.every(r => k.includes(LAYOUT.test(r[0]) ? 'layout' : 'style')) : k.includes('structure')); };
  const quietUnreported = log ? quiet.filter(it => !toldAbout(it)).length + calm.filter(i => !(log.get(i) || []).some(k => k === 'all' || k === 'style')).length : 0;
  // One entry for the same styling edit on many layers, but never mix reported and unreported ones
  const list = [], gm = new Map();
  for (const it of items) {
    if (quiet.includes(it)) continue;
    const key = it.kind === 'Edited' && !it.content && !it.range && !it.shifted && !it.solo && !it.rows.some(r => r[0] === 'Text') ? JSON.stringify([it.rows, log ? [...new Set(log.get(it.ids[0]) || [])].sort() : '']) : null;
    if (key && gm.has(key)) { const g = gm.get(key); g.nodes.push(it.nodes[0]); g.ids.push(...it.ids); } else { if (key) gm.set(key, it); list.push(it); }
  }
  // The same layer added or removed in three or more places: one entry
  const rk = it => (it.kind === 'Added' || it.kind === 'Removed') && !it.note && !generic.test(it.nodes[0].name) && it.nodes[0].name !== (it.nodes[0].characters || '') ? JSON.stringify([it.kind, it.nodes[0].name, it.nodes[0].type, log ? it.ids.some(i => (log.get(i) || []).some(k => k === 'all' || k === 'structure')) : 0]) : '';
  const rg = {}; for (const it of list) { const k = rk(it); if (k) (rg[k] = rg[k] || []).push(it); }
  for (const g of Object.values(rg)) if (g.length > 2) { const [f, ...o] = g, ts = [...new Set(g.map(i => (firstText(i.nodes[0]) || { characters: '' }).characters).filter(Boolean))]; f.nodes = g.map(i => i.nodes[0]); f.ids = g.flatMap(i => i.ids); if (f.from) f.froms = g.map(i => i.from); f.note = 'In ' + g.length + ' places' + (ts.length ? ': ' + ts.slice(0, 3).map(t => '“' + short(t, 24) + '”').join(', ') + (ts.length > 3 ? ' and ' + (ts.length - 3) + ' more' : '') : ''); for (const i of o) list.splice(list.indexOf(i), 1); }
  const count = {}; each(B, n => count[n.name] = (count[n.name] || 0) + 1);
  const autoName = n => n.type === 'TEXT' && ((sm.get(n.id) || n).characters.replace(/\s+/g, ' ').startsWith(n.name.replace(/\s+/g, ' ').slice(0, 12)) || n.characters.replace(/\s+/g, ' ').startsWith(n.name.replace(/\s+/g, ' ').slice(0, 12)));
  const context = n => { for (let p = n.parent; p && p !== A && p !== B && p.type !== 'PAGE'; p = p.parent) { if (generic.test(p.name)) continue; if (count[p.name] === 1) return nice(p.name); const f = 'findOne' in p && p.findOne(x => x.type === 'TEXT' && x !== n); if (f) return short(f.characters, 26); } return ''; };
  for (const it of list) {
    const n = it.nodes[0], tr = it.rows.find(r => r[0] === 'Text'), t = firstText(n), img = Array.isArray(n.fills) && n.fills.some(f => f.type === 'IMAGE');
    it.title = it.nodes.length > 1 && it.nodes.every(m => m.name === n.name) ? nice(n.name) + ' × ' + it.nodes.length : n.type === 'TEXT' && (autoName(n) || generic.test(n.name)) ? '“' + short(n.characters, 38) + '”' : img ? 'Image (' + n.name + ')' : generic.test(n.name) ? plain(n) : (count[n.name] || 0) > 1 ? (n.type === 'TEXT' && !tr ? nice(n.name) + ' “' + short(n.characters, 28) + '”' : nice(n.name) + (context(n) ? ', ' + context(n) : '')) : nice(n.name);
    if (it.nodes.length > 1 && it.nodes.some(m => m.name !== n.name)) it.title += ' and ' + (it.nodes.length - 1) + ' more';
    if (tr && n.type === 'TEXT') { const h = hunks(tr[1], tr[2]); if (h && h.length) { it.hunks = h; const i = it.rows.indexOf(tr); it.rows.splice(i, 1, ...h.slice(0, 8).map(q => ['Text', q.old, q.nw])); if (h.length > 8) it.note = h.length - 8 + ' more text edits here'; } }
    else if (tr) { const h = hunks(tr[1], tr[2]); if (h && h.length === 1) { tr[1] = h[0].old; tr[2] = h[0].nw; } }
    if (it.range) { const c = n.characters, [s, e] = it.range; let l = s, r = e; while (l > 0 && !/\s/.test(c[l - 1])) l--; while (r < c.length && !/\s/.test(c[r])) r++; it.note = 'Only “' + short(c.slice(s, e), 30) + '”' + (c.slice(l, r) !== c.slice(s, e) ? ' in “' + short(c.slice(l, r), 30) + '”' : ''); }
    if ((it.kind === 'Added' || it.kind === 'Removed') && !it.note) { const q = t ? '“' + short(t.characters, 30) + '”' : '', c = n.parent && !generic.test(n.parent.name) ? nice(n.parent.name) : context(n); it.note = [it.title.includes(q) ? '' : q, c ? (it.kind === 'Added' ? 'in ' : 'from ') + c : ''].filter(Boolean).join(', '); }
    if (it.kind === 'Hidden' || it.kind === 'Shown') it.note = (it.kind === 'Hidden' ? 'Now hidden' : 'Now visible') + (n.parent && !generic.test(n.parent.name) ? ' in ' + nice(n.parent.name) : '');
    const kindOf = r => it.kind !== 'Edited' ? 'structure' : r[0] === 'Text' ? 'text' : LAYOUT.test(r[0]) ? 'layout' : it.content && !/colour|fill|radius|border|effect|opacity|font|weight|height|spacing|image/i.test(r[0]) ? 'structure' : r[0] === 'Image' ? 'structure' : 'style';
    const said = new Set(log ? it.ids.flatMap(i => log.get(i) || []) : ['all']), known = k => said.has('all') || said.has(k);
    it.hidden = it.rows.length ? it.rows.filter(r => !known(kindOf(r))) : known('structure') ? [] : [1];
    it.unreported = it.hidden.length > 0; it.tier = it.unreported ? 1 : tr || it.content || it.kind !== 'Edited' ? 2 : 3;
  }
  for (const it of list) if (it.rows.length > 6 && !it.hunks) { const rank = r => it.hidden.includes(r) * 2 + (r[0] === 'Text'); it.rows.sort((p, q) => rank(q) - rank(p)); it.more = it.rows.length - 5; it.rows = it.rows.slice(0, 5); }
  const nQuiet = quiet.length + calm.length, unrep = list.filter(i => i.unreported).length, check = cfg.view === 'check';
  const inView = it => !check || (log ? it.tier === 1 : it.tier < 3);
  const out = () => ({ before: A.id, after: B.id, tracked, view: check ? 'check' : 'all', report: !!log, count: list.length, unreported: unrep, drawn: list.filter(inView).length, noVisibleEffect: nQuiet, noVisibleEffectUnreported: quietUnreported, items: list.map(i => (i.n ? i.n + '. ' : '') + '[' + ['', 'CHECK', 'content', 'style'][i.tier] + '] ' + i.kind + ' ' + i.title + (i.note ? ' (' + i.note + ')' : '') + (i.rows.length ? ': ' + i.rows.map(r => r[0] + ' ' + short(r[1], 40) + ' → ' + short(r[2], 40) + (i.unreported && i.hidden.includes(r) ? ' !' : '')).join('; ') : '') + (i.more ? '; and ' + i.more + ' more values' : '')) });
  if (cfg.draw === false || !list.length) { if (cfg.draw !== false && nQuiet) return { ...out(), note: 'Nothing drawn: only settings with no visible effect changed.' }; return out(); }

  // ---------- geometry ----------
  const fonts = new Map(), badFonts = new Set(), fk = f => f.family + '|' + f.style;
  for (const s of ['Regular', 'Medium', 'Semi Bold', 'Bold']) fonts.set('Inter|' + s, { family: 'Inter', style: s });
  for (const it of list) if (it.nodes[0].type === 'TEXT') for (const s of it.nodes[0].getStyledTextSegments(['fontName'])) fonts.set(fk(s.fontName), s.fontName);
  await Promise.all([...fonts.values()].map(f => figma.loadFontAsync(f).catch(() => badFonts.add(fk(f)))));
  const canMeasure = n => n.getStyledTextSegments(['fontName']).every(s => !badFonts.has(fk(s.fontName)));
  const measure = (n, f, t, mode) => { const c = n.clone(); page.appendChild(c); const L = c.characters.length; if (t < L) c.deleteCharacters(t, L); if (f > 0) c.deleteCharacters(0, f); if (c.textTruncation === 'ENDING') c.textTruncation = 'DISABLED'; c.textAutoResize = mode; if (mode === 'HEIGHT') c.resize(n.width, c.height); const r = { w: c.width, h: c.height }; c.remove(); return r; };
  const wordBox = (n, s, e) => {
    if (!canMeasure(n)) return null; const lh = n.lineHeight !== figma.mixed && n.lineHeight.unit === 'PIXELS' ? n.lineHeight.value : measure(n, 0, 1, 'WIDTH_AND_HEIGHT').h, tx = n.characters, hug = n.textAutoResize === 'WIDTH_AND_HEIGHT', ends = []; for (let i = 1; i <= tx.length; i++) if (i === tx.length || tx[i] === ' ' || tx[i] === '\n') ends.push(i);
    const memo = {}, line = k => memo[k] ?? (memo[k] = hug ? tx.slice(0, k).split('\n').length : Math.round(measure(n, 0, k, 'HEIGHT').h / lh)), at = ends.findIndex(x => x >= e), L = line(ends[at]); let ls = 0, le = ends[at];
    if (L > 1) for (let i = at; i >= 0; i--) if (line(ends[i]) < L) { ls = ends[i] + 1; break; } for (let i = at + 1; i < ends.length; i++) { if (line(ends[i]) > L) break; le = ends[i]; }
    if (s < ls) return null; const W = (a, b) => a < b ? measure(n, a, b, 'WIDTH_AND_HEIGHT').w : 0, p = n.absoluteBoundingBox, full = W(ls, le), off = n.textAlignHorizontal === 'CENTER' ? (n.width - full) / 2 : n.textAlignHorizontal === 'RIGHT' ? n.width - full : 0, x0 = W(ls, e), w = W(s, e);
    return { x: p.x + off + x0 - w, y: p.y + (L - 1) * lh, w, h: lh, right: p.x + off + full };
  };
  const bb = n => { const r = (n.type === 'TEXT' && n.absoluteRenderBounds) || n.absoluteBoundingBox || B.absoluteBoundingBox; return { x: r.x, y: r.y, w: r.width, h: r.height }; }, grow = (r, p) => ({ ...r, x: r.x - p, y: r.y - p, w: r.w + 2 * p, h: r.h + 2 * p });
  for (const it of list) {
    const n = it.nodes[0]; it.boxes = [];
    if (it.from) { it.boxes = (it.froms || [it.from]).map(f => { const s = slot(f); return s ? { ...s, line: true } : grow(bb(bBy.get(f.parent.id)), 3); }); continue; }
    if (it.hunks && it.rows.every(r => r[0] === 'Text')) for (const h of it.hunks) { const w = wordBox(n, h.s, h.e); if (!w) { it.boxes = []; break; } it.boxes.push(h.gone ? { x: w.x + 1, y: w.y + 2, w: 3, h: w.h - 4, line: true, right: w.right, old: h.gone } : { ...grow(w, 1), tint: true, old: h.old }); }
    if (it.range) { const w = wordBox(n, ...it.range); if (w) it.boxes = [grow(w, 1)]; }
    if (it.boxes.length) continue;
    if (it.shifted) { it.boxes = it.shifted.map(m => grow(bb(m), 4)); continue; }
    const vis = kidsOf(n).filter(c => c.visible), sides = 'strokeTopWeight' in n ? [n.strokeTopWeight, n.strokeRightWeight, n.strokeBottomWeight, n.strokeLeftWeight] : [], on = sides.map((v, i) => v > 0 ? i : -1).filter(i => i >= 0), q = n.absoluteBoundingBox;
    if (it.nodes.length === 1 && it.rows.length && it.rows.every(r => r[0].startsWith('Border')) && on.length === 1) { const i = on[0]; it.boxes = [i === 0 ? { x: q.x, y: q.y - 3, w: q.width, h: 7 } : i === 2 ? { x: q.x, y: q.y + q.height - 4, w: q.width, h: 7 } : i === 1 ? { x: q.x + q.width - 4, y: q.y, w: 7, h: q.height } : { x: q.x - 3, y: q.y, w: 7, h: q.height }]; }
    else if (it.nodes.length === 1 && it.rows.length === 1 && it.rows[0][0] === 'Gap' && vis.length > 1) { const v = n.layoutMode === 'VERTICAL', k = vis.map(c => c.absoluteBoundingBox); it.boxes = k.slice(1).map((c, i) => v ? { x: c.x, y: k[i].y + k[i].height, w: c.width, h: c.y - k[i].y - k[i].height, gap: true } : { x: k[i].x + k[i].width, y: c.y, w: c.x - k[i].x - k[i].width, h: c.height, gap: true }).filter(z => z.w > 0 && z.h > 0); }
    if (!it.boxes.length) it.boxes = it.nodes.map(m => grow(bb(m), m.type === 'TEXT' ? 4 : 3));
  }
  const O = B.absoluteBoundingBox;
  list.sort((p, q) => p.tier - q.tier || (Math.abs(p.boxes[0].y - q.boxes[0].y) < 16 ? p.boxes[0].x - q.boxes[0].x : p.boxes[0].y - q.boxes[0].y)); list.forEach((it, i) => it.n = i + 1);

  // ---------- draw highlights ----------
  const KIND = { Edited: '#1F5FE0', Added: '#0B7A4B', Shown: '#0B7A4B', Removed: '#C4231C', Hidden: '#C4231C', Moved: '#6D28D9' }, AMBER = '#B45309', QUIET = '#64748B', col = it => it.tier === 1 ? AMBER : it.tier === 3 ? QUIET : KIND[it.kind];
  const T = (s, st, sz, lh, c) => { const t = figma.createText(); t.fontName = { family: 'Inter', style: st }; t.characters = s; t.fontSize = sz; t.lineHeight = { unit: 'PIXELS', value: lh }; t.fills = P(c); return t; };
  const stack = (d, name, gap = 0, pad = [0, 0, 0, 0]) => { const f = figma.createAutoLayout(d, { name, itemSpacing: gap }); f.fills = []; [f.paddingTop, f.paddingRight, f.paddingBottom, f.paddingLeft] = pad; return f; };
  const badge = (it, was) => { const c = col(it), f = stack('HORIZONTAL', 'Badge ' + it.n, 6, [2, was ? 8 : 4, 2, was ? 8 : 4]); f.minWidth = 22; f.primaryAxisAlignItems = f.counterAxisAlignItems = 'CENTER'; f.cornerRadius = 10; f.fills = P(it.tier === 3 ? '#FFFFFF' : c); if (it.tier === 3) f.strokes = P(c); f.appendChild(T(String(it.n), 'Bold', 12, 16, it.tier === 3 ? '#334155' : '#FFFFFF')); if (was) f.appendChild(T(was, 'Medium', 12, 16, '#FFFFFF')); return f; };
  const ov = figma.createFrame(); page.appendChild(ov); ov.name = 'Change highlights (delete to clear)'; ov.setSharedPluginData(NS, 'for', B.id); ov.fills = []; ov.clipsContent = false; ov.resize(O.width, O.height); ov.x = O.x; ov.y = O.y;
  for (const it of list.filter(inView).reverse()) for (const b of it.boxes) { const c = col(it), r = figma.createRectangle(); ov.appendChild(r); r.name = 'Highlight ' + it.n; r.resize(Math.max(1, b.w), Math.max(1, b.h)); r.x = b.x - O.x; r.y = b.y - O.y; if (b.line) { r.fills = P(c); r.cornerRadius = 1.5; } else if (b.gap) r.fills = P(c, .16); else { r.fills = b.tint ? P(c, it.tier === 1 ? .18 : .1) : []; r.strokes = P(c); r.strokeWeight = it.tier === 1 ? 2.5 : it.tier === 2 ? 1.5 : 1; if (it.tier === 3) r.dashPattern = [4, 3]; const cr = it.nodes[0].cornerRadius; r.cornerRadius = !b.tint && typeof cr === 'number' && cr ? cr + 3 : Math.min(4, b.h / 2); } }
  const solid = B.findAll(n => /^(TEXT|ELLIPSE|VECTOR)$/.test(n.type) && n.absoluteRenderBounds).map(n => { const r = n.absoluteRenderBounds; return { x: r.x, y: r.y, w: r.width, h: r.height, id: n.id }; }), placed = []; let clash = 0;
  const hit = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  for (const it of list.filter(inView)) for (const [bi, b] of it.boxes.entries()) {
    if (b.gap && bi) continue; const first = it.unreported && it.hidden[0], was = it.tier !== 1 ? null : b.old ? (b.line ? 'removed “' : 'was “') + short(b.old, 24) + '”' : it.kind === 'Edited' && first && first[1] ? (first[0] === 'Text' ? 'was ' : first[0] + ' was ') + short(first[1], 24) : 'not reported', f = badge(it, was); ov.appendChild(f);
    const W = f.width, H = f.height, cx = b.x + b.w / 2 - W / 2, cy = b.y + b.h / 2 - H / 2, own = b.right !== undefined, cand = []; if (own) cand.push([Math.max(b.right, b.x + b.w) + 6, cy]);
    cand.push([b.x - W, cy], [b.x + b.w, cy], [b.x + b.w - W / 2, b.y - H / 2], [b.x - W / 2, b.y - H / 2], [b.x + b.w - W / 2, b.y + b.h - H / 2], [b.x - W / 2, b.y + b.h - H / 2], [cx, b.y - H], [cx, b.y + b.h], [b.x + b.w - W * 2, b.y - H / 2], [b.x + W, b.y - H / 2]); if (own) cand.push([Math.max(b.right, b.x + b.w) + 6 + W + 4, cy]);
    let best = null; cand.forEach(([x, y], k) => { const q = { x, y, w: W, h: H }; let s = k * 2; for (const o of solid) if (!(own && (k === 0 || k === cand.length - 1) && o.id === it.nodes[0].id)) s += hit(q, o) * 3; for (const o of placed) s += hit(grow(q, 1), o) * 8; if (x < O.x || y < O.y || x + W > O.x + O.width || y + H > O.y + O.height) s += 400; if (!best || s < best.s) best = { s, q }; });
    if (best.s >= 40) clash++; placed.push(best.q); f.x = best.q.x - O.x; f.y = best.q.y - O.y;
  }
  ov.locked = true;

  // ---------- draw change list ----------
  const pn = stack('VERTICAL', 'Change list', 20, [20, 20, 20, 20]); page.appendChild(pn); pn.setSharedPluginData(NS, 'for', B.id); pn.fills = P('#FFFFFF'); pn.cornerRadius = 12; pn.strokes = P('#D4D4D8'); pn.resize(440, 100); pn.counterAxisSizingMode = 'FIXED'; pn.primaryAxisSizingMode = 'AUTO';
  const many = (n, w) => n + ' ' + w + (n === 1 ? '' : 's'), line = s => { const d = T(s, 'Regular', 13, 18, '#52525B'); pn.appendChild(d); d.layoutSizingHorizontal = 'FILL'; d.textAutoResize = 'HEIGHT'; return d; };
  pn.appendChild(T(check && log ? (unrep ? unrep + ' to check' : 'Nothing to check') : many(list.length, 'change'), 'Semi Bold', 20, 28, '#18181B'));
  if (check && log && !unrep) line(list.length === 1 ? 'The agent reported the one change found.' : 'The agent reported all ' + list.length + ' changes found.');
  if (check && !log) line('There’s no agent report to check against, so this shows content and structure only.');
  for (const [t, h, s] of [[1, 'Check these first', 'The agent didn’t report these.'], [2, 'Content and structure', ''], [3, 'Styling', '']]) {
    const g = list.filter(i => i.tier === t && inView(i)); if (!g.length) continue; const sec = stack('VERTICAL', h, 10); pn.appendChild(sec); sec.layoutSizingHorizontal = 'FILL'; const hd = stack('VERTICAL', 'Section header'); sec.appendChild(hd); if (!check || t !== 1) hd.appendChild(T(h + ' (' + g.length + ')', 'Semi Bold', 15, 22, t === 1 ? '#7A4100' : '#18181B')); if (s) hd.appendChild(T(s, 'Regular', 13, 18, '#52525B'));
    for (const it of g) {
      const r = stack('HORIZONTAL', it.n + ' ' + it.title, 10, t === 1 ? [10, 12, 10, 12] : [0, 0, 0, 0]); sec.appendChild(r); r.layoutSizingHorizontal = 'FILL'; if (t === 1) { r.fills = P('#FFF5E0'); r.cornerRadius = 8; } r.appendChild(badge(it)); const st = stack('VERTICAL', 'Details', 1); r.appendChild(st); st.layoutSizingHorizontal = 'FILL';
      const kd = it.kind === 'Edited' ? '' : it.kind + ': ', tt = T(kd + it.title, 'Medium', 13, 20, '#18181B'); st.appendChild(tt); tt.textTruncation = 'ENDING'; tt.maxLines = 1; tt.layoutSizingHorizontal = 'FILL'; if (kd) { tt.setRangeFills(0, kd.length, P(t === 1 ? AMBER : KIND[it.kind])); tt.setRangeFontName(0, kd.length, { family: 'Inter', style: 'Semi Bold' }); }
      let tg = it.from ? bBy.get(it.from.parent.id) : it.nodes[0]; while (tg && tg.type !== 'PAGE') { try { tt.setRangeHyperlink(0, tt.characters.length, { type: 'NODE', value: tg.id }); break; } catch (e) { tg = tg.parent; } }
      const para = s => { const d = T(s, 'Regular', 13, 18, '#52525B'); st.appendChild(d); d.layoutSizingHorizontal = 'FILL'; d.textAutoResize = 'HEIGHT'; return d; }; if (it.note) para(it.note);
      for (const row of it.rows) { const [p, o, nw] = row, so = /^#[0-9A-F]{6}$/.test(o), sn = /^#[0-9A-F]{6}$/.test(nw), s1 = (so ? '■ ' : '') + short(o, 44), s2 = (sn ? '■ ' : '') + short(nw, 44), full = p + '  ' + s1 + ' → ' + s2 + (t === 1 && it.hidden.length < it.rows.length && it.hidden.includes(row) ? '  (not reported)' : ''), d = para(full), a = p.length + 2, b = a + s1.length, c = b + 3, e = c + s2.length; if (so) d.setRangeFills(a, a + 1, P(o)); if (!/Order|order|Parent/.test(p) && o !== 'None') d.setRangeTextDecoration(a + (so ? 2 : 0), b, 'STRIKETHROUGH'); d.setRangeFontName(c, e, { family: 'Inter', style: t === 3 ? 'Medium' : 'Semi Bold' }); d.setRangeFills(c, e, P('#18181B')); if (sn) d.setRangeFills(c, c + 1, P(nw)); if (e < full.length) d.setRangeFills(e, full.length, P('#7A4100')); }
      if (it.more) para('and ' + it.more + ' more values');
    }
  }
  const rest = [[2, 'content and structure'], [3, 'styling']].map(([t, w]) => [list.filter(i => i.tier === t && !inView(i)).length, w]).filter(r => r[0]), left = rest.reduce((n, r) => n + r[0], 0);
  if (left) line('Not shown: ' + (rest.length > 1 ? many(left, log ? 'reported change' : 'change') + ' (' + rest.map(r => r[0] + ' ' + r[1]).join(', ') + ')' : many(left, (log ? 'reported ' : '') + rest[0][1] + ' change')) + '. Ask for all changes to see ' + (left === 1 ? 'it.' : 'them.'));
  if (nQuiet) line(many(nQuiet, 'setting') + ' changed with no visible effect' + (quietUnreported ? ', ' + quietUnreported + ' not reported' : '') + '. Not drawn.');
  pn.x = O.x + O.width + 32; pn.y = O.y;
  for (let go = true; go;) { go = false; for (const c of page.children) { if (c === pn || c === ov || c.id === B.id || !c.width) continue; if (c.x < pn.x + pn.width && c.x + c.width > pn.x && c.y < pn.y + pn.height && c.y + c.height > pn.y) { pn.x = c.x + c.width + 32; go = true; } } }
  return { ...out(), highlights: ov.id, changeList: pn.id, crowdedBadges: clash };
}
