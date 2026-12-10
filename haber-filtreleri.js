(() => {
  'use strict';
  const filters = document.querySelector('#news-filters');
  if (!filters) return;

  const query = document.querySelector('#news-query');
  const category = document.querySelector('#news-category');
  const drug = document.querySelector('#news-drug');
  const result = document.querySelector('#news-result');
  const empty = document.querySelector('#news-empty');
  const cards = [...document.querySelectorAll('.news-archive > article')];
  const normalize = text => text.toLocaleLowerCase('tr').normalize('NFD')
    .replace(/\p{M}/gu, '').replace(/ı/g, 'i');
  const entries = cards.map(card => ({ card, text: normalize(card.textContent) }));

  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const archive = document.querySelector('.news-archive');
  let animation;
  let previousResults;
  motion.addEventListener('change', () => { if (motion.matches) animation?.cancel(); });

  function update() {
    const visible = [];
    const words = normalize(query.value).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    for (const { card, text } of entries) {
      const matched = (!category.value || card.dataset.newsCategory === category.value)
        && (!drug.value || card.dataset.newsDrug.split(' ').includes(drug.value))
        && words.every(word => text.includes(word));
      card.hidden = !matched;
      if (matched) visible.push(card);
    }
    result.textContent = `${visible.length} haber gösteriliyor`;
    empty.hidden = visible.length !== 0;
    const changed = previousResults && (previousResults.length !== visible.length
      || visible.some((card, index) => previousResults[index] !== card));
    previousResults = visible;
    if (changed) animation?.cancel();
    if (changed && visible.length && !motion.matches) {
      animation = archive.animate?.([{opacity: .78}, {opacity: 1}], {duration: 180, easing: 'ease-out'});
    }
  }

  const requestedCategory = new URLSearchParams(location.search).get('konu');
  if ([...category.options].some(option => option.value === requestedCategory)) {
    category.value = requestedCategory;
  }

  filters.addEventListener('input', update);
  filters.addEventListener('change', update);
  filters.addEventListener('reset', () => requestAnimationFrame(update));
  filters.hidden = false;
  result.hidden = false;
  update();
})();
