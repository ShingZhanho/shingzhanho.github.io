(() => {
  // The browser exposes its ordered language preferences (usually inherited
  // from the OS). It does not expose an independent system-language API.
  const routes = [...document.querySelectorAll('[data-language-route]')];
  if (!routes.length) return;
  const normalise = value => value.toLowerCase().replaceAll('_', '-');
  const match = preference => {
    const tag = normalise(preference);
    const exact = routes.find(link => normalise(link.dataset.languageRoute) === tag);
    if (exact) return exact;
    if (tag.split('-')[0] === 'zh') {
      const parts = tag.split('-');
      // Explicit script wins over region; generic Traditional defaults to Taiwan.
      const chinese = parts.includes('hans') ? 'zh-hans'
        : parts.includes('hk') || parts.includes('mo') ? 'zh-hk'
        : parts.includes('hant') || parts.includes('tw') ? 'zh-tw' : 'zh-hans';
      return routes.find(link => normalise(link.dataset.languageRoute) === chinese);
    }
    return routes.find(link => normalise(link.dataset.languageRoute).split('-')[0] === tag.split('-')[0]);
  };
  // Keep existing explicit language bookmarks working without persisting a
  // preference or overriding people who open a localized page directly.
  const fragment = location.hash.toLowerCase();
  const explicit = fragment === '#fr' ? 'fr' : fragment === '#en' ? 'en' : null;
  const preferences = explicit ? [explicit] : [...(navigator.languages || []), navigator.language].filter(Boolean);
  const selected = preferences.map(match).find(Boolean)
    || routes.find(link => link.hasAttribute('data-default-language')) || routes[0];
  const target = new URL(selected.href, location.href);
  target.search = location.search;
  target.hash = explicit ? '' : location.hash;
  location.replace(target.href);
})();
