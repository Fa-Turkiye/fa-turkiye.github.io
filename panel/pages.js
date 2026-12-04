import {
  applyLayout, blankLayout, blockName, canPlace, indexLayout, isSharedKey, isSitePage,
  mergeLayouts, readLayout, SHARED_PAGE, storagePage, STYLE_FIELDS, validStyle, watchLayout,
} from '../page-layout.js?v=full-editor-1';

const byId = id => document.getElementById(id);
const frame = byId('page-preview'), list = byId('page-list'), scope = byId('page-scope');
const properties = byId('page-properties'), fields = byId('page-fields'), styles = byId('page-styles');
const sectionSelect = byId('page-section'), orderList = byId('page-order'), destination = byId('page-destination');
const unwrap = ({data, error}) => {if (error) throw error; return data;};
const clone = value => structuredClone(readLayout(value));

export function createPageWorkspace(client) {
  const drafts = new Map();
  let pages = [], currentPage = null, pageState = null, sharedState = null, selected = null;
  let index = null, watcher = null, choice = null, request = 0, opened = false, pending = false, loading = false;
  let selecting = true, drag = null, dropTarget = null, typing = null, previewController = null;
  function resizePreview() {
    const viewport = frame.parentElement;
    if (!viewport.clientWidth) return;
    const width = byId('page-size').value === 'phone' ? 390 : 1100;
    const scale = Math.min(1, viewport.clientWidth / width);
    frame.style.width = width + 'px';
    frame.style.height = Math.max(400, viewport.clientHeight / scale) + 'px';
    frame.style.transform = `scale(${scale})`;
  }
  new ResizeObserver(resizePreview).observe(frame.parentElement);

  const say = text => {byId('page-status').textContent = text;};
  const editable = entry => entry && (scope.value !== 'shared' || isSharedKey(entry.key));
  const currentParent = entry => index?.elements.get(entry?.element.parentElement);
  const siblings = entry => [...(entry?.element.parentElement?.children || [])]
    .map(element => index.elements.get(element)).filter(item => editable(item));
  function effectiveSettings() {
    if (!pageState || !sharedState) return blankLayout();
    const page = clone(pageState.settings);
    if (scope.value === 'shared') for (const name of ['fields','order','hidden','styles','placements']) {
      for (const key of Object.keys(page[name])) if (isSharedKey(key)) delete page[name][key];
    }
    return mergeLayouts(scope.value === 'shared' ? sharedState.settings : sharedState.releasedSettings, page);
  }
  function describe() {
    const prefix = scope.value === 'shared' ? 'Tüm sayfaların üst ve alt alanı. ' : '';
    if (!selected) return;
    if (selected.dirty) say(prefix + 'Kaydedilmemiş değişiklikler var.');
    else if (selected.revision === null) say(prefix + 'Sitedeki mevcut görünüm.');
    else if (selected.revision === selected.published) say(prefix + 'Bu düzen yayında.');
    else say(prefix + 'Taslak kaydedildi; ziyaretçiler için Düzeni yayımla düğmesini kullan.');
  }
  function controls() {
    const active = Boolean(selected && index && !pending);
    byId('page-save').disabled = !active || !selected.dirty;
    byId('page-publish').disabled = !active || (!selected.dirty && (selected.revision === null || selected.revision === selected.published));
    byId('page-undo').disabled = !active || !selected.history.length;
    byId('page-redo').disabled = !active || !selected.future.length;
    byId('page-reset').disabled = !active;
    properties.inert = pending; list.inert = pending; scope.disabled = pending; frame.inert = pending;
    const order = choice ? siblings(choice) : [], position = order.indexOf(choice);
    byId('page-up').disabled = !active || position < 1;
    byId('page-down').disabled = !active || position < 0 || position === order.length - 1;
    byId('page-parent').disabled = !editable(currentParent(choice));
    byId('page-delete').disabled = !active || !choice || choice.element === index.root;
    byId('page-place-first').disabled = !active || !destination.value;
    byId('page-place-last').disabled = !active || !destination.value;
  }
  function change(operation, merge = null) {
    if (!selected || !index || pending) return;
    const before = JSON.stringify(selected.settings);
    operation(selected.settings);
    if (JSON.stringify(selected.settings) === before) return;
    if (!merge || typing?.key !== merge || performance.now() - typing.time > 700) {
      selected.history.push(JSON.parse(before));
      if (selected.history.length > 60) selected.history.shift();
    }
    typing = merge ? {key:merge, time:performance.now()} : null;
    selected.future.length = 0;
    selected.dirty = JSON.stringify(selected.settings) !== selected.saved;
    watcher.apply();
    renderDeleted(); describe(); controls();
  }
  function historyStep(direction) {
    if (!selected || pending) return;
    const from = direction === 'undo' ? selected.history : selected.future;
    const to = direction === 'undo' ? selected.future : selected.history;
    if (!from.length) return;
    to.push(clone(selected.settings));
    selected.settings = clone(from.pop());
    selected.dirty = JSON.stringify(selected.settings) !== selected.saved;
    typing = null;
    watcher.apply();
    refreshInspector(); renderDeleted(); renderElements(); describe(); controls();
  }
  function renderList() {
    const query = byId('page-search').value.trim().toLocaleLowerCase('tr');
    const fragment = document.createDocumentFragment();
    for (const page of pages.filter(page => (page.title + ' ' + page.path).toLocaleLowerCase('tr').includes(query))) {
      const li = document.createElement('li'), button = document.createElement('button');
      button.type = 'button'; button.textContent = page.title;
      button.title = page.path;
      if (page.path === currentPage?.path) button.setAttribute('aria-current','page');
      button.addEventListener('click', () => openPage(page));
      li.append(button); fragment.append(li);
    }
    if (!fragment.childNodes.length) {const li = document.createElement('li'); li.textContent = 'Eşleşen sayfa yok.'; fragment.append(li);}
    list.replaceChildren(fragment);
  }
  function clearSelection() {
    choice?.element.removeAttribute('data-fa-selected'); choice = null;
    properties.hidden = true; fields.replaceChildren(); styles.replaceChildren(); orderList.replaceChildren();
    sectionSelect.value = ''; byId('page-order-region').hidden = true;
    byId('page-selection-note').hidden = false;
  }
  function renderElements() {
    if (!index) return;
    const query = byId('page-element-search').value.trim().toLocaleLowerCase('tr');
    const settings = effectiveSettings();
    const options = [new Option('Öğe seç', '')];
    for (const entry of index.entries.values()) {
      if (!editable(entry)) continue;
      const label = blockName(entry);
      if (query && !label.toLocaleLowerCase('tr').includes(query)) continue;
      const deleted = settings.hidden[entry.key] === true ? ' [silindi]' : '';
      options.push(new Option('  '.repeat(Math.min(entry.depth, 4)) + label + deleted, entry.key));
    }
    sectionSelect.replaceChildren(...options);
    if (choice && [...sectionSelect.options].some(option => option.value === choice.key)) sectionSelect.value = choice.key;
  }
  function renderDeleted() {
    const deleted = byId('page-deleted'); deleted.replaceChildren();
    if (!selected || !index) return;
    const removed = Object.entries(selected.settings.hidden).filter(([, value]) => value === true);
    byId('page-deleted-count').textContent = removed.length ? `(${removed.length})` : '';
    for (const [key] of removed) {
      const entry = index.entries.get(key), li = document.createElement('li');
      li.append(document.createTextNode(entry ? blockName(entry) : 'Bu görünümde yüklenmeyen öğe'));
      const button = document.createElement('button'); button.type = 'button'; button.textContent = 'Geri getir';
      button.addEventListener('click', () => {
        change(settings => {delete settings.hidden[key];});
        renderElements(); if (entry) select(entry);
      });
      li.append(document.createElement('br'), button); deleted.append(li);
    }
    if (!removed.length) {const li = document.createElement('li'); li.textContent = 'Silinen öğe yok.'; deleted.append(li);}
  }
  function select(entry, focus = false) {
    if (!editable(entry) || pending) return;
    clearSelection(); choice = entry;
    choice.element.setAttribute('data-fa-selected','');
    properties.hidden = false; byId('page-selection-note').hidden = true;
    byId('page-selected-label').textContent = blockName(entry);
    const trail = []; for (let node = entry.element; node && node !== index.root; node = node.parentElement) {
      const parent = index.elements.get(node); if (parent) trail.unshift(blockName(parent).split(':')[0]);
    }
    byId('page-element-path').textContent = trail.join(' / ');
    sectionSelect.value = entry.key;
    for (const field of entry.fields) {
      const label = document.createElement('label'); label.textContent = field.label;
      const input = document.createElement(field.kind === 'color' ? 'input' : field.label.startsWith('Metin') ? 'textarea' : 'input');
      input.value = field.current;
      if (field.kind === 'color') input.type = 'color';
      if (input.tagName === 'TEXTAREA') input.rows = input.value.length > 90 ? 4 : 2;
      input.maxLength = field.label.endsWith('adresi') ? 2048 : 16000;
      input.addEventListener('input', () => {
        const value = input.value;
        input.setCustomValidity(field.valid(value) ? '' : 'Geçerli bir metin, renk veya güvenli adres gir.');
        if (!input.checkValidity()) return;
        change(settings => {
          if (value === field.base) delete settings.fields[field.id];
          else settings.fields[field.id] = {base:field.base, value};
        }, field.id);
      });
      label.append(input); fields.append(label);
    }
    if (!entry.fields.length) {const p = document.createElement('p'); p.className = 'page-help'; p.textContent = 'Bu alanı taşıyabilir, silebilir veya görünümünü değiştirebilirsin. İçindeki metin için ilgili alt öğeyi seç.'; fields.append(p);}
    renderStyles(entry); renderDestinations(entry); renderOrder();
    const hidden = effectiveSettings().hidden[entry.key] === true;
    byId('page-delete').hidden = hidden;
    byId('page-restore').hidden = !hidden;
    controls();
    if (focus) (fields.querySelector('input,textarea') || byId('page-selected-label')).focus({preventScroll:true});
  }
  function refreshInspector() {
    if (!choice) return;
    const entry = index.entries.get(choice.key);
    if (entry) select(entry); else clearSelection();
  }
  function renderStyles(entry) {
    styles.replaceChildren();
    for (const [property, text, kind] of STYLE_FIELDS) {
      const label = document.createElement('label'); label.textContent = text;
      const input = document.createElement(['align','weight'].includes(kind) ? 'select' : 'input');
      if (input.tagName === 'SELECT') {
        const choices = kind === 'align' ? [['start','Sola / başlangıca'],['center','Ortala'],['end','Sağa / sona'],['justify','İki yana']] :
          [['normal','Normal'],['bold','Kalın'],['300','İnce'],['500','Orta'],['600','Yarı kalın'],['800','Çok kalın']];
        input.append(new Option('Mevcut tasarım',''), ...choices.map(([value,label]) => new Option(label,value)));
      } else {input.type = 'text'; input.placeholder = kind === 'color' ? '#42dcc4' : kind === 'opacity' ? '0–1' : 'Örn. 24px'; input.maxLength = 80;}
      input.value = selected.settings.styles[entry.key]?.[property] || '';
      input.addEventListener('input', () => {
        const value = input.value.trim();
        input.setCustomValidity(validStyle(property,value) ? '' : 'Geçerli bir renk veya boyut gir. Örnek: 24px, 2rem, 80%.');
        if (!input.checkValidity()) return;
        change(settings => {
          settings.styles[entry.key] ||= {};
          if (value) settings.styles[entry.key][property] = value; else delete settings.styles[entry.key][property];
          if (!Object.keys(settings.styles[entry.key]).length) delete settings.styles[entry.key];
        }, entry.key + '/style/' + property);
      });
      label.append(input); styles.append(label);
    }
  }
  function renderDestinations(entry) {
    destination.replaceChildren(new Option('Hedef alan seç',''));
    for (const target of index.entries.values()) if (editable(target) && canPlace(entry,target)) {
      destination.append(new Option(blockName(target),target.key));
    }
  }
  function renderOrder() {
    orderList.replaceChildren();
    byId('page-order-region').hidden = !choice;
    if (!choice) return;
    const order = siblings(choice);
    for (const entry of order) {
      const li = document.createElement('li'), button = document.createElement('button');
      button.type = 'button'; button.draggable = true; button.textContent = blockName(entry);
      if (entry === choice) button.setAttribute('aria-current','true');
      button.addEventListener('click', () => {select(entry); entry.element.scrollIntoView({block:'center',behavior:'instant'});});
      button.addEventListener('dragstart', event => {drag=entry; event.dataTransfer.setData('text/plain',entry.key);});
      button.addEventListener('dragend', clearDrag);
      li.addEventListener('dragover', event => {if (drag && drag !== entry) event.preventDefault();});
      li.addEventListener('drop', event => {event.preventDefault(); if (drag) place(drag,currentParent(entry),entry.key); clearDrag();});
      li.append(button); orderList.append(li);
    }
  }
  function place(entry, parent, before = null) {
    if (!editable(entry) || !editable(parent) || !canPlace(entry,parent)) {say('Bu öğe seçilen alanın içine taşınamaz. Başka bir alan seç.'); return;}
    const sourceParent = currentParent(entry);
    const order = [...parent.element.children].map(element => index.elements.get(element))
      .filter(item => item && item !== entry).map(item => item.key);
    const position = before ? order.indexOf(before) : -1;
    order.splice(position < 0 ? order.length : position, 0, entry.key);
    change(settings => {
      if (sourceParent !== parent) {
        settings.placements[entry.key] = {parent:parent.key,before:null};
        if (settings.order[sourceParent?.key]) settings.order[sourceParent.key] = settings.order[sourceParent.key].filter(key => key !== entry.key);
      }
      settings.order[parent.key] = order;
    });
    select(entry); renderElements(); entry.element.scrollIntoView({block:'center',behavior:'instant'});
  }
  function moveSelected(direction) {
    if (!choice) return;
    const order = siblings(choice), position = order.indexOf(choice), target = order[position + direction];
    if (!target) return;
    const after = direction > 0 ? order[position + 2]?.key || null : target.key;
    place(choice,currentParent(target),after);
  }
  function clearDrag() {
    drag?.element.removeAttribute('data-fa-dragging'); dropTarget?.element.removeAttribute('data-fa-drop');
    drag = null; dropTarget = null;
  }
  function annotate() {
    if (!index) return;
    index.doc.documentElement.classList.add('fa-edit-preview');
    index.doc.documentElement.classList.toggle('fa-browse-preview', !selecting);
    for (const entry of index.entries.values()) {
      const allowed = editable(entry);
      entry.element.toggleAttribute('data-fa-editable',allowed);
      if (entry.element !== index.root) entry.element.draggable = allowed && selecting;
    }
  }
  function attachEditing(doc) {
    previewController?.abort(); previewController = new AbortController();
    const options = {capture:true,signal:previewController.signal};
    const css = doc.createElement('link'); css.rel = 'stylesheet';
    css.href = new URL('./preview.css?v=full-editor-1',location.href).href;
    css.setAttribute('data-fa-editor-ui',''); doc.head.append(css);
    annotate();
    doc.addEventListener('click', event => {
      const link = event.target.closest?.('a[href]');
      if (!selecting) {
        if (link) {
          const url = new URL(link.getAttribute('href'),doc.baseURI);
          const next = pages.find(page => '/' + page.path === url.pathname);
          if (url.origin === location.origin && next && url.pathname !== doc.location.pathname) {event.preventDefault(); openPage(next);}
          else if (url.origin !== location.origin) {event.preventDefault(); say('Dış kaynakları açmak için Canlı sayfayı aç bağlantısını kullan.');}
        }
        return;
      }
      event.preventDefault(); event.stopPropagation();
      const target = event.target.closest?.('[data-fa-editable]');
      if (!target || pending) return;
      const details = target.closest('details'); if (details) details.open = true;
      select(index.elements.get(target));
    },options);
    doc.addEventListener('submit', event => {event.preventDefault(); event.stopPropagation();},options);
    doc.addEventListener('keydown', event => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {event.preventDefault(); historyStep(event.shiftKey?'redo':'undo');}
      if (event.key === 'Escape') clearSelection();
    },options);
    doc.addEventListener('dragstart', event => {
      if (!selecting || pending) return;
      const entry = index.elements.get(event.target.closest?.('[data-fa-editable]'));
      if (!entry || entry.element === index.root) return;
      event.stopPropagation(); drag = entry; entry.element.setAttribute('data-fa-dragging','');
      event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain',entry.key);
    },options);
    doc.addEventListener('dragover', event => {
      if (!drag) return;
      const target = index.elements.get(event.target.closest?.('[data-fa-editable]'));
      if (!target || target === drag || !canPlace(drag,currentParent(target))) return;
      dropTarget?.element.removeAttribute('data-fa-drop'); dropTarget = target;
      target.element.setAttribute('data-fa-drop',''); event.preventDefault();
    },options);
    doc.addEventListener('drop', event => {
      if (!drag || !dropTarget) return;
      event.preventDefault(); event.stopPropagation();
      const source = drag, target = dropTarget, box = target.element.getBoundingClientRect();
      const order = siblings(target), position = order.indexOf(target);
      const before = event.clientY > box.top + box.height/2 ? order[position+1]?.key || null : target.key;
      clearDrag(); place(source,currentParent(target),before);
    },options);
    doc.addEventListener('dragend', clearDrag,options);
  }
  function attachPreview() {
    if (!opened || !selected || index) return;
    const doc = frame.contentDocument;
    if (!doc || doc.readyState !== 'complete' || doc.location.pathname !== '/' + currentPage.path) return;
    index = indexLayout(doc);
    if (!index.root) {say('Sayfa önizlemesi açılamadı. Sayfayı yeniden seç.'); index=null; return;}
    watcher = watchLayout(doc,effectiveSettings,next => {
      const key = choice?.key; index = next; annotate(); renderElements(); renderDeleted();
      if (key && index.entries.has(key)) select(index.entries.get(key)); else clearSelection();
      controls();
    },index);
    attachEditing(doc); renderElements(); renderDeleted(); controls(); describe();
  }
  async function loadState(key, page) {
    if (drafts.has(key)) return drafts.get(key);
    const [draft,release] = await Promise.all([
      client.from('fa_panel_page_drafts').select('settings,revision').eq('page_path',key).maybeSingle().then(unwrap),
      client.from('fa_panel_published_pages').select('settings,revision').eq('page_path',key).maybeSingle().then(unwrap),
    ]);
    const settings = draft ? readLayout(draft.settings) : blankLayout();
    const state = {key,page,settings,revision:draft?.revision ?? null,published:release?.revision ?? null,
      releasedSettings:readLayout(release?.settings),saved:JSON.stringify(settings),dirty:false,history:[],future:[]};
    drafts.set(key,state); return state;
  }
  async function openPage(page, force = false) {
    if (pending || !opened || (!force && currentPage?.path === page.path && index)) return;
    const version = ++request;
    watcher?.stop(); watcher=null; previewController?.abort(); clearDrag(); clearSelection();
    index=null; selected=null; currentPage=page; controls(); renderList();
    byId('page-title').textContent=page.title; byId('page-live').href='/' + page.path;
    say('Sayfa ve kayıtlı düzenler açılıyor.');
    const url = new URL('/' + page.path,location.origin); url.searchParams.set('fa-panel-preview','1');
    frame.src=url.href;
    try {
      const states = await Promise.all([loadState(storagePage(page.path),page), loadState(SHARED_PAGE,{title:'Tüm sayfaların üst ve alt alanı'})]);
      if (version !== request) return;
      [pageState,sharedState]=states;
      selected=scope.value === 'shared' ? sharedState : pageState;
      attachPreview();
    } catch {
      if (version === request) say('Kayıtlı düzen açılamadı. Bağlantıyı kontrol edip sayfayı yeniden seç.');
    }
  }
  async function storePage(makePublic) {
    if (!selected || !index || pending || !properties.reportValidity()) return;
    const state=selected, version=request;
    if (new TextEncoder().encode(JSON.stringify(state.settings)).length > 230000) {say('Bu düzen tek taslağın boyut sınırını aşıyor. Bazı uzun metinleri kısaltıp tekrar dene.'); return;}
    pending=true; controls(); say(makePublic?'Düzen yayımlanıyor.':'Taslak kaydediliyor.');
    try {
      if (state.dirty) {
        const query=client.from('fa_panel_page_drafts'), patch={settings:state.settings};
        const result=state.revision === null
          ? await query.insert({...patch,page_path:state.key}).select('revision').single()
          : await query.update(patch).eq('page_path',state.key).eq('revision',state.revision).select('revision').maybeSingle();
        if (version !== request) return;
        if ((!result.error && !result.data) || result.error?.code === '23505') {say('Başka bir oturum taslağı değiştirdi. Değişikliklerin burada korunuyor; son sürümü almak için paneli yenile.'); return;}
        state.revision=unwrap(result).revision; state.dirty=false; state.saved=JSON.stringify(state.settings);
      }
      if (makePublic) {
        state.published=unwrap(await client.rpc('fa_panel_publish_page',{target_path:state.key,expected_revision:state.revision}));
        state.releasedSettings=clone(state.settings);
      }
      if (version === request) describe();
    } catch(error) {
      if (version !== request) return;
      if (error?.code === '40001') say('Başka bir oturum taslağı değiştirdi. Değişikliklerini kaybetmeden son sürümü kontrol et.');
      else if (makePublic && !state.dirty) say('Taslak kaydedildi; yayın tamamlanamadı. Yeniden Düzeni yayımla düğmesine bas.');
      else say('Taslak kaydedilemedi. Değişiklikler önizlemede duruyor; bağlantıyı kontrol edip yeniden dene.');
    } finally {if (version === request) {pending=false; controls();}}
  }

  frame.addEventListener('load',attachPreview);
  byId('page-search').addEventListener('input',renderList);
  byId('page-element-search').addEventListener('input',renderElements);
  byId('page-save').addEventListener('click',()=>storePage(false));
  byId('page-publish').addEventListener('click',()=>storePage(true));
  byId('page-undo').addEventListener('click',()=>historyStep('undo'));
  byId('page-redo').addEventListener('click',()=>historyStep('redo'));
  byId('page-up').addEventListener('click',()=>moveSelected(-1));
  byId('page-down').addEventListener('click',()=>moveSelected(1));
  byId('page-parent').addEventListener('click',()=>select(currentParent(choice)));
  byId('page-delete').addEventListener('click',()=>{if(choice) {change(settings=>{settings.hidden[choice.key]=true;}); refreshInspector(); renderElements();}});
  byId('page-restore').addEventListener('click',()=>{if(choice) {change(settings=>{settings.hidden[choice.key]=false;}); refreshInspector(); renderElements();}});
  byId('page-reset').addEventListener('click',()=>{
    change(settings=>{Object.assign(settings,blankLayout());}); clearSelection(); renderElements(); renderDeleted();
  });
  byId('page-place-first').addEventListener('click',()=>{
    const parent=index?.entries.get(destination.value);
    const first=[...(parent?.element.children || [])].map(element=>index.elements.get(element)).find(entry=>entry && entry !== choice);
    place(choice,parent,first?.key || null);
  });
  byId('page-place-last').addEventListener('click',()=>place(choice,index?.entries.get(destination.value)));
  destination.addEventListener('change',controls);
  properties.addEventListener('submit',event=>event.preventDefault());
  sectionSelect.addEventListener('change',()=>{
    const entry=index?.entries.get(sectionSelect.value);
    if (!entry) {clearSelection(); controls(); return;}
    select(entry); if (!entry.element.closest('[hidden]')) entry.element.scrollIntoView({block:'center',behavior:'instant'});
  });
  scope.addEventListener('change',()=>{
    if (!index || !pageState || !sharedState) return;
    selected=scope.value === 'shared'? sharedState:pageState; clearSelection();
    watcher.apply(); annotate(); renderElements(); renderDeleted(); controls(); describe();
  });
  byId('page-mode').addEventListener('click',()=>{
    selecting=!selecting; byId('page-mode').setAttribute('aria-pressed',String(selecting));
    byId('page-mode').textContent=selecting?'Seçerek düzenle':'Sayfayı kullan'; annotate();
  });
  byId('page-size').addEventListener('change',()=>{
    frame.parentElement.classList.toggle('phone',byId('page-size').value==='phone'); resizePreview();
  });
  for (const [id,direction] of [['page-scroll-up',-1],['page-scroll-down',1]]) byId(id).addEventListener('click',()=>{
    frame.contentWindow?.scrollBy({top:direction*frame.clientHeight*.7,behavior:'smooth'});
  });
  window.addEventListener('beforeunload',event=>{
    if (![...drafts.values()].some(state=>state.dirty)) return;
    event.preventDefault(); event.returnValue='';
  });
  return {
    async open() {
      opened=true;
      if (selected || loading) return;
      if (pages.length) return openPage(pages[0]);
      loading=true; const version=request;
      try {
        const response=await fetch('./pages.json',{cache:'no-store'});
        if (!response.ok) throw new Error('Page list unavailable');
        const catalog=await response.json(); if (request !== version) return;
        pages=catalog.filter(page=>isSitePage(page.path) && typeof page.title==='string');
        if (!pages.length) throw new Error('Page list empty');
        renderList(); await openPage(pages[0]);
      } catch {if (request === version) say('Sayfa listesi yüklenemedi. Paneli yenile.');}
      finally {loading=false;}
    },
    clear() {
      request++; opened=false; pending=false; loading=false; watcher?.stop(); watcher=null; previewController?.abort();
      drafts.clear(); selected=null; pageState=null; sharedState=null; currentPage=null; index=null;
      clearDrag(); clearSelection(); byId('page-search').value=''; byId('page-element-search').value='';
      frame.removeAttribute('src'); scope.value='page'; byId('page-title').textContent='Sayfalar';
      renderList(); renderDeleted(); controls();
    },
  };
}
