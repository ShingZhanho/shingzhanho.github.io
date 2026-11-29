// One entrance per page visit; carousel selection and playback remain independent.
(() => {
  const dock = document.querySelector('.steps-control-dock');
  const rail = document.querySelector('.steps-rail');
  const dots = dock.querySelector('.steps-controls');
  const playback = dock.querySelector('.steps-playback');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  if (motion.matches) return;

  const animations = [];
  let entered = false;
  const blob = document.createElement('span');
  blob.className = 'controls-intro-blob';
  blob.setAttribute('aria-hidden', 'true');
  dock.append(blob);
  const surfaces = [dots, playback].map(control => {
    const surface = document.createElement('span');
    surface.className = 'controls-intro-surface';
    surface.setAttribute('aria-hidden', 'true');
    control.prepend(surface);
    return surface;
  });
  dock.classList.add('entrance-pending');
  dock.inert = true;

  // Unit-mass damped spring, sampled for Web Animations (including Safari).
  function spring(time, stiffness = 100, damping = 10) {
    const decay = damping / 2;
    const frequency = Math.sqrt(stiffness);
    if (Math.abs(decay - frequency) < 1e-8) return 1 - Math.exp(-decay * time) * (1 + decay * time);
    const oscillation = Math.sqrt(stiffness - decay * decay);
    return 1 - Math.exp(-decay * time) * (Math.cos(oscillation * time) + decay / oscillation * Math.sin(oscillation * time));
  }
  function animate(element, frames, duration, delay = 0, easing = 'linear') {
    const animation = element.animate(frames, { duration, delay, easing, fill: 'both' });
    animations.push(animation);
    return animation;
  }
  function springFrames(property, from, to, duration, delay, element, stiffness = 100, damping = 10, unit = 'px') {
    const frames = Array.from({ length: 91 }, (_, index) => {
      const progress = index === 90 ? 1 : spring(index / 90 * duration / 1000, stiffness, damping);
      return { [property]: `${from + (to - from) * progress}${unit}` };
    });
    return animate(element, frames, duration, delay);
  }
  // The reference's duration/bounce springs use angular frequency 2π / duration.
  // Duration describes the response, rather than a hard stop at that time.
  function scaleSpring(element, from, to, response, delay = 0, centred = false) {
    const frequency = 2 * Math.PI / response;
    if (!centred) return springFrames('scale', from, to, response * 3000, delay,
      element, frequency * frequency, 2 * frequency, '');
    // Keep percentage centring and scale in one transform, as in the reference.
    // Safari must resolve the centring against the material's animated size.
    return animate(element, Array.from({ length: 91 }, (_, index) => {
      const progress = index === 90 ? 1 : spring(index / 90 * response * 3, frequency * frequency, 2 * frequency);
      return { transform: `translate(-50%, -50%) scale(${from + (to - from) * progress})` };
    }), response * 3000, delay);
  }
  function finish() {
    observer.disconnect();
    animations.forEach(animation => animation.cancel());
    dock.classList.remove('entrance-pending', 'entrance-running');
    dock.inert = false;
    blob.remove();
    surfaces.forEach(surface => surface.remove());
    motion.removeEventListener('change', finish);
    window.removeEventListener('resize', finishOnResize);
  }
  function finishOnResize() { if (entered) finish(); }
  function enter() {
    if (entered) return;
    entered = true;
    observer.disconnect();
    const finalDotWidth = dots.getBoundingClientRect().width;
    // Reference offsets use the final layout; the dot layout then collapses.
    // Its expansion naturally shifts the play bubble towards its final centre.
    const bounds = dock.getBoundingClientRect();
    const dotBounds = dots.getBoundingClientRect();
    const playBounds = playback.getBoundingClientRect();
    dock.classList.replace('entrance-pending', 'entrance-running');
    dock.inert = false;
    springFrames('--controls-intro-progress', 0, 1, 1000, 740, dock, 200, 20, '');
    animate(dock, Array.from({ length: 91 }, (_, i) => ({
      transform: `translateY(${180 * (1 - (i === 90 ? 1 : spring(i / 90 * 1.7, 100, 8)))}px)`
    })), 1700, 30);
    // Both surfaces start at the same centre before separating horizontally.
    [dots, playback].forEach((control, index) => {
      const rect = index === 0 ? dotBounds : playBounds;
      const offset = bounds.left + bounds.width / 2 - rect.left - rect.width / 2;
      animate(control, Array.from({ length: 91 }, (_, i) => ({
        transform: `translateX(${offset * (1 - (i === 90 ? 1 : spring(i / 90 * 1.2, 100, 20)))}px)`
      })), 1200, index === 0 ? 500 : 540);
      springFrames('width', index === 0 ? 40 : 80, index === 0 ? finalDotWidth : rect.width, 1400, index === 0 ? 500 : 700, surfaces[index]);
      springFrames('height', 36, 56, 1400, 700, surfaces[index]);
      // Apple changes material alpha only after the two shapes have separated.
      animate(surfaces[index], Array.from({ length: 91 }, (_, i) => {
        const alpha = i === 90 ? 1 : spring(i / 90 * 1.2, 100, 20);
        return {
          backgroundColor: `rgba(42, 42, 45, ${1 - alpha * .28})`,
          backdropFilter: `blur(${7 * (2 - alpha)}px)`,
          webkitBackdropFilter: `blur(${7 * (2 - alpha)}px)`
        };
      }), 1200, 1000);
    });
    scaleSpring(surfaces[0], 1.3, 1, .3, 300, true);
    scaleSpring(surfaces[1], 0, 1, .65, 540, true);
    // The intro uses top:0, left:50%, x:-15 → -28, not a centred box.
    // Keeping x independent is important while the spring changes its width.
    animate(blob, Array.from({ length: 91 }, (_, i) => ({
      translate: `${-15 - 13 * (i === 90 ? 1 : spring(i / 90 * 1.1, 100, 8))}px 0px`
    })), 1100, 50);
    springFrames('width', 30, 56, 1100, 50, blob, 100, 8);
    springFrames('height', 80, 56, 1100, 150, blob, 100, 8);
    scaleSpring(blob, 1.3, .8, .5);
    animate(blob, [{ opacity: 1, offset: 0 }, { opacity: 1, offset: .999 }, { opacity: 0, offset: 1 }], 520);
    dots.querySelectorAll('button').forEach((control, index) => {
      animate(control, [{ opacity: 0 }, { opacity: 1 }], 100, 740, 'ease-in');
      animate(control, Array.from({ length: 61 }, (_, i) => ({
        transform: `translateX(${36 * (1 - (i === 60 ? 1 : spring(i / 60, 200, 20)))}px)`
      })), 1000, 740 + index * 20);
    });
    const icon = playback.querySelector('.gallery-symbol');
    animate(icon, [{ opacity: 0 }, { opacity: 1 }], 100, 940, 'ease-in');
    animate(icon, [{ scale: '.5' }, { scale: '1' }], 200, 940, 'ease-out');
    Promise.all(animations.map(animation => animation.finished)).then(finish).catch(() => {});
  }
  const observer = new IntersectionObserver(entries => {
    if (entries.some(entry => entry.isIntersecting)) enter();
  }, { rootMargin: '0px 0px -100px 0px', threshold: .5 });
  observer.observe(rail);
  motion.addEventListener('change', finish);
  window.addEventListener('resize', finishOnResize);
})();
