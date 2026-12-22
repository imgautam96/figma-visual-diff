async function prepareDiff(cfg) {
  const NS = 'visualdiff';
  const A = await figma.getNodeByIdAsync(cfg.before);
  let pg = A.parent; while (pg.type !== 'PAGE') pg = pg.parent;
  await figma.setCurrentPageAsync(pg);
  const B = A.clone();
  const host = A.parent.type === 'SECTION' ? A.parent : pg;
  const box = A.absoluteBoundingBox;
  host.appendChild(B);
  B.name = A.name + ' (after)';
  B.x = (host === pg ? box.x : A.x) + A.width + 80;
  B.y = host === pg ? box.y : A.y;
  for (let moved = true; moved;) {
    moved = false;
    for (const c of host.children) {
      if (c === B || c === A || !c.width) continue;
      if (c.x < B.x + B.width && c.x + c.width > B.x && c.y < B.y + B.height && c.y + c.height > B.y) { B.x = c.x + c.width + 80; moved = true; }
    }
  }
  const pair = (a, b) => {
    b.setSharedPluginData(NS, 'src', a.id);
    if (a.type !== 'INSTANCE' && 'children' in a) a.children.forEach((c, i) => pair(c, b.children[i]));
  };
  pair(A, B);
  B.setSharedPluginData(NS, 'before', A.id);
  B.setSharedPluginData(NS, 'log', '');
  return { before: A.id, after: B.id, page: pg.id };
}
