// Keep the graded SDR image for older browsers, even on an HDR screen.
// The media query also responds when the window moves between displays.
if (CSS.supports('dynamic-range-limit', 'no-limit')) {
  document.querySelectorAll('[data-hdr-source]').forEach(source => {
    source.media = '(dynamic-range: high)';
  });
}

const opening = document.querySelector('.opening');
const video = document.querySelector('.opening-video');
const button = document.querySelector('.playback');
video.addEventListener('contextmenu', event => event.preventDefault());
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
let frameCallback;
let staticOpening = false;
const openingStill = document.querySelector('.opening-still');

function syncIntroduction() {
  if (reducedMotion.matches || video.currentTime >= 8) {
    opening.classList.add('is-introduced');
  }
}
function showReplay(visible) {
  visible = visible && video.ended && !staticOpening;
  button.classList.toggle('is-visible', visible);
  button.disabled = !visible;
  button.setAttribute('aria-hidden', String(!visible));
}
function showStaticOpening() {
  staticOpening = true;
  video.autoplay = false;
  video.pause();
  if (frameCallback !== undefined) video.cancelVideoFrameCallback?.(frameCallback);
  video.hidden = true;
  openingStill.hidden = false;
  opening.classList.add('is-introduced');
  showReplay(false);
}
function watchFrames() {
  syncIntroduction();
  if (!video.paused && !video.ended && 'requestVideoFrameCallback' in video) {
    frameCallback = video.requestVideoFrameCallback(watchFrames);
  }
}
video.addEventListener('timeupdate', syncIntroduction);
video.addEventListener('seeked', syncIntroduction);
video.addEventListener('playing', () => {
  if (staticOpening) { video.pause(); return; }
  showReplay(false);
  if (frameCallback !== undefined) video.cancelVideoFrameCallback?.(frameCallback);
  watchFrames();
});
video.addEventListener('ended', () => showReplay(true));
video.addEventListener('error', showStaticOpening);
button.addEventListener('click', async () => {
  showReplay(false);
  video.currentTime = 0;
  try { await video.play(); } catch { showStaticOpening(); }
});
reducedMotion.addEventListener('change', () => {
  if (reducedMotion.matches) showStaticOpening();
  syncIntroduction();
});
video.controls = false;
video.defaultMuted = true;
video.muted = true;
video.playsInline = true;
video.autoplay = !reducedMotion.matches;
function attemptAutoplay() {
  if (staticOpening || reducedMotion.matches || !video.paused || video.ended) return;
  video.play().catch(() => {
    if (video.paused) showStaticOpening();
  });
}
if (reducedMotion.matches) showStaticOpening();
else attemptAutoplay();

const floatingNav = document.querySelector('.floating-nav');
const heroName = document.querySelector('#product-name');
let navFrame;
function updateFloatingNav() {
  navFrame = undefined;
  const visible = heroName.getBoundingClientRect().bottom <= 0;
  floatingNav.classList.toggle('is-visible', visible);
  floatingNav.inert = !visible;
  floatingNav.setAttribute('aria-hidden', String(!visible));
}
function scheduleNavUpdate() {
  if (navFrame === undefined) navFrame = requestAnimationFrame(updateFloatingNav);
}
window.addEventListener('scroll', scheduleNavUpdate, { passive: true });
window.addEventListener('resize', scheduleNavUpdate);
window.addEventListener('pageshow', scheduleNavUpdate);
new ResizeObserver(scheduleNavUpdate).observe(opening);
heroName.addEventListener('transitionend', scheduleNavUpdate);
updateFloatingNav();

const preorder = document.querySelector('#get');
document.querySelectorAll('a[href="#get"]').forEach(link => {
  link.addEventListener('click', event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    preorder.scrollIntoView({ block: 'center', behavior: reducedMotion.matches ? 'instant' : 'smooth' });
  });
});

