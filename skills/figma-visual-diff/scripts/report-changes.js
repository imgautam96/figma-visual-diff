async function reportChanges(cfg) {
  const NS = 'visualdiff';
  const B = await figma.getNodeByIdAsync(cfg.after);
  const log = JSON.parse(B.getSharedPluginData(NS, 'log') || '[]');
  for (const e of cfg.changes) {
    const n = await figma.getNodeByIdAsync(e.id), s = n && n.getSharedPluginData(NS, 'src');
    if (n && !s) n.setSharedPluginData(NS, 'added', n.id);
    log.push({ id: s || e.id, ...(e.kinds ? { kinds: e.kinds } : {}) });
  }
  B.setSharedPluginData(NS, 'log', JSON.stringify(log));
  return { reported: log.length };
}
