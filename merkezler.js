(() => {
  "use strict";

  const main = document.querySelector("main[data-catalog]");
  if (!main) return;
  const filters = document.querySelector(".directory-filters");
  const query = document.querySelector("#center-query");
  const country = document.querySelector("#center-country");
  const city = document.querySelector("#center-city");
  const kind = document.querySelector("#center-kind");
  const result = document.querySelector("#center-result");
  const empty = document.querySelector("#center-empty");
  const list = document.querySelector("#center-list");
  const pager = document.querySelector("#center-pagination");
  const error = document.querySelector("#directory-error");
  const cards = new Map([...list.querySelectorAll(".center-record")].map(card => [card.id, card]));
  for (const card of cards.values()) card.dataset.loaded = "true";
  const requests = new Map();
  const directoryCheck = main.querySelector(".directory-facts time");

  function showSource(info) {
    const official = info.querySelector(".center-sources a");
    if (!official || !directoryCheck) return;
    const line = document.createElement("div");
    line.className = "center-source-line";
    const source = official.cloneNode(true);
    source.textContent = "Kayıt kaynağı";
    line.append(source, document.createTextNode(" · Rehber kontrolü "), directoryCheck.cloneNode(true));
    info.prepend(line);
  }

  for (const card of cards.values()) showSource(card.querySelector(".center-info"));
  let data;
  let page = Number(main.dataset.page) || 1;

  function searchWords(text) {
    return text.toLocaleLowerCase("tr").normalize("NFD").replace(/\p{M}/gu, "").replace(/ı/g, "i")
      .split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  }

  async function readJSON(url) {
    const response = await fetch(url);
    if (!response.ok) throw new Error("Merkez verisi yüklenemedi");
    return response.json();
  }

  function updateCities(selected = "") {
    const cities = new Set(data.centers.filter(record => !country.value || record.country === country.value)
      .map(record => record.city));
    city.replaceChildren(new Option("Tüm şehirler", ""), ...[...cities].sort(new Intl.Collator("tr").compare)
      .map(name => new Option(name, name)));
    if (cities.has(selected)) city.value = selected;
  }

  async function loadDetails(record, card) {
    if (card.dataset.loaded || card.dataset.loading) return;
    card.dataset.loading = "true";
    const info = card.querySelector(".center-info");
    info.setAttribute("aria-busy", "true");
    info.textContent = "Merkez ayrıntıları yükleniyor…";
    const code = record.country;
    try {
      if (!requests.has(code)) {
        const url = new URL(data.assets[code], new URL(main.dataset.catalog, location.href));
        requests.set(code, readJSON(url).catch(reason => { requests.delete(code); throw reason; }));
      }
      const details = await requests.get(code);
      if (typeof details[record.id] !== "string") throw new Error("Merkez kaydı bulunamadı");
      // HTML is escaped and link-validated by build_centers.py, served from our own origin.
      const template = document.createElement("template");
      template.innerHTML = details[record.id];
      const content = template.content.querySelector(".center-info");
      if (!content) throw new Error("Merkez ayrıntıları eksik");
      showSource(content);
      info.replaceWith(content);
      card.dataset.loaded = "true";
    } catch {
      const message = document.createElement("p");
      message.textContent = "Ayrıntılar yüklenemedi. Bağlantınızı kontrol edip yeniden deneyin.";
      const retry = document.createElement("button");
      retry.type = "button";
      retry.className = "directory-reset";
      retry.textContent = "Yeniden dene";
      retry.addEventListener("click", () => loadDetails(record, card));
      const fallback = document.createElement("a");
      const position = data.centers.filter(item => item.country === code).findIndex(item => item.id === record.id);
      fallback.href = `/merkezler/${code.toLowerCase()}-${Math.floor(position / data.pageSize) + 1}.html#${record.id}`;
      fallback.textContent = "Merkezin ülke sayfasını aç";
      info.replaceChildren(message, retry, document.createTextNode(" "), fallback);
    } finally {
      delete card.dataset.loading;
      info.removeAttribute("aria-busy");
    }
  }

  function cardFor(record) {
    if (cards.has(record.id)) return cards.get(record.id);
    const card = document.createElement("details");
    card.className = "center-record";
    card.id = record.id;
    card.dataset.types = record.types.join(" ");
    const summary = document.createElement("summary");
    for (const [className, text] of [["center-name", record.name], ["center-city", record.city]]) {
      const label = document.createElement("span");
      label.className = className;
      label.textContent = text;
      summary.append(label);
    }
    const kinds = document.createElement("span");
    kinds.className = "center-kinds";
    for (const type of record.types.filter(type => type !== "genetics" || !record.types.includes("fa-test"))) {
      const tag = document.createElement("span");
      tag.className = "tag";
      tag.textContent = data.kinds[type];
      kinds.append(tag);
    }
    summary.append(kinds);
    const info = document.createElement("div");
    info.className = "center-info";
    info.setAttribute("aria-live", "polite");
    card.append(summary, info);
    card.addEventListener("toggle", () => { if (card.open) loadDetails(record, card); });
    cards.set(record.id, card);
    return card;
  }

  function labelDetails(card) {
    const summary = card.querySelector("summary");
    if (summary.querySelector(".center-details-label")) return;
    const label = document.createElement("span");
    label.className = "center-details-label";
    label.textContent = "Merkez ayrıntıları";
    summary.append(label);
  }

  function matches() {
    const words = searchWords(query.value);
    return data.centers.filter(record => (!country.value || country.value === record.country) &&
      (!city.value || city.value === record.city) && (!kind.value || record.types.includes(kind.value)) &&
      words.every(word => record.words.some(keyword => keyword.startsWith(word))));
  }

  function changePage(next) {
    page = next;
    render();
    list.querySelector("summary")?.focus();
  }

  function render() {
    const records = matches();
    const pages = Math.max(1, Math.ceil(records.length / data.pageSize));
    page = Math.min(Math.max(1, page), pages);
    const start = (page - 1) * data.pageSize;
    const visible = records.slice(start, start + data.pageSize);
    const fragment = document.createDocumentFragment();
    for (const code of Object.keys(data.countries)) {
      const group = visible.filter(record => record.country === code);
      if (!group.length) continue;
      const section = document.createElement("section");
      section.className = "center-country";
      section.dataset.country = code;
      section.id = "ulke-" + code.toLowerCase();
      section.setAttribute("aria-labelledby", "baslik-" + code.toLowerCase());
      const heading = document.createElement("h2");
      heading.id = "baslik-" + code.toLowerCase();
      heading.textContent = data.countries[code] + " ";
      const count = document.createElement("span");
      count.dataset.countryCount = "";
      count.textContent = records.filter(record => record.country === code).length + " merkez";
      heading.append(count);
      section.append(heading);
      const cities = new Map();
      for (const record of group) {
        if (!cities.has(record.city)) cities.set(record.city, []);
        cities.get(record.city).push(record);
      }
      for (const [name, recordsInCity] of cities) {
        const cityGroup = document.createElement("div");
        cityGroup.className = "center-city-group";
        const cityHeading = document.createElement("h3");
        cityHeading.textContent = name;
        const grid = document.createElement("div");
        grid.className = "center-grid";
        const cityCards = recordsInCity.map(cardFor);
        cityCards.forEach(labelDetails);
        grid.append(...cityCards);
        cityGroup.append(cityHeading, grid);
        section.append(cityGroup);
      }
      fragment.append(section);
    }
    list.replaceChildren(fragment);
    result.textContent = records.length ? `${records.length} merkez · ${start + 1}–${start + visible.length} gösteriliyor` +
      (country.value === "TR" && !query.value && !kind.value && !city.value
        ? " · Diğer merkezler için ülke filtresini değiştirebilirsiniz." : "") : "Eşleşen merkez bulunamadı";
    empty.hidden = records.length !== 0;
    pager.replaceChildren();
    pager.hidden = pages === 1;
    if (pages > 1) {
      const label = document.createElement("span");
      label.textContent = `Sayfa ${page} / ${pages}`;
      const previous = document.createElement("button");
      previous.type = "button";
      previous.textContent = "Önceki";
      previous.disabled = page === 1;
      previous.addEventListener("click", () => changePage(page - 1));
      const next = document.createElement("button");
      next.type = "button";
      next.textContent = "Sonraki";
      next.disabled = page === pages;
      next.addEventListener("click", () => changePage(page + 1));
      pager.append(previous, label, next);
    }
  }

  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let filterAnimation;
  function filter() {
    page = 1;
    render();
    filterAnimation?.cancel();
    if (!reduceMotion.matches && list.animate) {
      filterAnimation = list.animate(
        [{ opacity: .5, transform: "translateY(5px)" }, { opacity: 1, transform: "none" }],
        { duration: 210, easing: "ease-out" }
      );
    }
  }
  reduceMotion.addEventListener("change", event => {
    if (event.matches) filterAnimation?.cancel();
  });

  function openLinkedCenter() {
    let identifier;
    try { identifier = decodeURIComponent(location.hash.slice(1)); } catch { return; }
    const record = data.centers.find(item => item.id === identifier);
    const code = record?.country || (identifier.startsWith("ulke-") ? identifier.slice(5).toUpperCase() : "");
    if (!data.countries[code]) return;
    query.value = "";
    kind.value = "";
    country.value = code;
    updateCities();
    page = record ? Math.floor(matches().findIndex(item => item.id === identifier) / data.pageSize) + 1 : 1;
    render();
    const target = document.getElementById(identifier);
    if (record) target.open = true;
    target?.scrollIntoView({block: "start", behavior: "instant"});
  }

  async function init() {
    error.hidden = true;
    try {
      data = await readJSON(main.dataset.catalog);
      for (const record of data.centers) record.words = record.words.map(index => data.terms[index]);
      country.value = main.dataset.country;
      updateCities();
      render();
      filters.hidden = false;
      result.hidden = false;
      openLinkedCenter();
    } catch {
      error.hidden = false;
    }
  }

  filters.addEventListener("submit", event => event.preventDefault());
  filters.addEventListener("reset", event => {
    event.preventDefault();
    query.value = "";
    country.value = "";
    kind.value = "";
    updateCities();
    filter();
  });
  query.addEventListener("input", filter);
  country.addEventListener("change", () => { updateCities(city.value); filter(); });
  city.addEventListener("change", filter);
  kind.addEventListener("change", filter);
  document.querySelector("#directory-retry").addEventListener("click", init);
  window.addEventListener("hashchange", () => { if (data) openLinkedCenter(); });
  init();
})();
