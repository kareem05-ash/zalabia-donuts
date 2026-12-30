// Menu search: filters the rendered cards by product or category name, in either language.
const TEXT = { ar: { hint: 'ابحث في المنيو…', none: 'لا توجد نتائج. جرّب كلمة أخرى.' }, en: { hint: 'Search the menu…', none: 'No results. Try another word.' } };
const norm = s => s.toLowerCase().replace(/[\u064B-\u065F\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
const $ = id => document.getElementById(id);
let lang = 'ar';

export function tag(node, product, category) {
  node.dataset.q = norm([product.name.ar, product.name.en, category.name.ar, category.name.en].join(' '));
  return node;
}
export function applySearch(next = lang) {
  lang = next;
  const box = $('q'), words = norm(box.value).split(/\s+/).filter(Boolean);
  box.placeholder = TEXT[lang].hint;
  box.setAttribute('aria-label', TEXT[lang].hint);
  const sections = [...document.querySelectorAll('.cat')];
  for (const section of sections) {
    let shown = 0;
    for (const card of section.querySelectorAll('.card')) {
      card.hidden = !words.every(w => card.dataset.q.includes(w));
      if (!card.hidden) shown++;
    }
    section.hidden = !shown;
    const link = document.querySelector(`#tabList a[href="#${section.id}"]`);
    if (link) link.parentElement.hidden = !shown;
  }
  $('search').hidden = !sections.length;
  $('noResults').textContent = TEXT[lang].none;
  $('noResults').hidden = !sections.length || sections.some(s => !s.hidden);
}
document.getElementById('q').addEventListener('input', () => applySearch());
