(() => {
const compactNavigation = window.matchMedia('(max-width: 734px)');
let savedScroll = 0;
let mainMenuLocked = false;
const menuButtons = [...document.querySelectorAll('.nav-toggle')];
function setMenu(button, open) {
  const panel = document.getElementById(button.getAttribute('aria-controls'));
  button.setAttribute('aria-expanded', String(open));
  const french = document.documentElement.lang === 'fr';
  button.setAttribute('aria-label', french ? (open ? 'Fermer le menu' : 'Ouvrir le menu') : (open ? 'Close menu' : 'Open menu'));
  panel.inert = compactNavigation.matches && !open;
  if (button.closest('.product-nav')) {
    const expanded = compactNavigation.matches && open;
    button.querySelector('span').textContent = expanded ? 'close' : 'menu';
    if (expanded && !mainMenuLocked) {
      savedScroll = window.scrollY;
      document.body.style.top = `-${savedScroll}px`;
      document.documentElement.classList.add('main-menu-open');
      mainMenuLocked = true;
    } else if (!expanded && mainMenuLocked) {
      document.documentElement.classList.remove('main-menu-open');
      document.body.style.top = '';
      mainMenuLocked = false;
      window.scrollTo({ top: savedScroll, behavior: 'instant' });
    }
    document.querySelector('main').inert = expanded;
    document.querySelectorAll('footer').forEach(footer => { footer.inert = expanded; });
    const brand = document.querySelector('.product-nav .brand');
    if (brand) brand.inert = expanded;
    const floatingBar = document.querySelector('.floating-nav');
    floatingBar.inert = expanded || floatingBar.getAttribute('aria-hidden') === 'true';
  }
}
menuButtons.forEach(button => {
  const panel = document.getElementById(button.getAttribute('aria-controls'));
  button.addEventListener('click', () => {
    const open = button.getAttribute('aria-expanded') !== 'true';
    menuButtons.forEach(other => setMenu(other, other === button && open));
  });
  panel.addEventListener('click', event => {
    if (event.target.closest('a')) setMenu(button, false);
  }, { capture: true });
  setMenu(button, false);
});
document.addEventListener('keydown', event => {
  const mainButton = document.querySelector('.product-nav .nav-toggle');
  if (event.key === 'Tab' && compactNavigation.matches && mainButton.getAttribute('aria-expanded') === 'true') {
    const links = [...document.querySelectorAll('.product-nav .nav-panel a')];
    if (event.shiftKey && document.activeElement === mainButton) { event.preventDefault(); links.at(-1).focus(); }
    else if (!event.shiftKey && document.activeElement === links.at(-1)) { event.preventDefault(); mainButton.focus(); }
  }
  if (event.key !== 'Escape') return;
  const open = menuButtons.find(button => button.getAttribute('aria-expanded') === 'true');
  if (open) { setMenu(open, false); open.focus(); }
});
document.addEventListener('click', event => {
  menuButtons.forEach(button => {
    if (!button.parentElement.contains(event.target)) setMenu(button, false);
  });
});
compactNavigation.addEventListener('change', () => menuButtons.forEach(button => setMenu(button, false)));
})();
