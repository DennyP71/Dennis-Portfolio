document.addEventListener('DOMContentLoaded', () => {
  const burger = document.querySelector('.nav__burger');
  const overlay = document.querySelector('.nav__overlay');
  const links = document.querySelectorAll('.nav__link');

  if (!burger || !overlay) return;

  burger.setAttribute('aria-expanded', 'false');

  function setOpen(open) {
    burger.classList.toggle('is-open', open);
    overlay.classList.toggle('is-open', open);
    burger.setAttribute('aria-expanded', String(open));
    burger.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    document.body.style.overflow = open ? 'hidden' : '';
  }

  const isOpen = () => overlay.classList.contains('is-open');

  burger.addEventListener('click', () => setOpen(!isOpen()));

  // Click a link → close menu and scroll
  links.forEach(link => link.addEventListener('click', () => setOpen(false)));

  // Tapping the empty glass closes it too — never trap the visitor
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) setOpen(false);
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isOpen()) {
      setOpen(false);
      burger.focus();
    }
  });
});