const rail = document.querySelector('.steps-rail');
const cards = [...document.querySelectorAll('.step-card')];
const stepButtons = [...document.querySelectorAll('.steps-controls button')];
const slideshowButton = document.querySelector('.steps-playback');
let activeStep = 0;
let stepFrame;
let playing = false;
let visible = false;
let playbackFrame;
let elapsed = 0;
let lastTick;
let moving = false;
let transitionFrame;
const transitionDuration = 950;
const slideDuration = 4500;
const screenshots = [...document.querySelectorAll(".steps-images .step-image")];
function cardPosition(index) {
  return cards[index].offsetLeft - cards[0].offsetLeft;
}
function syncStep() {
  stepFrame = undefined;
  cards.forEach((card, index) => {
    const distance = cardPosition(index) - rail.scrollLeft;
    const stride = cards.length > 1 ? cardPosition(1) : card.offsetWidth;
    const weight = Math.max(0, 1 - Math.abs(distance) / stride);
    screenshots[index].style.opacity = String(weight);
    // Only the clipping window follows the card. The image never moves with the rail.
    const bounds = card.getBoundingClientRect();
    const layer = screenshots[index].parentElement;
    const imageBounds = layer.getBoundingClientRect();
    const left = Math.max(0, Math.min(imageBounds.width, bounds.left - imageBounds.left));
    const right = Math.max(0, Math.min(imageBounds.width, imageBounds.right - bounds.right));
    layer.style.clipPath = `inset(0 ${right}px 0 ${left}px)`;

  });
  stepButtons.forEach((control, index) => control.setAttribute('aria-current', String(index === activeStep)));
  paintProgress();
}
function scheduleStep() {
  if (stepFrame === undefined) stepFrame = requestAnimationFrame(syncStep);
}
function cancelTransition() {
  if (transitionFrame !== undefined) cancelAnimationFrame(transitionFrame);
  transitionFrame = undefined;
  moving = false;
  rail.classList.remove('is-transitioning');
}
function goToStep(index) {
  cancelTransition();
  const destination = Math.max(0, Math.min(cards.length - 1, index));
  const target = cardPosition(destination);
  const start = rail.scrollLeft;
  if (reducedMotion.matches || Math.abs(target - start) < 1) {
    rail.scrollTo({ left: target, behavior: 'instant' });
    activeStep = destination;
    elapsed = 0;
    syncStep();
    return;
  }
  moving = true;
  elapsed = 0;
  paintProgress();
  rail.classList.add('is-transitioning');
  let transitionElapsed = 0;
  let previousFrame;
  function advance(now) {
    if (!visible || document.hidden) {
      previousFrame = undefined;
      transitionFrame = requestAnimationFrame(advance);
      return;
    }
    if (previousFrame !== undefined) transitionElapsed += now - previousFrame;
    previousFrame = now;
    const progress = Math.min(1, transitionElapsed / transitionDuration);
    const eased = progress < .5 ? 4 * progress ** 3 : 1 - (-2 * progress + 2) ** 3 / 2;
    rail.scrollTo({ left: start + (target - start) * eased, behavior: 'instant' });
    syncStep();
    if (progress < 1) transitionFrame = requestAnimationFrame(advance);
    else {
      transitionFrame = undefined;
      activeStep = destination;
      elapsed = 0;
      moving = false;
      lastTick = undefined;
      rail.classList.remove('is-transitioning');
      syncStep();
    }
  }
  transitionFrame = requestAnimationFrame(advance);
}
function paintProgress() {
  stepButtons.forEach((control, index) => control.style.setProperty('--progress', index === activeStep ? String(elapsed / slideDuration) : '0'));
}
function tick(now) {
  if (!playing || !visible || document.hidden) { lastTick = undefined; playbackFrame = undefined; return; }
  if (lastTick !== undefined && !moving) elapsed = Math.min(slideDuration, elapsed + now - lastTick);
  lastTick = now;
  paintProgress();
  if (elapsed >= slideDuration && !moving) {
    elapsed = 0;
    goToStep((activeStep + 1) % cards.length);
  }
  playbackFrame = requestAnimationFrame(tick);
}
function scheduleAdvance() {
  if (playbackFrame !== undefined) cancelAnimationFrame(playbackFrame);
  playbackFrame = undefined;
  lastTick = undefined;
  if (playing && visible && !document.hidden) playbackFrame = requestAnimationFrame(tick);
}

