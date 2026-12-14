const names = { normal:'Non-holo', holo:'Holo', reverse:'Reverse holo' };
export function surface(c) {
  const options = Object.keys(names).filter(k => c.variants?.[k] === true);
  const catalog = options.map(k => names[k]).join(' / ');
  const manual = String(c.finish || '').trim();
  const note = manual || c.variant || '';
  const kind = /non[- ]?holo|^normal$/i.test(note) ? 'normal'
    : /reverse/i.test(note) ? 'reverse' : /confetti/i.test(note) ? 'confetti'
    : /foil border/i.test(note) ? 'border' : /holo/i.test(note) ? 'holo' : '';
  const type = names[kind] || ({confetti:'Confetti holo',border:'Foil border'})[kind];
  const confirmed = /owner confirmed/i.test(note) || (manual && manual !== c.variant && !/possible|probable|appearance|pending|unverified|\?/i.test(note));
  const label = type ? type + (confirmed ? '' : ' · likely') :
    manual && manual !== c.variant ? manual : options.length === 1 ? catalog + ' · catalog only' : 'Finish unknown';
  return {kind, label, catalog};
}
