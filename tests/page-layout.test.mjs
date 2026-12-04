import {test} from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {applyLayout, blankLayout, canPlace, indexLayout, isSitePage, mergeLayouts,
  readLayout, storagePage, validStyle, watchLayout} from '../page-layout.js';

const fixture = () => new JSDOM(`<!doctype html><body><header><a href="index.html"><img src="logo.png" alt="FA Türkiye"></a><nav><a href="haberler.html">Haberler</a></nav></header>
<main><section id="one"><h1>İlk başlık</h1><p id="copy">Özgün metin <a href="https://example.org/">kaynak</a>.</p><form><label>Arama <input placeholder="Ara"></label><button>Ara</button></form><svg aria-hidden="true"><path fill="#42dcc4" d="M0 0"/><path stroke="#f5b7cf" d="M0 1"/></svg></section>
<section id="two"><h2>İkinci bölüm</h2><p>İkinci metin</p></section><p id="conditional" hidden>Sonuç yok</p></main>
<footer><p id="end">Alt alan</p></footer></body>`, {url:'https://fa-turkiye.github.io/index.html'});
const entry = (index,selector) => index.elements.get(index.doc.querySelector(selector));
const textField = item => item.fields.find(field=>field.label==='Metin');

test('header, footer, logos, form controls and decorative SVG can all be selected',()=>{
  const dom=fixture(), index=indexLayout(dom.window.document);
  for (const selector of ['body','header','footer','img','button','input','svg','label','h1']) assert.ok(entry(index,selector),selector);
  assert.ok(entry(index,'img').fields.some(field=>field.id.endsWith('/src')));
  assert.ok(entry(index,'input').fields.some(field=>field.label==='Alan ipucu'));
  assert.ok(entry(index,'svg').fields.some(field=>field.kind==='color'));
  assert.equal(index.entries.get('main').element.localName,'main');
  dom.window.close();
});

test('edited text stays plain text and unsafe addresses are ignored',()=>{
  const dom=fixture(), index=indexLayout(dom.window.document), settings=blankLayout();
  const field=textField(entry(index,'h1'));
  settings.fields[field.id]={base:field.base,value:'<img src=x onerror=alert(1)>'};
  const address=entry(index,'#copy a').fields.find(field=>field.id.endsWith('/href'));
  settings.fields[address.id]={base:address.base,value:'javascript:alert(1)'};
  applyLayout(index,settings);
  assert.equal(dom.window.document.querySelector('h1').textContent,'<img src=x onerror=alert(1)>');
  assert.equal(dom.window.document.querySelector('h1 img'),null);
  assert.equal(dom.window.document.querySelector('#copy a').href,'https://example.org/');
  applyLayout(index,blankLayout());
  assert.equal(dom.window.document.querySelector('h1').textContent,'İlk başlık');
  dom.window.close();
});

test('source updates take precedence over text changes based on an older source',()=>{
  const dom=fixture(), index=indexLayout(dom.window.document), settings=blankLayout();
  const field=textField(entry(index,'h1'));
  settings.fields[field.id]={base:'Eski bir kaynak metni',value:'Geçersiz eski düzeltme'};
  applyLayout(index,settings);
  assert.equal(dom.window.document.querySelector('h1').textContent,'İlk başlık');
  dom.window.close();
});

test('deletion and undo restore original content and do not alter script-controlled visibility',()=>{
  const dom=fixture(), index=indexLayout(dom.window.document), settings=blankLayout();
  const header=entry(index,'header'), svg=entry(index,'svg');
  settings.hidden[header.key]=true; settings.hidden[svg.key]=true;
  dom.window.document.querySelector('#conditional').hidden=false;
  applyLayout(index,settings);
  assert.ok(header.element.hidden);
  assert.ok(svg.element.hasAttribute('hidden'));
  assert.equal(dom.window.document.querySelector('#conditional').hidden,false);
  applyLayout(index,blankLayout());
  assert.equal(header.element.hidden,false); assert.equal(svg.element.hasAttribute('hidden'),false);
  assert.equal(dom.window.document.querySelector('#conditional').hidden,false);
  dom.window.close();
});

