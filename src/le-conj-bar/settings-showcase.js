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
  const mobile = window.matchMedia('(max-width: 734px)');
  const morphDuration = .5;
  const morphBounce = .16;
  let springFrame = 0;
  let springTime = 0;
  let springRemainder = 0;
  const springs = items.map(() => ({}));

  // The reference uses a fixed 60Hz spring, with duration/bounce converted
  // into stiffness/damping. Preserve velocities when a target is interrupted.
  function drawSprings(time) {
    springFrame = 0;
    if (!mobile.matches) return;
    springRemainder += Math.min(1 / 30, (time - springTime) / 1000);
    springTime = time;
    while (springRemainder >= 1 / 60) {
      springs.forEach(properties => Object.values(properties).forEach(state => {
        state.previous = state.value;
        const omega = 2 * Math.PI / state.duration;
        state.velocity += (-omega * omega * (state.value - state.target) - 2 * (1 - state.bounce) * omega * state.velocity) / 60;
        state.value += state.velocity / 60;
        if (Math.abs(state.value - state.target) < .001 && Math.abs(state.velocity) < .001) {
          state.value = state.previous = state.target;
          state.velocity = 0;
        }
      }));
      springRemainder -= 1 / 60;
    }
    const fraction = springRemainder * 60;
    let moving = false;
    springs.forEach((properties, index) => Object.entries(properties).forEach(([name, state]) => {
      const value = state.previous + (state.value - state.previous) * fraction;
      items[index].style.setProperty(name, name.endsWith('opacity') ? String(Math.max(0, Math.min(1, value))) : name === '--mobile-gradient' ? String(value) : `${value}px`);
      if (index === selected && name === '--mobile-height') track.style.setProperty('--mobile-active-card-height', `${value}px`);
      moving ||= state.value !== state.target || state.velocity !== 0;
    }));
    if (moving) springFrame = requestAnimationFrame(drawSprings);
  }

  function targetProperty(index, name, target, snap) {
    const opacity = name.endsWith('opacity');
    const scalar = opacity || name === '--mobile-gradient';
    let state = springs[index][name];
    if (!state) state = springs[index][name] = { value: target, previous: target, velocity: 0 };
    Object.assign(state, { target, duration: opacity ? .5 : morphDuration, bounce: opacity ? 0 : morphBounce });
    if (snap || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      state.value = state.previous = target;
      state.velocity = 0;
      items[index].style.setProperty(name, scalar ? String(target) : `${target}px`);
      if (index === selected && name === '--mobile-height') track.style.setProperty('--mobile-active-card-height', `${target}px`);
    } else if (!springFrame) {
      springTime = performance.now();
      springFrame = requestAnimationFrame(drawSprings);
    }
  }
  items.forEach((item, index) => {
    const heading = document.createElement('strong');
    heading.className = 'settings-mobile-heading';
    heading.textContent = capsules[index].lastElementChild.textContent + '. ';
    item.querySelector('.settings-capsule-detail p').prepend(heading);
  });

  // Match the reference's centred 400px maximum card and 10px tour spacing.
  // Every capsule keeps its own geometry, so interrupted morphs continue from
  // their current position instead of replacing one stationary text box.
  function positionMobileCards(drag = 0) {
    if (!mobile.matches) return;
    const width = Math.min(track.clientWidth - 80, 400);
    const origin = (track.clientWidth - width) / 2;
    items.forEach((item, index) => {
      const expandedHeight = Number.parseFloat(item.style.getPropertyValue('--expanded-height')) || 56;
      const distance = Math.abs((index - selected) + drag / (width + 10));
      const weight = Math.max(0, 1 - distance);
      const snap = capsuleStack.classList.contains('is-dragging');
      targetProperty(index, '--mobile-x', origin + (index - selected) * (width + 10) + drag, snap);
      targetProperty(index, '--mobile-width', width, snap);
      targetProperty(index, '--mobile-height', 56 + (expandedHeight - 56) * weight, snap);
      targetProperty(index, '--mobile-content-opacity', weight, snap);
      targetProperty(index, '--mobile-gradient', Math.max(-1, Math.min(1, index - selected + drag / (width + 10))), snap);
      targetProperty(index, '--mobile-paddle-opacity', index === selected ? Math.max(0, 1 - Math.abs(drag) / (width / 8)) : 0, snap);
      mobilePaddles[index].inert = index !== selected;
      item.inert = index !== selected;
    });
  }
  // Paddles belong to the moving card, outside its rounded content mask.
  const mobilePaddles = items.map((item, index) => {
    const nav = document.createElement('div');
    nav.className = 'settings-mobile-paddles';
    arrows.forEach((source, direction) => {
      const button = source.cloneNode(true);
      button.removeAttribute('data-settings-direction');
      button.className = direction === 0 ? 'previous' : 'next';
      button.disabled = direction === 0 ? index === 0 : index === items.length - 1;
      button.addEventListener('click', () => goToPage(index + (direction === 0 ? -1 : 1)));
      nav.append(button);
    });
    nav.inert = true;
    item.append(nav);
    return nav;
  });
  let selected = 0;

  // Reuse the same controls and images on both layouts, with no duplicate IDs.
  function arrangeControls() {
    const parent = mobile.matches ? track : copy;
    if (capsuleStack.parentElement !== parent) parent.append(capsuleStack);
    arrows.forEach(button => {
      const previous = button.dataset.settingsDirection === '-1';
      const french = document.documentElement.lang.startsWith('fr');
      button.setAttribute('aria-label', french ? (previous ? 'Page de réglages précédente' : 'Page de réglages suivante') : (previous ? 'Previous settings page' : 'Next settings page'));
    });
  }
  function showCapsule(index, settled) {
    capsuleStack.classList.toggle('has-expanded', settled);
    items.forEach((item, position) => {
      const expanded = settled && position === index;
      item.classList.toggle('is-expanded', expanded);
      capsules[position].setAttribute('aria-expanded', String(expanded));
      capsules[position].inert = mobile.matches;
      item.querySelector('.settings-capsule-detail').inert = !expanded;
    });
    positionMobileCards();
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
    if (mobile.matches || layout.width <= 734) {
      measureCapsules();
      rememberLayout();
      return;
    }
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
    arrangeControls();
    const photo = stage.querySelector('picture');
    const height = Math.min(stage.clientHeight, 1200);
    photo.style.setProperty('--photo-fade-right', stage.clientWidth > height * 4 / 3 + 1 ? '160px' : '0px');
    photo.style.setProperty('--photo-fade-vertical', stage.clientHeight > height + 1 ? '120px' : '0px');
    const style = getComputedStyle(capsuleStack);
    const width = mobile.matches ? Math.min(track.clientWidth - 80, 400) : capsuleStack.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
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
    if (mobile.matches) {
      track.style.minHeight = '';
      track.style.setProperty('--mobile-card-envelope', `${tallest}px`);
      const imageWidth = Math.min(track.clientWidth - 40, 500);
      const imageHeight = imageWidth / Number.parseFloat(getComputedStyle(track.querySelector('.settings-window')).getPropertyValue('--settings-ratio'));
      track.style.setProperty('--mobile-stage-height', `${48 + imageHeight + 28 + tallest + 24}px`);
      track.style.setProperty('--mobile-image-height', `${imageHeight}px`);
      showCapsule(selected, true);
      return;
    }
    if (springFrame) cancelAnimationFrame(springFrame);
    springFrame = 0;
    items.forEach(item => { item.inert = false; });
    const trackTop = window.scrollY + track.getBoundingClientRect().top;
    // One interval per settings page, followed immediately by the shared sticky release.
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
    if (mobile.matches) return;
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
    if (mobile.matches) {
      const currentGeneration = ++generation;
      pages[index].decode().then(() => {
        if (currentGeneration !== generation || !mobile.matches) return;
        selected = index;
        arrangeControls();
        showCapsule(index, true);
        pages.forEach((page, position) => {
          page.classList.toggle('is-active', position === index);
          page.setAttribute('aria-hidden', String(position !== index));
        });
      }).catch(() => {});
      return;
    }
    const destination = sequenceStart() + index * document.documentElement.clientHeight * .65 + 1;
    window.scrollTo({ top: destination, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  }
  // Footnote return links reveal the Languages card before restoring focus.
  document.querySelectorAll('.footnote-back[href="#footnote-3-ref"], .footnote-back[href="#footnote-4-ref"]').forEach(link => {
    link.addEventListener('click', async event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      const index = items.findIndex(item => item.querySelector('#footnote-3-ref'));
      if (index < 0) return;
      try { await pages[index].decode(); } catch { return; }
      ++generation;
      selected = index;
      showCapsule(index, true);
      pages.forEach((page, position) => {
        page.classList.toggle('is-active', position === index);
        page.setAttribute('aria-hidden', String(position !== index));
      });
      if (mobile.matches) track.scrollIntoView({ block: 'center', behavior: 'instant' });
      else window.scrollTo({ top: sequenceStart() + index * document.documentElement.clientHeight * .65 + 1, behavior: 'instant' });
      const target = document.querySelector(link.getAttribute('href'));
      target.focus({ preventScroll: true });
      history.replaceState(null, '', link.getAttribute('href'));
    });
  });
  let touchStart = null;
  let touchDelta = 0;
  capsuleStack.addEventListener('touchstart', event => {
    touchStart = mobile.matches && event.touches.length === 1 ? { x: event.touches[0].clientX, y: event.touches[0].clientY } : null;
    touchDelta = 0;
  }, { passive: true });
  capsuleStack.addEventListener('touchmove', event => {
    if (!mobile.matches || !touchStart || event.touches.length !== 1) {
      touchStart = null;
      capsuleStack.classList.remove('is-dragging');
      positionMobileCards();
      return;
    }
    const dx = event.touches[0].clientX - touchStart.x;
    const dy = event.touches[0].clientY - touchStart.y;
    if (Math.abs(dx) < Math.abs(dy) && !touchDelta) return;
    touchDelta = dx;
    capsuleStack.classList.add('is-dragging');
    positionMobileCards(dx);
  }, { passive: true });
  function finishSwipe(cancelled = false) {
    capsuleStack.classList.remove('is-dragging');
    if (!cancelled && touchStart && mobile.matches) {
      if (Math.abs(touchDelta) > 50) {
        goToPage(Math.max(0, Math.min(pages.length - 1, selected + (touchDelta < 0 ? 1 : -1))));
      }
    }
    touchStart = null;
    positionMobileCards();
  }
  capsuleStack.addEventListener('touchend', () => finishSwipe(), { passive: true });
  capsuleStack.addEventListener('touchcancel', () => finishSwipe(true), { passive: true });
  capsules.forEach((button, index) => button.addEventListener('click', () => goToPage(index)));
  arrows.forEach(button => button.addEventListener('click', () => goToPage(Math.max(0, Math.min(pages.length - 1, selected + Number(button.dataset.settingsDirection))))));
  // Fetch the settings images only when approaching the section, before their thresholds.
  const preload = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    pages.forEach(page => { page.loading = 'eager'; page.decode().catch(() => {}); });
    preload.disconnect();
  }, { rootMargin: '100% 0px' });
  preload.observe(track);
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule);
  mobile.addEventListener('change', () => { ++generation; measureCapsules(); rememberLayout(); schedule(); });
  document.fonts.ready.then(() => { measureCapsules(); rememberLayout(); schedule(); });
  window.addEventListener('pageshow', () => { measureCapsules(); rememberLayout(); schedule(); });
  measureCapsules();
  rememberLayout();
  schedule();
})();
