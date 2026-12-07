/* Progressive enhancement; content and navigation work without JavaScript. */
(()=>{'use strict';const root=document.documentElement;root.classList.add('js');const nav=document.querySelector('#site-navigation'),menu=document.querySelector('.menu-toggle');const closeMenu=()=>{nav?.classList.remove('menu-open');menu?.setAttribute('aria-expanded','false');};menu?.addEventListener('click',()=>{const open=menu.getAttribute('aria-expanded')!=='true';menu.setAttribute('aria-expanded',String(open));nav.classList.toggle('menu-open',open);});document.addEventListener('keydown',e=>{if(e.key==='Escape'){const open=menu?.getAttribute('aria-expanded')==='true';document.querySelectorAll('.nav-group[open]').forEach(d=>{d.open=false;d.querySelector('summary').focus();});if(open){closeMenu();menu.focus();}}});document.addEventListener('click',e=>{if(!e.target.closest('header')){closeMenu();document.querySelectorAll('.nav-group').forEach(d=>d.open=false);}});matchMedia('(min-width:801px)').addEventListener('change',closeMenu);const page=location.pathname.split('/').pop()||'index.html';document.querySelectorAll('nav a').forEach(a=>{if(a.getAttribute('href')===page)a.setAttribute('aria-current','page');});document.querySelectorAll('table').forEach(table=>{const scroller=document.createElement('div');scroller.className='table-scroll';scroller.tabIndex=0;scroller.setAttribute('role','region');scroller.setAttribute('aria-label','Yatay kaydırılabilir bilgi tablosu');table.before(scroller);scroller.append(table);});const top=document.createElement('button');top.type='button';top.className='to-top';top.textContent='↑';top.setAttribute('aria-label','Sayfanın başına dön');top.hidden=true;document.body.append(top);top.addEventListener('click',()=>{window.scrollTo({top:0,behavior:root.classList.contains('motion-paused')||matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});document.querySelector('.brand')?.focus({preventScroll:true});});addEventListener('scroll',()=>top.hidden=scrollY<600,{passive:true});})();

const mainNavigation = document.querySelector('#site-navigation');
if (mainNavigation) {
  const treatments = mainNavigation.querySelector(':scope > a[href="tedaviler.html"]');
  const library = mainNavigation.querySelector(':scope > a[href="ilaclar.html"]');
  const research = mainNavigation.querySelector('.nav-group .nav-dropdown');
  const community = mainNavigation.querySelector(':scope > a[href="topluluk.html"]');
  const resources = mainNavigation.querySelector(':scope > a[href="kaynaklar.html"]');

  function groupLinks(label, first, second) {
    if (!first || !second) return;
    const group = document.createElement('details');
    group.className = 'nav-group';
    const summary = document.createElement('summary');
    summary.textContent = label;
    const dropdown = document.createElement('div');
    dropdown.className = 'nav-dropdown';
    first.before(group);
    dropdown.append(first, second);
    group.append(summary, dropdown);
  }

  groupLinks('Tedaviler', treatments, library);
  groupLinks('Daha fazla', community, resources);
  mainNavigation.querySelector(':scope > a[href="index.html"]')?.remove();

  if (research) {
    const decisions = document.createElement('a');
    decisions.href = 'haberler.html?konu=regulatory';
    decisions.textContent = 'FDA, EMA ve TİTCK kararları';
    research.append(decisions);
  }
}

if (mainNavigation && !mainNavigation.querySelector('a[href="arama.html"]')) {
  const searchLink = document.createElement('a');
  searchLink.href = 'arama.html';
  searchLink.textContent = 'Sitede ara';
  if (location.pathname.endsWith('/arama.html')) searchLink.setAttribute('aria-current', 'page');
  mainNavigation.append(searchLink);
}

const themeColor = document.querySelector('meta[name="theme-color"]');
if (themeColor) themeColor.content = "#0b1730";

// Published visual edits are optional. A service outage leaves the static page usable.
window.addEventListener("load", () => {
  import("./page-layout.js?v=full-editor-1").then(module => module.showPublishedLayout()).catch(() => {});
}, { once: true });