test('old sibling orders still work and undo restores source order',()=>{
  const dom=fixture(), index=indexLayout(dom.window.document), settings=readLayout({version:1,fields:{},order:{}});
  const first=entry(index,'#one'), second=entry(index,'#two');
  settings.order.main=[second.key,first.key];
  applyLayout(index,settings);
  assert.deepEqual([...dom.window.document.querySelector('main').children].map(node=>node.id),['two','one','conditional']);
  applyLayout(index,blankLayout());
  assert.deepEqual([...dom.window.document.querySelector('main').children].map(node=>node.id),['one','two','conditional']);
  dom.window.close();
});

test('cross-container moves preserve nodes, text and the ability to undo',()=>{
  const dom=fixture(), index=indexLayout(dom.window.document), settings=blankLayout();
  const paragraph=entry(index,'#copy'), footer=entry(index,'footer');
  const original=paragraph.element, link=original.querySelector('a');
  settings.placements[paragraph.key]={parent:footer.key,before:entry(index,'#end').key};
  applyLayout(index,settings);
  assert.equal(original.parentElement,footer.element); assert.equal(original.querySelector('a'),link);
  assert.equal(footer.element.firstElementChild,original);
  applyLayout(index,blankLayout());
  assert.equal(original.parentElement.id,'one'); assert.equal(original.querySelector('a'),link);
  assert.equal(canPlace(footer,paragraph),false);
  assert.equal(canPlace(entry(index,'body'),footer),false);
  dom.window.close();
});

test('conflicting cyclic placements cannot create an invalid DOM tree',()=>{
  const dom=fixture(), index=indexLayout(dom.window.document), settings=blankLayout();
  const one=entry(index,'#one'), two=entry(index,'#two');
  settings.placements[one.key]={parent:two.key}; settings.placements[two.key]={parent:one.key};
  assert.doesNotThrow(()=>applyLayout(index,settings));
  assert.ok(dom.window.document.querySelector('main').contains(one.element));
  assert.ok(dom.window.document.querySelector('main').contains(two.element));
  dom.window.close();
});

test('styles and SVG colours are reversible; URL-bearing and unknown CSS is rejected',()=>{
  const dom=fixture(), index=indexLayout(dom.window.document), settings=blankLayout();
  const paragraph=entry(index,'#copy'), svg=entry(index,'svg'), color=svg.fields.find(field=>field.kind==='color');
  settings.styles[paragraph.key]={'font-size':'24px','margin-top':'18px','background-image':'url(https://example.org/track)'};
  settings.fields[color.id]={base:color.base,value:'#ffffff'};
  applyLayout(index,settings);
  assert.equal(paragraph.element.style.fontSize,'24px');
  assert.equal(paragraph.element.style.backgroundImage,'');
  assert.equal(svg.element.querySelector('path').getAttribute('fill'),'#ffffff');
  assert.equal(validStyle('color','url(https://example.org/)'),false);
  assert.equal(validStyle('position','fixed'),false);
  applyLayout(index,blankLayout());
  assert.equal(paragraph.element.style.fontSize,'');
  assert.equal(svg.element.querySelector('path').getAttribute('fill'),'#42dcc4');
  dom.window.close();
});

test('shared edits only affect header/footer; a page override wins',()=>{
  const global=blankLayout(), local=blankLayout();
  global.hidden.header=true; global.hidden.main=true;
  global.styles.footer={'color':'#ffffff'};
  global.placements['header/logo']={parent:'main'};
  local.hidden.header=false;
  const result=mergeLayouts(global,local);
  assert.equal(result.hidden.header,false); assert.equal(result.hidden.main,undefined);
  assert.deepEqual(result.styles.footer,{'color':'#ffffff'});
  assert.equal(global.hidden.header,true);
  assert.equal(result.placements['header/logo'],undefined);
});

