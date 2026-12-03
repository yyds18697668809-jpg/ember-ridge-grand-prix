// Particles and floating text: tyre smoke, drift marks, boost sparks,
// off-road dust and the little pop-ups ("+BOOST", "OVERTAKE!") that make a
// pass feel like something. All of it is drawn, never loaded.

export function makeParticles() {
  return {
    smoke: [], // {x, y, r, life, maxLife, color}
    marks: [], // {x1, y1, x2, y2, life} — tyre marks fade slowly
    sparks: [], // {x, y, vx, vy, life}
    texts: [], // {x, y, text, life, color}
  };
}

export function addSmoke(p, x, y, color, size) {
  if (p.smoke.length > 220) p.smoke.shift();
  p.smoke.push({ x, y, r: size, life: 0.9, maxLife: 0.9, color: color || 'rgba(200,200,200,0.5)' });
}

export function addTyreMark(p, x1, y1, x2, y2) {
  if (p.marks.length > 500) p.marks.shift();
  p.marks.push({ x1, y1, x2, y2, life: 14 }); // marks outlive the race
}

export function addSparks(p, x, y, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = 60 + Math.random() * 160;
    p.sparks.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.35 });
  }
  if (p.sparks.length > 200) p.sparks.splice(0, p.sparks.length - 200);
}

export function addText(p, x, y, text, color) {
  p.texts.push({ x, y, text, life: 1.4, color: color || '#ffd23f' });
}

export function stepParticles(p, dt) {
  for (const s of p.smoke) {
    s.life -= dt;
    s.r = Math.min(15, s.r + 14 * dt); // smoke puffs stay small, never a blob
  }
  p.smoke = p.smoke.filter((s) => s.life > 0);
  for (const m of p.marks) m.life -= dt;
  p.marks = p.marks.filter((m) => m.life > 0);
  for (const s of p.sparks) {
    s.life -= dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.vx *= 1 - dt * 3;
    s.vy *= 1 - dt * 3;
  }
  p.sparks = p.sparks.filter((s) => s.life > 0);
  for (const t of p.texts) {
    t.life -= dt;
    t.y -= 34 * dt;
  }
  p.texts = p.texts.filter((t) => t.life > 0);
}
