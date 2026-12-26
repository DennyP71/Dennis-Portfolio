/* ==========================================================
   Hero lanyard — Verlet rope + rigid badge, no dependencies.
   Rope is drawn on a canvas; the badge is an HTML element
   positioned each frame from the simulation.
   ========================================================== */
document.addEventListener('DOMContentLoaded', () => {
  const hero = document.querySelector('.hero');
  const canvas = document.querySelector('.lanyard__canvas');
  const badge = document.querySelector('.badge');
  if (!hero || !canvas || !badge) return;

  const ctx = canvas.getContext('2d');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const SEGMENTS = 18;
  const GRAVITY = 0.55;
  const FRICTION = 0.985;
  const ITERATIONS = 24;
  const STRAP_TEXT = 'DENNIS PHAM  •  PORTFOLIO  •  ';

  let W = 0, H = 0, dpr = 1;
  let anchor = { x: 0, y: -24 };
  let rope = [];          // rope particles; last one is the clip pivot (P)
  let tail = null;        // bottom-centre of the badge (Q)
  let segLen = 0;
  let cardLen = 0;
  let mobile = false;

  // Drag state
  let dragging = false;
  let grabT = 0.5;        // where along the badge axis it was grabbed (0 = clip, 1 = bottom)
  let pointer = { x: 0, y: 0 };
  let downInfo = null;

  // Flip state (spring-animated)
  let flipped = false;
  let flipAngle = 0;      // degrees
  let flipVel = 0;        // degrees / second

  // Apple-style spring, described by damping ratio + response (seconds)
  // instead of raw stiffness/damping. Rotation: damping 0.8, response 0.4.
  const FLIP_SPRING = spring(0.8, 0.4);
  function spring(dampingRatio, response) {
    const k = Math.pow((2 * Math.PI) / response, 2);
    const c = (4 * Math.PI * dampingRatio) / response;
    return { k, c };
  }

  let running = true;

  // Hover "wind": mouse movement near the strap or badge pushes it
  const HOVER_RADIUS = 90;
  const HOVER_MAX_SPEED = 3; // px per step the mouse alone can build up
  const mouse = { x: -9999, y: -9999, dx: 0, dy: 0, has: false };

  // Strap colours come from the theme
  const colors = {};
  function readColors() {
    const s = getComputedStyle(document.documentElement);
    colors.strap = s.getPropertyValue('--strap').trim() || '#0a0a0a';
    colors.text = s.getPropertyValue('--strap-text').trim() || 'rgba(255,255,255,0.92)';
    colors.stitch = s.getPropertyValue('--strap-stitch').trim() || 'rgba(255,255,255,0.22)';
    colors.shadow = s.getPropertyValue('--strap-shadow').trim() || 'rgba(0,0,0,0.08)';
  }
  readColors();
  window.addEventListener('themechange', readColors);

  const point = (x, y, pinned = false) => ({ x, y, px: x, py: y, pinned });

  function layout(withEntrance) {
    const rect = hero.getBoundingClientRect();
    W = rect.width;
    H = rect.height;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';

    mobile = W < 820;
    cardLen = badge.offsetHeight;

    anchor = { x: W * (mobile ? 0.5 : 0.7), y: -24 };

    // Where the clip should rest
    const restY = mobile
      ? Math.max(70, H * 0.09)
      : Math.max(60, H * 0.5 - cardLen / 2 - 20);
    const ropeLen = restY - anchor.y;
    segLen = ropeLen / SEGMENTS;

    // Entrance: rope starts flung out to the right and falls into place
    const dir = withEntrance && !reduceMotion
      ? normalize({ x: 1, y: -0.25 })
      : { x: 0, y: 1 };

    rope = [];
    for (let i = 0; i <= SEGMENTS; i++) {
      rope.push(point(anchor.x + dir.x * segLen * i, anchor.y + dir.y * segLen * i, i === 0));
    }
    const P = rope[SEGMENTS];
    tail = point(P.x + dir.x * cardLen, P.y + dir.y * cardLen);
  }

  function normalize(v) {
    const l = Math.hypot(v.x, v.y) || 1;
    return { x: v.x / l, y: v.y / l };
  }

  function constrain(a, b, len) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy) || 0.0001;
    const diff = (dist - len) / dist;
    // The badge is heavier than a rope link, so its end moves less
    let wa, wb;
    if (a.pinned) { wa = 0; wb = 1; }
    else if (b === tail) { wa = 0.7; wb = 0.3; }
    else { wa = 0.5; wb = 0.5; }
    a.x += dx * diff * wa;
    a.y += dy * diff * wa;
    b.x -= dx * diff * wb;
    b.y -= dy * diff * wb;
  }

  function applyDrag() {
    const P = rope[SEGMENTS];
    const gx = P.x + (tail.x - P.x) * grabT;
    const gy = P.y + (tail.y - P.y) * grabT;

    // Keep the target within reach so the rope never over-stretches
    const reach = segLen * SEGMENTS + cardLen * grabT + 10;
    let tx = pointer.x, ty = pointer.y;
    const ax = tx - anchor.x, ay = ty - anchor.y;
    const d = Math.hypot(ax, ay);
    if (d > reach) {
      // Soft boundary: the further past reach, the less the card follows
      const over = rubberband(d - reach, reach * 0.35);
      tx = anchor.x + (ax / d) * (reach + over);
      ty = anchor.y + (ay / d) * (reach + over);
    }

    const dx = tx - gx, dy = ty - gy;
    P.x += dx; P.y += dy;
    tail.x += dx; tail.y += dy;
  }

  function rubberband(overshoot, dimension, constant = 0.55) {
    return (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot));
  }

  // Distance from point (px,py) to segment a–b, plus where along it (0..1)
  function distToSegment(px, py, a, b) {
    const abx = b.x - a.x, aby = b.y - a.y;
    const t = Math.max(0, Math.min(1, ((px - a.x) * abx + (py - a.y) * aby) / (abx * abx + aby * aby || 1)));
    return { d: Math.hypot(px - (a.x + abx * t), py - (a.y + aby * t)), t };
  }

  function applyHover() {
    if (!mouse.has || dragging || reduceMotion) return;
    let { dx, dy } = mouse;
    mouse.dx = mouse.dy = 0;
    mouse.has = false;
    const speed = Math.hypot(dx, dy);
    if (speed < 0.5) return;
    // Cap a single flick so fast swipes nudge rather than launch
    const cap = 12;
    if (speed > cap) { dx = (dx / speed) * cap; dy = (dy / speed) * cap; }

    // Fade pushes out as the point nears HOVER_MAX_SPEED in that direction, so
    // repeated passes sway the badge gently instead of adding up
    const len = Math.hypot(dx, dy);
    const push = (p, falloff, k) => {
      if (p.pinned) return;
      const along = ((p.x - p.px) * dx + (p.y - p.py) * dy) / len;
      const room = Math.max(0, Math.min(1, 1 - along / HOVER_MAX_SPEED));
      p.x += dx * falloff * k * room;
      p.y += dy * falloff * k * room * 0.6;
    };

    // Strap links
    for (const p of rope) {
      const d = Math.hypot(p.x - mouse.x, p.y - mouse.y);
      if (d < HOVER_RADIUS) push(p, 1 - d / HOVER_RADIUS, 0.12);
    }

    // Badge body: treat it as a thick segment from clip to bottom
    const P = rope[SEGMENTS];
    const half = badge.offsetWidth / 2;
    const { d, t } = distToSegment(mouse.x, mouse.y, P, tail);
    const reach = half + 30;
    if (d < reach) {
      const f = 1 - Math.max(0, d - half) / 30;
      // Hitting lower on the card spins it more than hitting near the clip
      push(tail, f, 0.06 + 0.08 * t);
      push(P, f, 0.04 * (1 - t));
    }
  }

  function step() {
    applyHover();
    const all = rope.concat(tail);
    for (const p of all) {
      if (p.pinned) continue;
      const vx = (p.x - p.px) * FRICTION;
      const vy = (p.y - p.py) * FRICTION;
      p.px = p.x;
      p.py = p.y;
      p.x += vx;
      p.y += vy + GRAVITY;
    }

    for (let k = 0; k < ITERATIONS; k++) {
      for (let i = 0; i < SEGMENTS; i++) constrain(rope[i], rope[i + 1], segLen);
      constrain(rope[SEGMENTS], tail, cardLen);
      if (dragging) applyDrag();
    }
  }

  // ---------- Rendering ----------

  function drawStrap() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const strapW = mobile ? 18 : 24;

    // Soft shadow pass
    ctx.save();
    ctx.translate(6, 8);
    tracePath();
    ctx.strokeStyle = colors.shadow;
    ctx.lineWidth = strapW;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.restore();

    // Strap body
    tracePath();
    ctx.strokeStyle = colors.strap;
    ctx.lineWidth = strapW;
    ctx.lineCap = 'butt';
    ctx.lineJoin = 'round';
    ctx.stroke();

    // Stitching along both edges
    ctx.save();
    ctx.setLineDash([3, 4]);
    ctx.strokeStyle = colors.stitch;
    ctx.lineWidth = 1;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      offsetPolyline(side * (strapW / 2 - 2.5)).forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.stroke();
    }
    ctx.restore();

    drawStrapText(mobile ? 8.5 : 10.5);
  }

  function tracePath() {
    ctx.beginPath();
    ctx.moveTo(rope[0].x, rope[0].y);
    for (let i = 1; i < rope.length - 1; i++) {
      const mx = (rope[i].x + rope[i + 1].x) / 2;
      const my = (rope[i].y + rope[i + 1].y) / 2;
      ctx.quadraticCurveTo(rope[i].x, rope[i].y, mx, my);
    }
    const last = rope[rope.length - 1];
    ctx.lineTo(last.x, last.y);
  }

  function offsetPolyline(off) {
    return rope.map((p, i) => {
      const a = rope[Math.max(0, i - 1)];
      const b = rope[Math.min(rope.length - 1, i + 1)];
      const n = normalize({ x: -(b.y - a.y), y: b.x - a.x });
      return { x: p.x + n.x * off, y: p.y + n.y * off };
    });
  }

  function drawStrapText(size) {
    // Cumulative lengths along the rope
    const cum = [0];
    for (let i = 1; i < rope.length; i++) {
      cum.push(cum[i - 1] + Math.hypot(rope[i].x - rope[i - 1].x, rope[i].y - rope[i - 1].y));
    }
    const total = cum[cum.length - 1];

    ctx.save();
    ctx.font = `600 ${size}px Outfit, sans-serif`;
    ctx.fillStyle = colors.text;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';

    const spacing = 2.2;
    let s = 14; // start a little below the top edge
    let ci = 0;
    let seg = 1;
    // Leave room above the clip
    const end = total - 16;

    while (s < end) {
      const ch = STRAP_TEXT[ci % STRAP_TEXT.length];
      const w = ctx.measureText(ch).width + spacing;
      const mid = s + w / 2;
      while (seg < cum.length - 1 && cum[seg] < mid) seg++;
      const a = rope[seg - 1], b = rope[seg];
      const t = (mid - cum[seg - 1]) / ((cum[seg] - cum[seg - 1]) || 1);
      const x = a.x + (b.x - a.x) * t;
      const y = a.y + (b.y - a.y) * t;
      const ang = Math.atan2(b.y - a.y, b.x - a.x);

      if (ch !== ' ') {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(ang);
        ctx.fillText(ch, 0, 0);
        ctx.restore();
      }
      s += w;
      ci++;
    }
    ctx.restore();
  }

  function placeBadge() {
    const P = rope[SEGMENTS];
    const dx = tail.x - P.x;
    const dy = tail.y - P.y;
    const angle = Math.atan2(-dx, dy); // radians, 0 = hanging straight down

    // Horizontal speed of the badge drives a 3D tilt
    const vx = (P.x - P.px + tail.x - tail.px) / 2;
    const tiltY = Math.max(-38, Math.min(38, vx * 2.4));

    badge.style.transform =
      `translate3d(${P.x}px, ${P.y}px, 0) translateX(-50%) ` +
      `rotate(${angle}rad) rotateY(${tiltY + flipAngle}deg)`;
  }

  // Spring always runs from the current angle and velocity, so a second tap
  // mid-flip reverses smoothly instead of finishing the first flip first.
  function updateFlip() {
    const target = flipped ? 180 : 0;
    if (reduceMotion) { flipAngle = target; flipVel = 0; return; }
    const dt = DT / 1000;
    flipVel += (FLIP_SPRING.k * (target - flipAngle) - FLIP_SPRING.c * flipVel) * dt;
    flipAngle += flipVel * dt;
  }

  // ---------- Loop (fixed timestep) ----------

  let last = performance.now();
  let acc = 0;
  const DT = 1000 / 60;

  function frame(now) {
    if (!running) return;
    acc += Math.min(now - last, 100);
    last = now;
    while (acc >= DT) {
      step();
      updateFlip();
      acc -= DT;
    }
    drawStrap();
    placeBadge();
    requestAnimationFrame(frame);
  }

  // ---------- Interaction ----------

  function heroPoint(e) {
    const r = hero.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  // Track the mouse across the whole hero (the lanyard layer itself ignores pointer events)
  let lastMouse = null;
  hero.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const p = heroPoint(e);
    if (lastMouse) {
      mouse.dx += p.x - lastMouse.x;
      mouse.dy += p.y - lastMouse.y;
      mouse.has = true;
    }
    mouse.x = p.x;
    mouse.y = p.y;
    lastMouse = p;
  });
  hero.addEventListener('pointerleave', () => {
    lastMouse = null;
    mouse.has = false;
    mouse.dx = mouse.dy = 0;
  });

  badge.addEventListener('pointerdown', (e) => {
    if (e.target.closest('a')) return; // let links on the back work
    e.preventDefault();
    badge.setPointerCapture(e.pointerId);

    const p = heroPoint(e);
    const P = rope[SEGMENTS];
    // Project the grab point onto the badge axis
    const ax = tail.x - P.x, ay = tail.y - P.y;
    const len2 = ax * ax + ay * ay || 1;
    grabT = Math.max(0.05, Math.min(0.95, ((p.x - P.x) * ax + (p.y - P.y) * ay) / len2));

    pointer = p;
    dragging = true;
    downInfo = { x: e.clientX, y: e.clientY, t: performance.now() };
    badge.classList.add('is-dragging', 'is-pressed');
  });

  badge.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    pointer = heroPoint(e);
    if (downInfo && Math.hypot(e.clientX - downInfo.x, e.clientY - downInfo.y) >= 10) {
      badge.classList.remove('is-pressed');
    }
  });

  function release(e) {
    if (!dragging) return;
    dragging = false;
    badge.classList.remove('is-dragging');
    badge.classList.remove('is-pressed');
    if (downInfo) {
      const moved = Math.hypot(e.clientX - downInfo.x, e.clientY - downInfo.y);
      if (moved < 10 && performance.now() - downInfo.t < 350) toggleFlip();
    }
    downInfo = null;
  }
  badge.addEventListener('pointerup', release);
  badge.addEventListener('pointercancel', release);

  function toggleFlip() {
    flipped = !flipped;
    badge.classList.toggle('is-flipped', flipped);
    // Give it a little nudge so the flip feels physical
    const P = rope[SEGMENTS];
    tail.px -= 3;
    P.px += 1;
  }

  badge.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      if (e.target.closest('a')) return;
      e.preventDefault();
      toggleFlip();
    }
  });

  // Pause the simulation when the hero is off-screen
  new IntersectionObserver(([entry]) => {
    const visible = entry.isIntersecting;
    if (visible && !running) {
      running = true;
      last = performance.now();
      requestAnimationFrame(frame);
    } else if (!visible) {
      running = false;
    }
  }).observe(hero);

  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => layout(false), 120);
  });

  const start = () => {
    layout(true);
    requestAnimationFrame((t) => { last = t; frame(t); });
  };

  // Wait for fonts so the strap text and badge measure correctly
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(start);
  } else {
    start();
  }
});