function setPlaying(value) {
  playing = value;
  slideshowButton.setAttribute('aria-label', document.documentElement.lang === 'fr' ? (value ? 'Mettre le diaporama en pause' : 'Lancer le diaporama') : (value ? 'Pause slideshow' : 'Play slideshow'));
  slideshowButton.querySelector('.gallery-symbol').textContent = value ? 'pause' : 'play_arrow';
  scheduleAdvance();
}
slideshowButton.addEventListener('click', () => {
  setPlaying(!playing);
});
stepButtons.forEach((control, index) => control.addEventListener('click', () => {
  elapsed = 0; paintProgress();
  goToStep(index);
}));
// Scrolling paints the images, but only arrival selects a navigation dot.
let settleTimer;
function settleManualScroll() {
  if (moving) return;
  const arrived = cards.findIndex((_, index) => Math.abs(cardPosition(index) - rail.scrollLeft) < 2);
  if (arrived < 0 || arrived === activeStep) return;
  activeStep = arrived;
  elapsed = 0;
  syncStep();
}
rail.addEventListener('scroll', () => {
  scheduleStep();
  clearTimeout(settleTimer);
  settleTimer = setTimeout(settleManualScroll, 150);
}, { passive: true });
rail.addEventListener('scrollend', settleManualScroll);
rail.addEventListener('pointerdown', () => { cancelTransition(); elapsed = 0; }, { passive: true });
rail.addEventListener('wheel', event => {
  if (Math.abs(event.deltaX) > Math.abs(event.deltaY) || event.shiftKey) { cancelTransition(); elapsed = 0; }
}, { passive: true });
rail.addEventListener('keydown', event => {
  const destinations = { ArrowRight: activeStep + 1, ArrowLeft: activeStep - 1, Home: 0, End: cards.length - 1 };
  if (!(event.key in destinations)) return;
  event.preventDefault();
  elapsed = 0;
  goToStep(destinations[event.key]);
});
new ResizeObserver(() => {
  cancelTransition();
  rail.scrollTo({ left: cardPosition(activeStep), behavior: 'instant' });
  scheduleStep();
}).observe(rail);
new IntersectionObserver(([entry]) => {
  visible = entry.isIntersecting && entry.intersectionRect.width > 0 && entry.intersectionRect.height > 0;
  scheduleAdvance();
}, { threshold: 0 }).observe(rail);
document.addEventListener('visibilitychange', scheduleAdvance);
reducedMotion.addEventListener('change', () => { cancelTransition(); setPlaying(false); scheduleStep(); });
syncStep();
setPlaying(!reducedMotion.matches);

document.querySelector('.footnote-back[href="#footnote-2-ref"]').addEventListener('click', event => {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  elapsed = 0;
  // Restore the referenced card before moving focus back to its marker.
  cancelTransition();
  rail.scrollTo({ left: cardPosition(3), behavior: 'instant' });
  activeStep = 3;
  syncStep();
  document.querySelector('.steps-gallery').scrollIntoView({ block: 'center', behavior: reducedMotion.matches ? 'instant' : 'smooth' });
  document.querySelector('#footnote-2-ref').focus({ preventScroll: true });
  history.replaceState(null, '', '#footnote-2-ref');
});

document.querySelectorAll('.faq-item').forEach(item => {
  const trigger = item.querySelector('button');
  const answer = item.querySelector('.faq-answer');
  trigger.addEventListener('click', () => {
    const expanded = trigger.getAttribute('aria-expanded') !== 'true';
    trigger.setAttribute('aria-expanded', String(expanded));
    answer.setAttribute('aria-hidden', String(!expanded));
    answer.inert = !expanded;
    item.classList.toggle('is-open', expanded);
  });
});
