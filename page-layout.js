// Visual changes remain a reversible layer over the sourced static pages.
const ignored = 'script,style,template,link,meta,noscript';
const atomic = 'svg,picture,video,audio,canvas,iframe';
const containers = 'body,header,main,footer,section,article,aside,nav,div,ul,ol,li,dl,dt,dd,details,summary,figure,figcaption,form,fieldset,table,thead,tbody,tfoot,tr,td,th,blockquote,p,h1,h2,h3,h4,h5,h6,span,a,label,button,small,strong,em';
const textElements = 'h1,h2,h3,h4,h5,h6,p,div,span,a,li,dt,dd,summary,small,strong,em,b,i,label,legend,button,option,figcaption,address,blockquote,caption,th,td,time';
const own = (object, key) => Object.hasOwn(object, key);
export const SHARED_PAGE = 'fa-shared-layout.html';
export const STYLE_FIELDS = [
  ['color', 'Yazı rengi', 'color'], ['background-color', 'Zemin rengi', 'color'],
  ['font-size', 'Yazı boyutu', 'length'], ['font-weight', 'Yazı kalınlığı', 'weight'],
  ['text-align', 'Hizalama', 'align'], ['width', 'Genişlik', 'length'],
  ['max-width', 'En fazla genişlik', 'length'], ['height', 'Yükseklik', 'length'],
  ['margin-top', 'Üst boşluk', 'length'], ['margin-bottom', 'Alt boşluk', 'length'],
  ['padding-top', 'İç üst boşluk', 'length'], ['padding-bottom', 'İç alt boşluk', 'length'],
  ['border-radius', 'Köşe yuvarlaklığı', 'length'], ['opacity', 'Görünürlük oranı', 'opacity'],
];
const styleKinds = new Map(STYLE_FIELDS.map(([property,, kind]) => [property, kind]));
const names = {body:'Sayfanın tamamı', header:'Üst alan', main:'Ana içerik', footer:'Alt alan', nav:'Menü',
  section:'Bölüm', article:'İçerik', div:'Alan', p:'Paragraf', a:'Bağlantı', img:'Görsel', svg:'Çizim / animasyon',
  ul:'Liste', ol:'Sıralı liste', li:'Liste öğesi', form:'Form', button:'Düğme', input:'Giriş alanı', select:'Seçim alanı',
  label:'Alan etiketi', span:'Metin', details:'Açılır bölüm', summary:'Açılır bölüm başlığı', h1:'Ana başlık', h2:'Başlık', h3:'Alt başlık'};

export const isSitePage = name => typeof name === 'string' && name.length <= 500 &&
  /^(?:[a-z0-9][a-z0-9-]*\/)*[a-z0-9][a-z0-9-]*\.html$/.test(name) && !name.startsWith('panel/');
export function storagePage(path) {
  if (!isSitePage(path)) throw new Error('Geçersiz sayfa adresi');
  return path.includes('/') ? 'fa-path-' + [...new TextEncoder().encode(path)]
    .map(byte => byte.toString(16).padStart(2, '0')).join('') + '.html' : path;
}
export const blankLayout = () => ({ version: 1, fields: {}, order: {}, hidden: {}, styles: {}, placements: {} });
export function readLayout(value) {
  const result = blankLayout();
  if (value?.version !== 1) return result;
  for (const key of ['fields', 'order', 'hidden', 'styles', 'placements']) {
    if (value[key] && typeof value[key] === 'object' && !Array.isArray(value[key])) result[key] = {...value[key]};
  }
  return result;
}
export const isSharedKey = key => key === 'header' || key.startsWith('header/') || key === 'footer' || key.startsWith('footer/');
export function mergeLayouts(shared, page) {
  const result = blankLayout();
  for (const name of ['fields', 'order', 'hidden', 'styles', 'placements']) {
    for (const [key, value] of Object.entries(readLayout(shared)[name])) {
      if (isSharedKey(key) && (name !== 'placements' || isSharedKey(value?.parent || ''))) result[name][key] = value;
    }
    result[name] = {...result[name], ...readLayout(page)[name]};
  }
  return result;
}

