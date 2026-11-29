// Keep phone magnification available, including in landscape. iPadOS may
// identify itself as macOS, so width or the "Mobile" token alone is not enough.
(() => {
  const ua = navigator.userAgent;
  const iPad = /iPad/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const phone = !iPad && (/iPhone|iPod|Android.*Mobile|Windows Phone/.test(ua)
    || (matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600));
  if (phone) return;

  document.documentElement.classList.add('no-pinch-zoom');
  const cancel = event => { if (event.cancelable) event.preventDefault(); };
  const options = { passive: false, capture: true };
  window.addEventListener('gesturestart', cancel, options);
  window.addEventListener('gesturechange', cancel, options);
  // Chromium and Firefox expose trackpad pinch as a control-modified wheel.
  window.addEventListener('wheel', event => { if (event.ctrlKey) cancel(event); }, options);
  // Fallback for touch engines that do not honour touch-action for pinch.
  window.addEventListener('touchmove', event => { if (event.touches.length > 1) cancel(event); }, options);
})();
