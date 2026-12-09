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
  const guide = mainNavigation.querySelector(':scope > a[href="fa-hakkinda.html"]');
  const centers = mainNavigation.querySelector(':scope > a[href="merkezler.html"]');
  if (guide) guide.textContent = 'FA Rehberi';
  if (centers) centers.textContent = 'Merkezler';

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

if (/^ilac-[^/]+\.html$/.test(location.pathname.split('/').pop())) {
  const article = document.querySelector('.long-article');
  const contents = article?.querySelector(':scope > .article-toc');
  if (contents && article.querySelector(':scope > .article-heading')) {
    const grid = document.createElement('div');
    grid.className = 'dossier-layout';
    const reading = document.createElement('div');
    reading.className = 'dossier-reading';
    const heading = article.querySelector(':scope > .article-heading');
    heading.after(grid);
    while (grid.nextSibling) reading.append(grid.nextSibling);
    grid.append(contents, reading);

    const links = contents.querySelector('ol');
    for (const [id, label] of [['son-gelismeler', 'Son gelişmeler'], ['kaynaklar', 'Kaynaklar']]) {
      if (!article.querySelector('#' + id) || links.querySelector('a[href="#' + id + '"]')) continue;
      const item = document.createElement('li');
      const link = document.createElement('a');
      link.href = '#' + id;
      link.textContent = label;
      item.append(link);
      if (id === 'son-gelismeler') links.prepend(item);
      else links.append(item);
    }

    const wide = matchMedia('(min-width: 1024px)');
    for (const nav of article.querySelectorAll('.article-toc')) {
      const title = nav.querySelector('h2');
      if (!title) continue;
      const disclosure = document.createElement('details');
      const summary = document.createElement('summary');
      summary.textContent = nav === contents ? 'Bu sayfada' : title.textContent;
      title.replaceWith(summary);
      disclosure.append(...nav.childNodes);
      nav.append(disclosure);
      disclosure.open = wide.matches;
      wide.addEventListener('change', event => { disclosure.open = event.matches; });
    }
  }
}

const themeColor = document.querySelector('meta[name="theme-color"]');
if (themeColor) themeColor.content = "#0b1730";

// Published visual edits are optional. A service outage leaves the static page usable.
window.addEventListener("load", () => {
  import("./page-layout.js?v=full-editor-1").then(module => module.showPublishedLayout()).catch(() => {});
}, { once: true });

// Keep the calendar's current group aligned with the reading position.
const calendarMonths = [...document.querySelectorAll("#takvim .calendar-month")];
if (calendarMonths.length) {
  let currentMonth;
  let timelineFrame = 0;
  function refreshTimeline() {
    timelineFrame = 0;
    const readingLine = window.innerHeight * .35;
    let active;
    for (const month of calendarMonths) {
      const bounds = month.getBoundingClientRect();
      if (bounds.top <= readingLine && bounds.bottom > readingLine) active = month;
      const progress = Math.max(0, Math.min(1, (readingLine - bounds.top) / Math.max(1, bounds.height)));
      month.style.setProperty("--reading-progress", progress);
    }
    if (active === currentMonth) return;
    currentMonth?.removeAttribute("aria-current");
    active?.setAttribute("aria-current", "true");
    currentMonth = active;
  }
  function scheduleTimeline() {
    if (!timelineFrame) timelineFrame = requestAnimationFrame(refreshTimeline);
  }
  addEventListener("scroll", scheduleTimeline, { passive: true });
  addEventListener("resize", scheduleTimeline);
  scheduleTimeline();
}

const readerMotion = matchMedia("(prefers-reduced-motion: reduce)");
const milestones = document.querySelectorAll(".milestone-event");
if (milestones.length) {
  const timelineObserver = new IntersectionObserver(entries => {
    for (const {target, isIntersecting} of entries) {
      if (!isIntersecting) continue;
      if (!readerMotion.matches) target.animate?.(
        [{opacity:.65,transform:"translateY(6px)"},{opacity:1,transform:"none"}],
        {duration:230,easing:"ease-out"}
      );
      timelineObserver.unobserve(target);
    }
  }, {threshold:.15});
  for (const event of milestones) {
    const date = event.querySelector("time");
    const title = event.querySelector("h3,h4");
    if (!date || !title) continue;
    const disclosure = document.createElement("details");
    disclosure.className = "milestone-disclosure";
    disclosure.open = !event.closest(".milestone-history");
    const summary = document.createElement("summary");
    const label = document.createElement("span");
    label.textContent = title.textContent;
    summary.append(date,label);
    const content = document.createElement("div");
    content.append(...event.childNodes);
    disclosure.append(summary,content);
    event.append(disclosure);
    timelineObserver.observe(event);
  }
}

document.addEventListener("click", event => {
  const link = event.target.closest('.reader-impact a[href^="#"]');
  if (!link || readerMotion.matches) return;
  document.getElementById(link.hash.slice(1))?.querySelector("h2,h3")?.animate?.(
    [{backgroundColor:"var(--soft)"},{backgroundColor:"transparent"}],
    {duration:950,easing:"ease-out"}
  );
});

function playResearchOpening() {
  const hero = document.querySelector(".research-hero");
  const origin = hero?.querySelector(".helix-art");
  const links = [...(hero?.querySelectorAll(".hero-destinations a") ?? [])];
  if (!origin || !links.length || readerMotion.matches || !window.gsap) return;
  try {
    if (sessionStorage.getItem("fa-research-opening")) return;
    sessionStorage.setItem("fa-research-opening","1");
  } catch {}
  const frame = hero.getBoundingClientRect();
  const from = origin.getBoundingClientRect();
  const dots = [];
  const timeline = gsap.timeline({onComplete:() => dots.forEach(dot => dot.remove())});
  links.forEach((link,index) => {
    const to = link.getBoundingClientRect();
    const dot = document.createElement("span");
    dot.className = "research-opening-dot";
    dot.setAttribute("aria-hidden","true");
    dots.push(dot);
    hero.append(dot);
    gsap.set(dot,{x:from.left+from.width/2-frame.left,y:from.top+from.height/2-frame.top,opacity:0});
    timeline.to(dot,{opacity:1,duration:.13},index*.1)
      .to(dot,{x:to.left+to.width/2-frame.left,y:to.top+to.height/2-frame.top,
               duration:.5,ease:"power2.inOut"},.11+index*.1)
      .to(dot,{opacity:0,duration:.14},.58+index*.1)
      .fromTo(link,{boxShadow:"inset 0 0 0 1px #65dbc6"},
                   {boxShadow:"inset 0 0 0 1px transparent",duration:.3,clearProps:"boxShadow"},.56+index*.1);
  });
  readerMotion.addEventListener("change", () => {
    if (readerMotion.matches) timeline.progress(1).kill();
  });
}
if (document.querySelector(".research-hero")) requestAnimationFrame(playResearchOpening);