export function validStyle(property, value) {
  const kind = styleKinds.get(property);
  if (!kind || typeof value !== 'string' || value.length > 80) return false;
  if (value === '') return true;
  if (typeof CSS !== 'undefined' && !CSS.supports(property, value)) return false;
  if (kind === 'color') return /^(?:#[0-9a-f]{3,8}|[a-z]+|rgba?\([\d\s.,%]+\)|hsla?\([\d\s.,%]+\))$/i.test(value) &&
    !/^(?:url|expression|var)$/i.test(value);
  if (kind === 'length') return /^(?:auto|inherit|initial|0|-?\d+(?:\.\d+)?(?:px|rem|em|%|vh|vw))$/.test(value);
  if (kind === 'weight') return /^(normal|bold|[1-9]00)$/.test(value);
  if (kind === 'align') return /^(start|center|end|left|right|justify)$/.test(value);
  return /^(?:0(?:\.\d+)?|1(?:\.0+)?)$/.test(value);
}
function safeAddress(value, base, image) {
  if (!value || value.length > 2048 || /[\s\\]/u.test(value)) return false;
  try {
    const url = new URL(value, base);
    if (url.username || url.password) return false;
    if (url.protocol === 'https:' || url.origin === new URL(base).origin) return true;
    return !image && ['mailto:', 'tel:'].includes(url.protocol);
  } catch { return false; }
}
function elementPart(element) {
  if (element.id) return element.localName + '#' + element.id;
  const link = element.matches('a') ? element : element.matches('article, .card')
    ? element.querySelector('h2 a, h3 a, a[href]') : null;
  const href = link?.getAttribute('href');
  const heading = element.matches('section, article, aside, .card')
    ? element.querySelector('h1,h2,h3,h4')?.textContent.trim().slice(0, 120) : '';
  return [element.localName, element.classList[0], href || heading].filter(Boolean).join(':');
}
export function blockName(entry) {
  const element = entry.element;
  const heading = element.matches('h1,h2,h3,h4,h5,h6') ? element : element.querySelector('h1,h2,h3,h4,h5,h6');
  const text = (element.matches('svg') ? 'DNA / çizim' : heading?.textContent || element.getAttribute('alt') ||
    element.getAttribute('aria-label') || element.getAttribute('placeholder') || element.textContent || names[element.localName] || element.localName)
    .replace(/\s+/gu, ' ').trim().slice(0, 85);
  return `${names[element.localName] || element.localName}: ${text}`;
}

export function indexLayout(doc, previous = null) {
  const root = doc.body;
  const entries = new Map(), elements = previous?.elements || new WeakMap(), fields = new Map(), groups = new Map();
  function visit(element, proposed, parent = null, depth = 0) {
    const prior = previous?.elements.get(element);
    const key = prior?.key || proposed;
    const anchor = prior?.anchor?.parentNode ? prior.anchor : doc.createComment('fa-layout');
    if (!anchor.parentNode && element.parentNode && element !== root) element.before(anchor);
    const entry = { key, element, fields: [], parent, depth, anchor,
      baseHidden: prior?.baseHidden ?? element.hasAttribute('hidden'),
      wroteHidden: prior?.wroteHidden || false, wroteStyles: prior?.wroteStyles || new Set(), wasMoved: prior?.wasMoved || false,
      baseStyles: prior?.baseStyles || new Map(STYLE_FIELDS.map(([property]) => [property, [element.style?.getPropertyValue(property) || '', element.style?.getPropertyPriority(property) || '']])),
      container: element.matches(containers) && !element.matches(atomic) };
    entries.set(key, entry); elements.set(element, entry);
    function addField(suffix, label, base, write, valid = value => value.length <= 16000, node = element, kind = 'text') {
      const id = key + '/' + suffix;
      const old = previous?.fields.get(id) || prior?.fields.find(field => field.id === id);
      if (old?.node === node && old.current === base) base = old.base;
      const field = { id, label, base, current: old?.node === node ? old.current : base, write, valid, node, kind };
      entry.fields.push(field); fields.set(id, field);
    }
    if (element.matches(textElements)) {
      const nodes = [...element.childNodes].filter(node => node.nodeType === 3 &&
        (node.data.trim() || prior?.fields.some(field => field.node === node)));
      nodes.forEach((node, number) => addField('text-' + number, nodes.length === 1 ? 'Metin' : 'Metin ' + (number + 1),
        node.data, value => { node.data = value; }, undefined, node));
    }
    for (const [attribute, label] of [['href','Bağlantı adresi'], ['src','Görsel / medya adresi'], ['poster','Kapak görseli adresi']]) {
      if ((!element.hasAttribute(attribute) && !prior?.fields.some(field => field.id.endsWith('/' + attribute))) ||
          !element.matches('a,img,video,audio,iframe,source')) continue;
      const base = element.getAttribute(attribute) || '';
      addField(attribute, label, base, value => {
        if (attribute === 'href' && !value) element.removeAttribute(attribute); else element.setAttribute(attribute, value);
      }, value => (attribute === 'href' && value === '') || safeAddress(value, doc.baseURI, attribute !== 'href'));
    }
    for (const [attribute, label] of [['alt','Görsel açıklaması'], ['title','Açıklama'], ['aria-label','Erişilebilirlik açıklaması'], ['placeholder','Alan ipucu']]) {
      if (!element.hasAttribute(attribute) && !(attribute === 'alt' && element.matches('img')) &&
          !(attribute === 'placeholder' && element.matches('input:not([type=hidden]),textarea'))) continue;
      addField(attribute, label, element.getAttribute(attribute) || '', value => element.setAttribute(attribute, value), value => value.length <= 500);
    }
    if (element.matches('svg')) {
      const colors = new Map();
      for (const shape of [element, ...element.querySelectorAll('[fill],[stroke],[stop-color]')]) {
        for (const attribute of ['fill','stroke','stop-color']) {
          const value = shape.getAttribute(attribute);
          if (value && /^#[0-9a-f]{3,8}$/i.test(value)) {
            if (!colors.has(value)) colors.set(value, []);
            colors.get(value).push([shape, attribute]);
          }
        }
      }
      [...colors].forEach(([color, shapes], number) => addField('color-' + number, 'Çizim rengi ' + (number + 1), color,
        value => shapes.forEach(([shape, attribute]) => shape.setAttribute(attribute, value)), value => /^#[0-9a-f]{6}$/i.test(value), element, 'color'));
    }
    const counts = new Map(), children = [];
    if (!element.matches(atomic)) for (const child of element.children) {
      if (child.matches(ignored) || child.hasAttribute('data-fa-editor-ui')) continue;
      const part = elementPart(child), count = (counts.get(part) || 0) + 1;
      counts.set(part, count);
      const childKey = element === root && child.matches('header,main,footer') ? child.localName :
        key + '/' + encodeURIComponent(part) + ':' + count;
      children.push(visit(child, childKey, entry, depth + 1));
    }
    if (entry.container && children.length) {
      const group = { key, element, blocks: children };
      groups.set(key, group);
      for (const child of children) child.group = group;
    }
    return entry;
  }
  if (root) visit(root, 'page');
  return { doc, root, entries, elements, fields, groups };
}
export function orderedBlocks(group, keys) {
  if (!group) return [];
  if (!Array.isArray(keys)) return group.blocks;
  const byKey = new Map(group.blocks.map(block => [block.key, block]));
  const known = [...new Set(keys)].filter(key => byKey.has(key)), moved = new Set(known);
  let position = 0;
  return group.blocks.map(block => moved.has(block.key) ? byKey.get(known[position++]) : block);
}
export function canPlace(source, target) {
  if (!source || !target?.container || source === target || source.element === source.element.ownerDocument.body ||
      source.element.contains(target.element)) return false;
  const child = source.element.localName, parent = target.element.localName;
  if (['header','main','footer'].includes(child)) return parent === 'body';
  if (parent === 'body') return true;
  if (parent === 'ul' || parent === 'ol') return child === 'li';
  if (parent === 'dl') return ['dt','dd','div'].includes(child);
  if (['table','thead','tbody','tfoot','tr'].includes(parent)) return {
    table:['thead','tbody','tfoot','caption','colgroup','tr'], thead:['tr'], tbody:['tr'], tfoot:['tr'], tr:['td','th'],
  }[parent].includes(child);
  if (['li','dt','dd','tr','td','th','tbody','thead','tfoot','option'].includes(child)) return false;
  if (parent === 'summary' && /^(section|article|header|footer|main|form|div|ul|ol|table)$/.test(child)) return false;
  if (child === 'form' && target.element.closest('form')) return false;
  if (child === 'a' && target.element.closest('a')) return false;
  if (parent === 'button' && source.element.matches('a,button,input,select,textarea')) return false;
  if (/^(p|h[1-6]|span|a|label|button|small|strong|em)$/.test(parent) &&
      /^(section|article|aside|nav|header|footer|main|div|ul|ol|table|form|fieldset|figure|blockquote|p|h[1-6])$/.test(child)) return false;
  return true;
}
export function applyLayout(index, raw) {
  const settings = readLayout(raw);
  // Anchors retain original slots, so undo, reset and new publications are reversible.
  for (const entry of index.entries.values()) {
    if (entry.wasMoved && entry.anchor.parentNode && entry.element !== index.root && entry.anchor.nextSibling !== entry.element)
      entry.anchor.after(entry.element);
    entry.wasMoved = false;
  }
  for (const [id, field] of index.fields) {
    const change = own(settings.fields, id) ? settings.fields[id] : null;
    const value = change?.base === field.base && typeof change.value === 'string' && field.valid(change.value) ? change.value : field.base;
    if (field.current !== value || (field.node?.nodeType === 3 && field.node.data !== value)) { field.write(value); field.current = value; }
  }
  for (const entry of index.entries.values()) {
    const value = own(settings.hidden, entry.key) ? settings.hidden[entry.key] : null;
    if (typeof value === 'boolean') {
      if (!entry.wroteHidden) entry.baseHidden = entry.element.hasAttribute('hidden');
      entry.element.toggleAttribute('hidden', value);
      entry.element.toggleAttribute('data-fa-layout-hidden', value);
      entry.wroteHidden = true;
    } else if (entry.wroteHidden) {
      entry.element.toggleAttribute('hidden', entry.baseHidden);
      entry.element.removeAttribute('data-fa-layout-hidden');
      entry.wroteHidden = false;
    }
    const styles = own(settings.styles, entry.key) ? settings.styles[entry.key] : null;
    for (const [property, [base, priority]] of entry.baseStyles) {
      const overridden = styles && own(styles, property) && validStyle(property, styles[property]);
      if (!overridden && !entry.wroteStyles.has(property)) continue;
      const value = overridden ? styles[property] : base;
      if (value) entry.element.style.setProperty(property, value, value === base ? priority : 'important');
      else entry.element.style.removeProperty(property);
      if (overridden) entry.wroteStyles.add(property); else entry.wroteStyles.delete(property);
    }
    if (!entry.element.getAttribute('style')) entry.element.removeAttribute('style');
  }
  for (const [key, placement] of Object.entries(settings.placements)) {
    const source = index.entries.get(key), parent = index.entries.get(placement?.parent);
    if (!canPlace(source, parent)) continue;
    const before = placement.before ? index.entries.get(placement.before)?.element : null;
    parent.element.insertBefore(source.element, before?.parentElement === parent.element && before !== source.element ? before : null);
    source.wasMoved = true;
  }
  // Apply the final sibling order after cross-container membership is settled.
  for (const [key, keys] of Object.entries(settings.order)) {
    const parent = index.entries.get(key);
    if (!parent?.container || !Array.isArray(keys)) continue;
    const blocks = [...parent.element.children].map(element => index.elements.get(element)).filter(Boolean);
    const order = orderedBlocks({blocks}, keys);
    for (const item of order) { parent.element.append(item.element); item.wasMoved = true; }
  }
}

export function watchLayout(doc, settings, onRefresh = () => {}, initial = null) {
  let index = initial || indexLayout(doc), timer;
  const observer = new doc.defaultView.MutationObserver(() => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      observer.disconnect();
      index = indexLayout(doc, index);
      applyLayout(index, settings());
      onRefresh(index);
      observe();
    }, 90);
  });
  function observe() { observer.observe(doc.body, {childList:true, subtree:true, characterData:true}); }
  function apply() {
    clearTimeout(timer); observer.disconnect();
    applyLayout(index, settings());
    observe();
  }
  apply();
  return {get index() {return index;}, apply, stop() {clearTimeout(timer); observer.disconnect();}};
}

export async function showPublishedLayout() {
  if (window.parent !== window && new URLSearchParams(location.search).get('fa-panel-preview') === '1') return;
  const page = document.body.dataset.faPage || (location.pathname === '/' ? 'index.html' : location.pathname.slice(1));
  if (!isSitePage(page)) return;
  await import('./panel/config.js');
  const {supabaseUrl, publishableKey} = window.faPanelConfig || {};
  if (!supabaseUrl || !publishableKey) return;
  const endpoint = new URL('/rest/v1/fa_panel_published_pages', supabaseUrl);
  endpoint.search = new URLSearchParams({select:'page_path,settings', page_path:`in.(${storagePage(page)},${SHARED_PAGE})`});
  const response = await fetch(endpoint, {headers:{apikey:publishableKey}, credentials:'omit', cache:'no-store', signal:AbortSignal.timeout(4500)});
  if (!response.ok) return;
  const rows = await response.json();
  if (!rows.length) return;
  const global = rows.find(row => row.page_path === SHARED_PAGE)?.settings;
  const local = rows.find(row => row.page_path === storagePage(page))?.settings;
  const settings = mergeLayouts(global, local);
  watchLayout(document, () => settings);
}
