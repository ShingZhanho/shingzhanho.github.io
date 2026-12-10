(() => {
  // Only known local page names are accepted; never redirect to a supplied URL.
  const requested = new URLSearchParams(location.search).get('page');
  const page = ['privacy', 'support'].includes(requested) ? requested : '';
  if (!page) return;
  document.querySelectorAll('[data-language-choice]').forEach(link => {
    link.href = new URL(`${page}/`, link.href).href;
  });
})();
