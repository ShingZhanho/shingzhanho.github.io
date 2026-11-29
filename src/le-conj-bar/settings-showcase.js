// One stationary window changes page at vertical scroll thresholds. CSS handles
// interrupted fades from their current opacity, including when scrolling back.
(() => {
  const track = document.querySelector('.customisability-track');
  if (!track) return;
  const stage = track.querySelector('.customisability-preview');
  const pages = [...track.querySelectorAll('.settings-page')];
  const capsules = [...document.querySelectorAll('[data-settings-page]')];
  const capsuleStack = document.querySelector('.settings-capsules');
  const hero = document.querySelector('.customisability-heading h2');
  const copy = document.querySelector('.customisability-copy');
  const items = [...document.querySelectorAll('[data-capsule]')];
  const arrows = [...document.querySelectorAll('[data-settings-direction]')];
  let selected = 0;
  function showCapsule(index, settled) {
    capsuleStack.classList.toggle('has-expanded', settled);
    items.forEach((item, position) => {
      const expanded = settled && position === index;
      item.classList.toggle('is-expanded', expanded);
      capsules[position].setAttribute('aria-expanded', String(expanded));
      item.querySelector('.settings-capsule-detail').inert = !expanded;
    });
    arrows[0].disabled = index === 0;
    arrows[1].disabled = index === pages.length - 1;
  }
  let request = 0;
  let generation = 0;
  let layout = null;
  let lastScrollY = window.scrollY;
  function rememberLayout() {
    layout = {
      width: document.documentElement.clientWidth,
      height: document.documentElement.clientHeight,
      start: sequenceStart(),
      top: window.scrollY + track.getBoundingClientRect().top,
    };
  }

  function layoutChanged() {
    return layout && (layout.width !== document.documentElement.clientWidth || layout.height !== document.documentElement.clientHeight);
  }

  function resizeLayout() {
    if (!layoutChanged()) return;
    const previous = layout;
    const interval = previous.height * .65;
    const progress = (lastScrollY - previous.start) / interval;
    const visible = lastScrollY + previous.height > previous.top && progress < pages.length + previous.height / interval;
    measureCapsules();
    rememberLayout();
    if (visible) {
      let destination;
      if (progress < 0) {
        const entry = (lastScrollY - previous.top + previous.height) / (previous.start - previous.top + previous.height);
        destination = layout.top - layout.height + entry * (layout.start - layout.top + layout.height);
      } else if (progress <= pages.length) {
        destination = layout.start + progress * layout.height * .65;
      } else {
        const exit = (lastScrollY - previous.start - pages.length * interval) / previous.height;
        destination = layout.start + pages.length * layout.height * .65 + exit * layout.height;
      }
      window.scrollTo({ top: destination, behavior: 'instant' });
    }
    lastScrollY = window.scrollY;
  }

  // Measure at the final panel width; the clipping box can then contract
  // without reflowing the paragraph during its exit animation.
  function measureCapsules() {
    const photo = stage.querySelector('picture');
    const height = Math.min(stage.clientHeight, 1200);
    photo.style.setProperty('--photo-fade-right', stage.clientWidth > height * 4 / 3 + 1 ? '160px' : '0px');
    photo.style.setProperty('--photo-fade-vertical', stage.clientHeight > height + 1 ? '120px' : '0px');
    const style = getComputedStyle(capsuleStack);
    const width = capsuleStack.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    items.forEach((item, index) => {
      item.style.setProperty('--expanded-width', `${width}px`);
      const label = capsules[index].lastElementChild;
      item.style.setProperty('--capsule-width', `${Math.ceil(label.scrollWidth + 76)}px`);
      const text = item.querySelector('.settings-capsule-detail p');
      item.style.setProperty('--expanded-height', `${Math.max(56, Math.ceil(text.getBoundingClientRect().height))}px`);
    });
    // A stable envelope keeps the sticky anchor and chevrons stationary while
    // individual panels expand to their own measured text height.
    const tallest = Math.max(...items.map(item => parseFloat(item.style.getPropertyValue('--expanded-height'))));
    copy.style.setProperty('--capsules-height', `${(items.length - 1) * 68 + tallest}px`);
    const trackTop = window.scrollY + track.getBoundingClientRect().top;
    // Five equal intervals, followed immediately by the shared sticky release.
    track.style.minHeight = `${sequenceStart() - trackTop + pages.length * document.documentElement.clientHeight * .65 + document.documentElement.clientHeight}px`;
  }

  function sequenceStart() {
    const navHeight = parseFloat(getComputedStyle(stage).top) || 0;
    const stageStart = window.scrollY + track.getBoundingClientRect().top - navHeight;
    if (getComputedStyle(capsuleStack).position !== 'sticky') return stageStart;
    return Math.max(stageStart, window.scrollY + hero.getBoundingClientRect().bottom - navHeight);
  }

  function update() {
    request = 0;
    resizeLayout();
    lastScrollY = window.scrollY;
    const progress = window.scrollY - sequenceStart();
    const distance = Math.max(0, progress);
    const index = Math.min(pages.length - 1, Math.floor(distance / (document.documentElement.clientHeight * 0.65)));
    const currentGeneration = ++generation;
    showCapsule(selected, progress >= -1);
    if (index === selected) return;
    // Decode the destination first so fast jumps never fade into an empty PNG.
    pages[index].decode().then(() => {
      if (currentGeneration !== generation) return;
      selected = index;
      showCapsule(index, progress >= -1);
      pages.forEach((page, position) => {
        page.classList.toggle('is-active', position === index);
        page.setAttribute('aria-hidden', String(position !== index));
      });
    }).catch(() => { /* Keep the current page if an image cannot load. */ });
  }

  function schedule() {
    if (!request) request = requestAnimationFrame(update);
  }
  function goToPage(index) {
    const destination = sequenceStart() + index * document.documentElement.clientHeight * .65 + 1;
    window.scrollTo({ top: destination, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  }
  capsules.forEach((button, index) => button.addEventListener('click', () => goToPage(index)));
  arrows.forEach(button => button.addEventListener('click', () => goToPage(Math.max(0, Math.min(pages.length - 1, selected + Number(button.dataset.settingsDirection))))));
  // Fetch all five only when approaching the section, before their thresholds.
  const preload = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    pages.forEach(page => { page.loading = 'eager'; page.decode().catch(() => {}); });
    preload.disconnect();
  }, { rootMargin: '100% 0px' });
  preload.observe(track);
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule);
  document.fonts.ready.then(() => { measureCapsules(); rememberLayout(); schedule(); });
  window.addEventListener('pageshow', () => { measureCapsules(); rememberLayout(); schedule(); });
  measureCapsules();
  rememberLayout();
  schedule();
})();