test('nested pages use compatible, distinct storage keys without permitting arbitrary paths',()=>{
  assert.equal(storagePage('index.html'),'index.html');
  for (const path of ['merkezler/it-1.html','merkezler/it-2.html']) {
    assert.ok(isSitePage(path)); assert.match(storagePage(path),/^[a-z0-9][a-z0-9-]*\.html$/);
  }
  assert.notEqual(storagePage('merkezler/it-1.html'),storagePage('merkezler/it-2.html'));
  for (const path of ['../index.html','panel/index.html','https://evil.test/x.html','merkezler//it-1.html','%2e%2e/x.html','index.html?x=1']) assert.equal(isSitePage(path),false,path);
});

test('dynamic nodes retain their original fields after leaving and returning to the DOM',()=>{
  const dom=fixture(), first=indexLayout(dom.window.document), settings=blankLayout();
  const heading=entry(first,'h1'), field=textField(heading);
  settings.fields[field.id]={base:field.base,value:'Editörün başlığı'};
  applyLayout(first,settings);
  const element=heading.element, parent=element.parentElement; element.remove();
  const second=indexLayout(dom.window.document,first);
  parent.append(element);
  const third=indexLayout(dom.window.document,second);
  applyLayout(third,blankLayout());
  assert.equal(element.textContent,'İlk başlık');
  dom.window.close();
});

test('newly rendered content receives saved changes without an observer loop',async()=>{
  const dom=fixture(), index=indexLayout(dom.window.document), settings=blankLayout();
  const field=textField(entry(index,'#two h2'));
  settings.fields[field.id]={base:field.base,value:'Yenilenen başlık'};
  let refreshes=0;
  const watcher=watchLayout(dom.window.document,()=>settings,()=>refreshes++,index);
  dom.window.document.querySelector('#two').innerHTML='<h2>İkinci bölüm</h2><p>Yeni içerik</p>';
  await new Promise(resolve=>setTimeout(resolve,260));
  assert.equal(dom.window.document.querySelector('#two h2').textContent,'Yenilenen başlık');
  assert.equal(refreshes,1);
  watcher.stop(); dom.window.close();
});

test('cleared text remains editable and reversible after a dynamic refresh',()=>{
  const dom=fixture(), first=indexLayout(dom.window.document), settings=blankLayout();
  const field=textField(entry(first,'h1'));
  settings.fields[field.id]={base:field.base,value:''};
  applyLayout(first,settings);
  const second=indexLayout(dom.window.document,first);
  assert.ok(second.fields.has(field.id));
  applyLayout(second,blankLayout());
  assert.equal(dom.window.document.querySelector('h1').textContent,'İlk başlık');
  dom.window.close();
});

test('final sibling order stays exact after multiple moves and cross-container placements',()=>{
  const dom=fixture(), index=indexLayout(dom.window.document), settings=blankLayout();
  const one=entry(index,'#one'),two=entry(index,'#two'),conditional=entry(index,'#conditional');
  settings.placements[two.key]={parent:'main',before:one.key};
  settings.placements[conditional.key]={parent:'main',before:two.key};
  settings.order.main=[conditional.key,one.key,two.key];
  applyLayout(index,settings);
  assert.deepEqual([...dom.window.document.querySelector('main').children].map(node=>node.id),['conditional','one','two']);
  settings.placements[one.key]={parent:'footer',before:null};
  settings.order.main=[conditional.key,two.key];
  settings.order.footer=[one.key,entry(index,'#end').key];
  applyLayout(index,settings);
  assert.equal(dom.window.document.querySelector('footer').firstElementChild.id,'one');
  applyLayout(index,blankLayout());
  assert.deepEqual([...dom.window.document.querySelector('main').children].map(node=>node.id),['one','two','conditional']);
  dom.window.close();
});
