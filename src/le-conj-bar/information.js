const pageTitle = document.querySelector('.page-heading h1');
const pageNav = document.querySelector('.floating-nav');
let navFrame;
function updatePageNav() {
  navFrame = undefined;
  const visible = pageTitle.getBoundingClientRect().bottom <= 0;
  pageNav.classList.toggle('is-visible', visible);
  pageNav.inert = !visible;
  pageNav.setAttribute('aria-hidden', String(!visible));
}
function schedulePageNav() {
  if (navFrame === undefined) navFrame = requestAnimationFrame(updatePageNav);
}
window.addEventListener('scroll', schedulePageNav, { passive: true });
window.addEventListener('resize', schedulePageNav);
window.addEventListener('pageshow', schedulePageNav);
new ResizeObserver(schedulePageNav).observe(document.querySelector('.page-heading'));
updatePageNav();

