// Prefer an explicit legacy language link, then the browser’s preferred language.
const preference = location.hash.toLowerCase();
const language = preference === '#fr' ? 'fr'
  : preference === '#en' ? 'en-gb'
  : (navigator.languages?.[0] || navigator.language || 'en').toLowerCase().startsWith('fr') ? 'fr' : 'en-gb';
const page = location.pathname.match(/\/(privacy|support)(?:\.html)?\/?$/)?.[1];
const fragment = ['#fr', '#en'].includes(preference) ? '' : location.hash;
location.replace(`/le-conj-bar/${language}/${page ? `${page}/` : ''}${location.search}${fragment}`);
