/* About timeline + stacking project files */
(() => {
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

// Timeline rail fills with scroll; steps light up as the rail reaches them
(() => {
  const tl = document.querySelector('.cf-timeline');
  const steps = [...tl.querySelectorAll('.cf-step')];
  let ticking = false;
  function update() {
    ticking = false;
    const r = tl.getBoundingClientRect();
    const line = innerHeight * 0.6; // the "reading line"
    const fill = Math.max(0, Math.min(1, (line - r.top) / r.height));
    tl.style.setProperty('--fill', fill.toFixed(4));
    steps.forEach((s) => s.classList.toggle('is-lit', s.getBoundingClientRect().top < line));
  }
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
  addEventListener('resize', update);
  update();
})();

// Files further down the stack push the ones above back: scale + dim
(() => {
  if (reduce) return;
  const files = [...document.querySelectorAll('.cf-file')];
  const stack = document.querySelector('.cf-stack');
  let ticking = false;

  // Equal heights so no file pokes out below the one covering it, and pin the
  // stack higher on short screens so the bottom of every file can be read.
  function layout() {
    stack.style.removeProperty('--file-h');
    stack.style.setProperty('--stack-shift', '0px');
    const cards = files.map((f) => f.querySelector('.cf-file__card').offsetHeight);
    stack.style.setProperty('--file-h', Math.max(...cards) + 'px');
    const last = files[files.length - 1];
    const bottom = parseFloat(getComputedStyle(last).top) + last.offsetHeight + 16;
    stack.style.setProperty('--stack-shift', Math.max(0, bottom - innerHeight) + 'px');
    update();
  }

  function update() {
    ticking = false;
    files.forEach((f, i) => {
      const next = files[i + 1];
      if (!next) return;
      const a = f.getBoundingClientRect(), b = next.getBoundingClientRect();
      // 0 when the next file is a card-height away, 1 when it has fully covered this one
      const p = Math.max(0, Math.min(1, 1 - (b.top - a.top) / f.offsetHeight));
      f.style.transform = `scale(${1 - p * 0.05})`;
      f.style.filter = `brightness(${1 - p * 0.35})`;
    });
  }
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
  addEventListener('resize', layout);
  layout();
  if (document.fonts) document.fonts.ready.then(layout);
})();
})();
