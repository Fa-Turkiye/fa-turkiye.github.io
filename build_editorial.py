"""Build accessible, static Turkish research dossiers from editorial JSON."""
import json, re, html, math
from pathlib import Path
from datetime import date
from study_centers import StudyCenters, center_id
from trial_finder import build as build_trial_finder
from site_metadata import build as build_site_metadata

ROOT = Path(__file__).resolve().parent
study_centers = StudyCenters(ROOT)
profiles = json.loads((ROOT / 'editorial-content.json').read_text())
news = json.loads((ROOT / 'editorial-news.json').read_text())
milestones = json.loads((ROOT / 'editorial-milestones.json').read_text())
expansion = json.loads((ROOT / 'editorial-expansion.json').read_text())
for key, sections in expansion.items():
    profiles[key]['sections'].extend(sections)
profiles['skyclarys']['sources'].append(['FDA: kontrollü çalışma ve uzun dönem değerlendirmesi', 'https://www.fda.gov/drugs/news-events-human-drugs/fda-approves-first-treatment-friedreichs-ataxia'])
profiles['nomlabofusp']['sources'].append(['Hakemli mekanizma araştırması, The AAPS Journal (2025)', 'https://link.springer.com/article/10.1208/s12248-025-01054-5'])
profiles['gv101']['sources'].append(['Hakemli ROCK1/ROCK2 araştırması: PubMed kaydı', 'https://pubmed.ncbi.nlm.nih.gov/40404357/'])
profiles['vatiquinone']['sources'].append(['PTC: 2026 üçüncü çeyrek geliştirme güncellemesi', 'https://ir.ptcbio.com/news-releases/news-release-details/ptc-therapeutics-provides-corporate-update-and-reports-third-4'])
news_extensions = {'vatiquinone-prove':[2,3], 'sgt212-avrupa':[3,4], 'lx2006-mds':[0,2], 'nbib223-facet':[0,2], 'dt216p2-takvim':[0,4], 'brave-alim':[0,2], 'ppl001-uretim':[0,3], 'nomlabofusp-bla':[0,3], 'dt216p2-ilk-veri':[1,2]}
for item in news:
    if item['id'] in news_extensions:
        item['sections'].extend(expansion[item['drug']][i] for i in news_extensions[item['id']])
esc = html.escape
base = (ROOT / 'ilaclar.html').read_text()
header = re.search(r'<header>.*?</header>', base, re.S).group()
header = header.replace(' aria-current="page"', '')
names = {'skyclarys':'Omaveloxolone · Skyclarys','vatiquinone':'Vatiquinone · PROVE-FA','nomlabofusp':'Nomlabofusp · FORWARD-FA','dt216p2':'DT-216P2 · RESTORE-FA','lx2006':'LX2006 · SUNRISE-FA 2','sgt212':'SGT-212 · FALCON','gv101':'GV101 · ROCK2 inhibitörü','ppl001':'PPL-001 · gen düzenlenmiş hücre tedavisi','nbib223':'NBIB-223 · FACET','brave':'Omaveloxolone · BRAVE','jive':'Nomlabofusp · JIVE/OLE','ati105':'ATI-105'}
sponsors = {'skyclarys':'Biogen','vatiquinone':'PTC Therapeutics','nomlabofusp':'Larimar Therapeutics','dt216p2':'Design Therapeutics','lx2006':'Lexeo Therapeutics','sgt212':'Solid Biosciences','gv101':'Graviton BioScience','ppl001':'Papillon Therapeutics','nbib223':'Neurocrine Biosciences / Voyager Therapeutics','brave':'Biogen','jive':'Larimar Therapeutics','ati105':'Adjuvia Therapeutics'}
news_categories = {'regulatory': 'Ruhsat ve düzenleyici süreç', 'clinical': 'Klinik araştırma', 'preclinical': 'Laboratuvar ve hayvan çalışması', 'publication': 'Bilimsel yayın', 'development': 'Geliştirme haberi', 'assessment': 'Kanıt ve erişim değerlendirmesi'}
if any(n.get('category') not in news_categories for n in news):
    raise ValueError('Her haberin doğrulanmış bir konu kategorisi olmalı')

def story_drugs(item):
    return ([item['drug']] if item.get('drug') else []) + item.get('related_drugs', [])

def page(title, body, filename, description, active='ilaclar.html'):
    nav = header.replace(f'href="{active}"', f'href="{active}" aria-current="page"')
    glossary = '<script src="terimler.js" defer></script>' if filename.startswith(('ilac-', 'haber-')) or filename == 'gv101.html' else ''
    return f'''<!doctype html>
<html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{esc(title)} · FA Türkiye</title><meta name="description" content="{esc(description)}">
<link rel="canonical" href="https://fa-turkiye.github.io/{filename}">
<link rel="stylesheet" href="style.css?v=palette-2"><link rel="stylesheet" href="articles.css?v=palette-2">
<link rel="icon" type="image/png" href="fa-turkiye-logo.png"><script src="script.js?v=palette-2" defer></script><meta name="theme-color" content="#0b1730">{glossary}</head><body><a class="skip-link" href="#main-content">İçeriğe geç</a>{nav}
<main class="wrap editorial-main" id="main-content" tabindex="-1">{body}</main><footer><div class="wrap">FA Türkiye · Haber Merkezi. Kaynaklara dayalı bağımsız bilgilendirme. Tedavi ve katılım kararları hekim ve çalışma ekibiyle değerlendirilir.</div></footer></body></html>'''

months = ('Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık')

def date_label(day):
    return f'{day.day} {months[day.month - 1]} {day.year}'

def source_anchor(source):
    label, url = source
    return f'<a href="{esc(url)}">{esc(label)}</a>'

def milestone_event(item, heading):
    day = date.fromisoformat(item['date'])
    stamp = date_label(day)
    article = f' <a href="haber-{esc(item["article"])}.html">Ayrıntılı haber</a>' if item.get('article') else ''
    return f'''<div class="milestone-event"><p class="milestone-meta"><time datetime="{day.isoformat()}">{stamp}</time> <span>{esc(item['kind'])}</span></p>
<{heading}>{esc(item['title'])}</{heading}><p>{esc(item['summary'])}</p>
<p class="milestone-links">{source_anchor(item['source'])}{article}</p></div>'''

def treatment_updates(key):
    item = milestones[key]
    events = list(item['events'])
    linked = {event.get('article') for event in events}
    for story in news:
        if key not in story_drugs(story) or not story.get('primary_source') or story['id'] in linked:
            continue
        events.append({'date': story['iso'], 'kind': news_categories[story['category']],
                       'title': story['title'], 'summary': story['summary'],
                       'source': story['primary_source'], 'article': story['id']})
    events.sort(key=lambda event: event['date'], reverse=True)
    older = ''.join(f'<li>{milestone_event(event, "h4")}</li>' for event in events[1:])
    timeline = f'<details class="milestone-history"><summary>Önceki gelişmeler ({len(events) - 1})</summary><ol>{older}</ol></details>' if older else ''
    expected = ''.join(f'<li><strong>{esc(event["window"])}</strong><p>{esc(event["title"])}</p>{source_anchor(event["source"])}</li>' for event in item.get('expected', []))
    planned = f'<div class="milestone-planned"><h3>Beklenen duyurular ve sunumlar</h3><p>Kaynakların açıkladığı planlar ve tahminler.</p><ul>{expected}</ul></div>' if expected else ''
    return f'''<section class="milestone-panel" id="son-gelismeler" aria-labelledby="milestone-title">
<h2 id="milestone-title">Bu tedavide ne değişti?</h2><p class="dossier-status"><strong>Güncel durum:</strong> {esc(profiles[key]["status"])}</p><p class="milestone-label">Son açıklanan gelişme</p>
{milestone_event(events[0], 'h3')}{timeline}{planned}</section>'''

def article_body(title, status, sections, sources, category, back, sponsor=None, extra='', lead=None, studies='', checked_on='2026-11-01', checked_label='1 Kasım 2026', updates='', quick=''):
    count = sum(len(p.split()) for _, p in sections)
    lead_text = lead or '. '.join(sections[0][1].split('. ')[:2]).rstrip('.') + '.'
    toc = ''.join(f'<li><a href="#bolum-{i}">{esc(t)}</a></li>' for i,(t,_) in enumerate(sections,1))
    if studies:
        toc = '<li><a href="#arastirma-merkezleri">Resmî kaynaklar ve iletişim</a></li>' + toc
    paragraphs = ''.join(f'<section id="bolum-{i}" class="article-section"><h2>{esc(t)}</h2><p>{esc(p)}</p></section>' for i,(t,p) in enumerate(sections,1))
    src = ''.join(f'<li><a href="{esc(u)}" target="_blank" rel="noopener">{esc(t)}</a></li>' for t,u in sources)
    return f'''<p class="breadcrumb"><a href="{back}">← {category}</a></p><article class="long-article">
<div class="article-heading"><span class="badge">{esc(status)}</span><h1>{esc(title)}</h1>
<p class="article-meta">Son kaynak kontrolü: <time datetime="{esc(checked_on)}">{esc(checked_label)}</time> · Yaklaşık {max(2,math.ceil(count/160))} dakika okuma</p>
{f'<p class="article-meta">Geliştirici: {esc(sponsor)}</p>' if sponsor else ''}<p class="article-lead">{esc(lead_text)}</p></div>
{quick}{updates}<nav class="article-toc" aria-label="Yazı içindekiler"><h2>Bu yazıda</h2><ol>{toc}</ol></nav>
<div class="article-prose">{paragraphs}{studies}{extra}<section id="kaynaklar" class="article-section article-sources"><h2>Kaynaklar ve doğrulama</h2><ol>{src}</ol><p class="article-meta">Özgün Türkçe açıklama ve değerlendirme. Şirket hedefleri, açıklanmış bulgular ve henüz doğrulanmayan noktalar metinde ayrılmıştır. Kaynak tarihleri ve merkezlerin alım durumları farklı olabilir.</p></section></div>
<p class="article-end"><a href="{back}">← {category} sayfasına dön</a></p></article>'''

for key, item in profiles.items():
    filename = f'ilac-{key}.html'
    related = [n for n in news if n.get('drug') == key]
    more = '<aside class="article-related"><h2>İlgili ayrıntılı haberler</h2><ul>'+''.join(f'<li><a href="haber-{n["id"]}.html">{esc(n["title"])}</a></li>' for n in related)+'</ul></aside>' if related else ''
    if key=='skyclarys': more += '<p><a href="ilac-brave.html#arastirma-merkezleri">BRAVE çocuk çalışması ve merkezleri →</a></p>'
    if key=='brave': more += '<p><a href="ilac-skyclarys.html">Omaveloxolone’un ana ilaç dosyasını da okuyun →</a></p>'
    if key=='jive': more += '<p><a href="ilac-nomlabofusp.html">Nomlabofusp ana ilaç dosyasını da okuyun →</a></p>'
    quick = ''
    if key == 'nbib223':
        quick = '''<section class="article-section" id="kisa-ozet" aria-labelledby="kisa-ozet-baslik">
<h2 id="kisa-ozet-baslik">Kısaca</h2><ul>
<li><strong>Neyi hedefliyor?</strong> Beyin ve kalp gibi dokulara işlevsel bir FXN gen kopyası ulaştırmayı hedefler.</li>
<li><strong>Hangi aşamada?</strong> FACET Faz I/II çalışması başlatıldı; FARA 21 Aralık 2026'da Tampa merkezini aktif alımda gösteriyor.</li>
<li><strong>Bugüne kadar ne biliyoruz?</strong> Protokol 24 kişilik planı açıklıyor; insanlarda güvenlilik veya etkinlik sonucu henüz yayımlanmadı.</li>
</ul><p><a href="#kaynaklar">Kaynakları incele ↓</a></p></section>'''
    review = item.get('source_review', {})
    path = ROOT / filename
    if path.exists():
        existing = path.read_text(encoding='utf-8')
        # Curated dossiers include extra study sections and safety context. Only
        # refresh their sourced timeline, leaving that editorial content intact.
        if key not in ('brave', 'jive'):
            pattern = r'<section class="milestone-panel" id="son-gelismeler".*?</section>'
            if len(re.findall(pattern, existing, flags=re.S)) != 1:
                raise ValueError(f'{filename}: gelişme çizelgesi bulunamadı')
            existing = re.sub(pattern, lambda _: treatment_updates(key), existing, count=1, flags=re.S)
            if key == 'lx2006':
                centers_pattern = r'<section id="arastirma-merkezleri" class="article-section study-centers".*?</section>'
                if len(re.findall(centers_pattern, existing, flags=re.S)) != 1:
                    raise ValueError('ilac-lx2006.html: araştırma merkezleri bölümü bulunamadı')
                existing = re.sub(centers_pattern, lambda _: study_centers.dossier(key), existing, count=1, flags=re.S)
            if key == 'nbib223':
                badge_pattern = r'(<div class="article-heading"><span class="badge">).*?(</span><h1>)'
                existing = re.sub(badge_pattern, lambda match: match.group(1) + esc(item['status']) + match.group(2), existing, count=1, flags=re.S)
                review_pattern = r'(Son kaynak kontrolü: <time datetime=").*?(</time>)'
                existing = re.sub(review_pattern, lambda match: match.group(1) + esc(review.get('checked_on', '')) + '">' + esc(review.get('checked_label', '')) + match.group(2), existing, count=1, flags=re.S)
                quick_pattern = r'<section class="article-section" id="kisa-ozet".*?</section>'
                if len(re.findall(quick_pattern, existing, flags=re.S)) != 1:
                    raise ValueError('ilac-nbib223.html: kısa özet bölümü bulunamadı')
                existing = re.sub(quick_pattern, lambda _: quick, existing, count=1, flags=re.S)
                for index, (_, paragraph) in enumerate(item['sections'][:6], 1):
                    section_pattern = rf'(<section id="bolum-{index}" class="article-section"><h2>.*?</h2><p>).*?(</p></section>)'
                    if len(re.findall(section_pattern, existing, flags=re.S)) != 1:
                        raise ValueError(f'ilac-nbib223.html: bolum-{index} bulunamadı')
                    existing = re.sub(section_pattern, lambda match, text=paragraph: match.group(1) + esc(text) + match.group(2), existing, count=1, flags=re.S)
                centers_pattern = r'<section id="arastirma-merkezleri" class="article-section study-centers".*?</section>'
                if len(re.findall(centers_pattern, existing, flags=re.S)) != 1:
                    raise ValueError('ilac-nbib223.html: araştırma merkezleri bölümü bulunamadı')
                existing = re.sub(centers_pattern, lambda _: study_centers.dossier(key), existing, count=1, flags=re.S)
            if key == 'vatiquinone':
                old_review = '<time datetime="2026-11-01">1 Kasım 2026</time>'
                existing = existing.replace(old_review, '<time datetime="2026-12-02">2 Aralık 2026</time>', 1)
                regulatory_pattern = r'(<section id="bolum-3" class="article-section"><h2>Düzenleyici süreç nerede\?</h2><p>).*?(</p></section>)'
                if len(re.findall(regulatory_pattern, existing, flags=re.S)) != 1:
                    raise ValueError('ilac-vatiquinone.html: düzenleyici süreç bölümü bulunamadı')
                existing = re.sub(regulatory_pattern, lambda match: match.group(1) + esc(item['sections'][2][1]) + match.group(2), existing, count=1, flags=re.S)
                fda_source = source_anchor(item['sources'][0])
                if item['sources'][0][1] not in existing:
                    source_list = '<section id="kaynaklar" class="article-section article-sources"><h2>Kaynaklar ve doğrulama</h2><ol>'
                    if source_list not in existing:
                        raise ValueError('ilac-vatiquinone.html: kaynak listesi bulunamadı')
                    existing = existing.replace(source_list, source_list + f'<li>{fda_source}</li>', 1)
        path.write_text(existing, encoding='utf-8')
        continue
    body = article_body(item['title'],item['status'],item['sections'],item['sources'],'İlaç kütüphanesi','ilaclar.html',sponsors[key],more,studies=study_centers.dossier(key), updates=treatment_updates(key), quick=quick, **review)
    path.write_text(page(item['title'],body,filename,item['sections'][0][1]), encoding='utf-8')

treatment_groups = {
    'gene': 'Gen temelli tedaviler',
    'frataxin': 'Frataxin düzeyini hedefleyen tedaviler',
    'other': 'Diğer yaklaşımlar',
}
card_details = {
    'skyclarys': ('other', 'Ruhsatlı tedavi'),
    'vatiquinone': ('other', 'Faz III · PROVE-FA'),
    'nomlabofusp': ('frataxin', 'Faz III · FORWARD-FA'),
    'dt216p2': ('frataxin', 'Faz I/II · RESTORE-FA'),
    'lx2006': ('gene', 'Faz II · SUNRISE-FA 2'),
    'sgt212': ('gene', 'Faz 1b · FALCON'),
    'gv101': ('other', 'Faz IIa'),
    'ppl001': ('gene', 'Klinik öncesi'),
    'nbib223': ('gene', 'Faz I/II · FACET; Tampa’da alım açık'),
    'brave': ('other', 'Faz III · BRAVE'),
    'jive': ('frataxin', 'Faz II · Açık etiketli takip'),
    'ati105': ('other', 'Faz I · Sağlıklı gönüllüler'),
}

def treatment_card(key, item):
    group, phase = card_details[key]
    review = item.get('source_review', {})
    checked_on = review.get('checked_on', '2026-11-01')
    checked_label = review.get('checked_label', '1 Kasım 2026')
    research = 'false' if key == 'skyclarys' else 'true'
    comparison = milestones[key]
    return f'''<article class="card dossier-card treatment-card" data-treatment-group="{group}" data-research="{research}" data-phase="{esc(phase)}" data-target="{esc(comparison["target"])}" data-results="{esc(comparison["results"])}" data-source="{esc(comparison["source"][1])}">
<span class="badge">{esc(treatment_groups[group])}</span>
<h2><a href="ilac-{key}.html">{esc(names[key])}</a></h2>
<dl><div><dt>Aşama</dt><dd>{esc(phase)}</dd></div><div><dt>Geliştirici</dt><dd>{esc(sponsors[key])}</dd></div>
<div><dt>Kaynak kontrolü</dt><dd><time datetime="{esc(checked_on)}">{esc(checked_label)}</time></dd></div></dl>
<p>{esc(item['sections'][0][1].split('. ')[0])}.</p>
<a class="textlink" href="ilac-{key}.html" aria-label="{esc(names[key])} dosyasını oku">Dosyayı oku</a>
<label class="compare-choice" hidden><input type="checkbox" value="{key}"> {esc(names[key])} karşılaştırmaya ekle</label></article>'''

cards = ''.join(treatment_card(key, item) for key, item in profiles.items())
intro = '''<div class="editorial-intro treatment-intro"><h1>FA tedavi dosyaları</h1><p>Ruhsatlı tedaviyi ve araştırılan adayları inceleyin. Her dosyada tedavinin amacı, bilinen bulgular, resmî kaynaklar ve yayımlanan çalışma iletişimi bulunur.</p></div>'''
group_options = ''.join(f'<option value="{key}">{esc(label)}</option>' for key, label in treatment_groups.items())
filters = f'''<section class="treatment-browse" id="arastirilan" aria-labelledby="treatment-browse-title">
<h2 id="treatment-browse-title">Tedavileri incele</h2>
<form class="treatment-filters" id="treatment-filters" hidden>
<label for="treatment-group">Araştırma yaklaşımı<select id="treatment-group"><option value="">Tüm yaklaşımlar</option>{group_options}</select></label>
<label for="treatment-scope">Tedavi durumu<select id="treatment-scope"><option value="">Tüm dosyalar</option><option value="arastirma">Araştırılan tedaviler</option><option value="ruhsatli">Ruhsatlı tedavi</option></select></label>
</form><p class="article-meta" id="treatment-result" role="status" aria-atomic="true" hidden></p>
<aside class="compare-toolbar" id="compare-toolbar" aria-labelledby="compare-title" hidden>
<h3 id="compare-title">Tedavileri yan yana incele</h3><p>Kartlardan 2 veya 3 dosya seçin. Her çalışmanın sonuçları kendi araştırma tasarımı içinde değerlendirilir.</p>
<div><button class="btn" id="compare-show" type="button" disabled>Karşılaştırmayı göster</button> <button class="compare-clear" id="compare-clear" type="button">Seçimi temizle</button></div>
<p class="article-meta" id="compare-status" role="status" aria-atomic="true"></p>
</aside><div class="dossier-grid">{cards}</div>
<dialog class="compare-dialog" id="compare-dialog" aria-labelledby="compare-dialog-title">
<div class="compare-dialog-head"><h2 id="compare-dialog-title">Tedavi dosyaları karşılaştırması</h2><form method="dialog"><button type="submit" autofocus>Kapat</button></form></div>
<div id="compare-content" tabindex="0" role="region" aria-label="Karşılaştırma tablosu"></div>
</dialog>
<p><a href="https://www.curefa.org/drug-development/">FARA’nın geliştirme hattı ve geçmiş programları</a></p></section>'''
aliases = json.dumps({k:f'ilac-{k}.html' for k in profiles})
redirect = '<script>const dossierRoutes='+aliases+';const requested=new URLSearchParams(location.search).get("ilac");if(Object.hasOwn(dossierRoutes,requested)){location.replace(dossierRoutes[requested]+location.hash);}</script>'
library = page('İlaç kütüphanesi',intro + filters,'ilaclar.html','FA için kaynaklı ilaç ve çalışma profilleri.')
library = library.replace('</head>', '<link rel="stylesheet" href="portal.css?v=palette-2"><script src="tedavi-filtreleri.js" defer></script></head>')
if not (ROOT / 'ilaclar.html').exists():
    (ROOT / 'ilaclar.html').write_text(library.replace('</body>',redirect+'</body>'))

regulatory_stages = {
    'nomlabofusp-bla-tamamlandi': 'FDA’ya başvuru dosyası sunuldu',
    'nomlabofusp-bla': 'FDA’ya kademeli başvuru süreci',
    'sgt212-avrupa': 'AB yetim ilaç statüsü',
    'gv101-fast-track': 'FDA Fast Track statüsü',
    'gv101': 'FDA klinik araştırma izni',
}

def news_brief(identifier, sections):
    stage = regulatory_stages.get(identifier)
    stage_line = f'<p class="article-meta"><strong>Düzenleyici aşama:</strong> {esc(stage)}</p>' if stage else ''
    next_step = next(((index, title) for index, (title, _) in enumerate(sections, 1)
                      if title.startswith(('Sıradaki doğrulanabilir', 'Türkiye’den okuyucu neyi takip'))), None)
    next_line = (f'<p class="article-meta"><strong>Sıradaki adım:</strong> '
                 f'<a href="#bolum-{next_step[0]}">{esc(next_step[1])}</a></p>') if next_step else ''
    return f'<p class="article-meta"><strong>Ne oldu?</strong></p>{stage_line}', next_line

reader_guidance = {
    'clinical': 'Bir çalışmayı değerlendirirken kimlerin katıldığını, hangi sonucun ölçüldüğünü ve izlem süresini kontrol edin. Katılım düşünüyorsanız merkez ve alım durumunu resmî kayıttan doğrulayın.',
    'publication': 'Bulguyu yorumlamak için araştırmanın kimleri kapsadığına, kullanılan karşılaştırmaya ve sınırlamalara bakın. Sonucun kendi durumunuzla ilgisini takip ekibinizle değerlendirebilirsiniz.',
    'preclinical': 'Bu bulgunun hangi modelde elde edildiğine ve insanlarda hangi soruların araştırılması gerektiğine bakın. İnsanlarda güvenlilik ve etkiyi değerlendirmek için klinik veriler gerekir.',
    'regulatory': 'Kararın hangi kurumda, hangi ülkede ve hangi aşamada olduğunu kontrol edin. Türkiye’de erişim ve tedavi koşulları ayrıca doğrulanır.',
    'development': 'Duyuruda tamamlanan adımları ve açıklanan planları ayrı okuyun. Beklenen gelişmeleri program dosyasından ve birincil kaynaktan izleyebilirsiniz.',
    'assessment': 'Bu tür raporlar mevcut klinik ve ekonomik kanıtı belirli bir sağlık sistemi bağlamında değerlendirir. Ruhsat kararı, Türkiye için geri ödeme kararı veya kişisel tedavi önerisi değildir.',
}

def reader_impact(item, sections):
    note = item.get('reader_impact') or reader_guidance[item['category']]
    relevant = next(((i, title) for i, (title, _) in enumerate(sections, 1)
                     if title.startswith(('Hastalar için', 'Hastalar ve araştırmalar için',
                                          'Aileler açısından', 'Türkiye’den okuyucu'))), None)
    if relevant:
        href, label = f'#bolum-{relevant[0]}', relevant[1]
    elif item.get('drug'):
        href, label = f'ilac-{item["drug"]}.html', 'İlgili ilaç ve araştırma dosyası'
    else:
        href, label = '#kaynaklar', 'Haberin kaynaklarını incele'
    return (
        '<aside class="reader-impact" aria-labelledby="reader-impact-title">'
        '<h2 id="reader-impact-title">Bu haber benim için ne ifade ediyor?</h2>'
        f'<p>{esc(note)}</p><a href="{esc(href)}">{esc(label)}</a></aside>'
    )

curated_news_pages = {'nbib223-facet', 'nbib223-kasim',
                      'nrf2-fa-kalp-fare-2026', 'track-fa-icar-2026'}
for n in news:
    primary = n.get('primary_source') if n.get('source_review') else None
    drug = n.get('drug')
    related_drugs = n.get('related_drugs', [])
    profile_sources = profiles[drug]['sources'] if drug else []
    secondary_sources = n.get('secondary_sources', [])
    sources = (([primary] if primary else []) + secondary_sources
               + [source for source in profile_sources
                  if (not primary or source[1] != primary[1])
                  and all(source[1] != extra[1] for extra in secondary_sources)])
    if drug:
        if related_drugs:
            dossier_links = ''.join(f'<li><a href="ilac-{key}.html">{esc(names[key])}: mekanizma, kanıt, güvenlilik ve katılım →</a></li>'
                                    for key in [drug, *related_drugs])
            extra = f'<aside class="article-related"><h2>İlgili program dosyaları</h2><ul>{dossier_links}</ul></aside>'
        else:
            extra = f'<aside class="article-related"><h2>Programın tamamını inceleyin</h2><p><a href="ilac-{drug}.html">{esc(names[drug])}: mekanizma, kanıt, güvenlilik ve katılım →</a></p></aside>'
    else:
        extra = '<aside class="article-related"><h2>İlgili rehber</h2><p><a href="klinik-arastirmalar.html">Klinik araştırma aşamalarını ve sonuç ölçümlerini inceleyin →</a></p></aside>'
    review = n.get('source_review', {})
    reviewed = review.get('checked_label', '1 Kasım 2026')
    if review:
        followup = 'Sonraki açıklamalar için ilaç dosyasına bakabilirsiniz.' if drug else 'Sonraki çalışmalar için haber arşivini ve klinik araştırma rehberini izleyebilirsiniz.'
        revised = f' Haber {date_label(date.fromisoformat(n["updated_iso"]))} tarihinde güncellendi.' if n.get('updated_iso') else ''
        scope_text = f'Gelişmenin tarihi {n["date"]}.{revised} Kaynaklar {reviewed} tarihinde kontrol edildi. {followup}'
    else:
        scope_text = f'Gelişmenin tarihi: {n["date"]}. Bu haber 1 Kasım 2026 kaynak kontrolüyle hazırlanmıştır; sonraki açıklamalar için ilgili ilaç dosyasına bakın.'
    sections = [('Haber tarihi ve kapsamı', scope_text)] + n['sections']
    body = article_body(n['title'],n['date'],sections,sources,'Son haberler','haberler.html',extra=extra,lead=n['summary'], **review)
    fn = f'haber-{n["id"]}.html'
    path = ROOT / fn
    if not path.exists() or n['id'] not in curated_news_pages:
        markup = page(n['title'],body,fn,n['summary'],'haberler.html')
    else:
        markup = path.read_text(encoding='utf-8')
    markup = re.sub(r'<!-- news-brief:(?:start|end) -->.*?<!-- /news-brief -->', '', markup, flags=re.S)
    brief, next_step = news_brief(n['id'], sections)
    lead_element = re.search(r'<p class="article-lead">.*?</p>', markup, flags=re.S)
    if lead_element:
        markup = (markup[:lead_element.start()] + f'<!-- news-brief:start -->{brief}<!-- /news-brief -->'
                  + lead_element.group() + f'<!-- news-brief:end -->{reader_impact(n, sections)}{next_step}<!-- /news-brief -->'
                  + markup[lead_element.end():])
        path.write_text(markup, encoding='utf-8')

# Preserve the existing GV101 news URL and expand its contents.
g = profiles['gv101']
gvbody = article_body('GV101 için klinik araştırma izni: ne değişti, ne henüz bilinmiyor?','11 Ağustos 2026 · Geliştirme duyurusu',g['sections'],g['sources'],'Son haberler','haberler.html',extra='<p><a href="ilac-gv101.html">GV101 ana ilaç dosyası →</a></p>')
gv_brief, _ = news_brief('gv101', g['sections'])
gvbody = gvbody.replace('<p class="article-lead">', gv_brief + '<p class="article-lead">', 1)
gv_impact = reader_impact({'category': 'regulatory', 'drug': 'gv101'}, g['sections'])
gvbody = re.sub(r'(<p class="article-lead">.*?</p>)', lambda match: match[1] + gv_impact, gvbody, count=1, flags=re.S)
(ROOT / 'haber-gv101.html').write_text(page('GV101 için klinik araştırma izni',gvbody,'haber-gv101.html','GV101 IND izni, FA araştırmasının amacı ve kanıt sınırları.','haberler.html'))

ordered_news = sorted(news, key=lambda item: item['iso'], reverse=True)
gvcard = '<article class="card dossier-card" data-news-category="clinical" data-news-drug="gv101"><span class="badge">Klinik araştırma</span> <time class="badge" datetime="2026-08-11">11 Ağustos 2026</time><h2><a href="haber-gv101.html">GV101 için FA klinik araştırma izni</a></h2><p>ROCK2 hedefi, planlanan araştırma ve henüz doğrulanmayan katılım bilgileri.</p><a class="textlink" href="haber-gv101.html">Haberin tamamını oku →</a></article>'
REGULATORY_STAGES = {
    'application': 'Başvuru',
    'review': 'İnceleme',
    'approval': 'Onay',
    'fast_track': 'Fast Track statüsü',
    'orphan': 'Yetim ilaç statüsü',
}

def news_stage(item):
    stage = item.get('regulatory_stage')
    if stage is None:
        return ''
    return f' <span class="regulatory-stage" data-stage="{esc(stage)}">{REGULATORY_STAGES[stage]}</span>'

def archive_revised(item):
    if not item.get('updated_iso'):
        return ''
    return f' <small>· {date_label(date.fromisoformat(item["updated_iso"]))} tarihinde güncellendi</small>'

newscards = ''.join(
    (gvcard if n['iso'] < '2026-08-11' and (i == 0 or ordered_news[i - 1]['iso'] >= '2026-08-11') else '')
    + f'<article class="card dossier-card" data-news-category="{esc(n["category"])}" data-news-drug="{esc(" ".join(story_drugs(n)))}"><span class="badge">{esc(news_categories[n["category"]])}</span> <time class="badge" datetime="{n["iso"]}">{n["date"]}</time>{archive_revised(n)}{news_stage(n)}<h2><a href="haber-{n["id"]}.html">{esc(n["title"])}</a></h2><p>{esc(n["summary"])}</p><a class="textlink" href="haber-{n["id"]}.html">Haberin tamamını oku →</a></article>'
    for i, n in enumerate(ordered_news)
)
def home_news_card(item):
    revised_iso = item.get('homepage_updated_iso') or item.get('updated_iso')
    revised = f' <small>· {date_label(date.fromisoformat(revised_iso))} tarihinde güncellendi</small>' if revised_iso else ''
    return f'''<article class="news-card">
      <p class="news-card-meta"><time datetime="{esc(item['iso'])}">{esc(item['date'])}</time> · {esc(news_categories[item['category']])}{revised}{news_stage(item)}</p>
      <h3><a href="haber-{item['id']}.html">{esc(item['title'])}</a></h3>
    </article>'''

home_path = ROOT / 'index.html'
home = home_path.read_text(encoding='utf-8')
featured_news = [item for item in news if item.get('homepage_featured')]
if len(featured_news) != 1:
    raise ValueError('Ana sayfada bir doğrulanmış önemli gelişme seçilmeli')
featured = featured_news[0]
featured_dossier = f'<a href="ilac-{featured["drug"]}.html">İlaç dosyasını oku</a>' if featured.get('drug') else ''
featured_html = f'''<article class="home-feature-card"><div><p class="home-feature-label">Öne çıkan gelişme · {esc(news_categories[featured['category']])}</p>{news_stage(featured)} <time datetime="{esc(featured['iso'])}">{esc(featured['date'])}</time>
<h3><a href="haber-{esc(featured['id'])}.html">{esc(featured['title'])}</a></h3><p>{esc(featured['summary'])}</p></div>
<div class="home-feature-actions"><a href="haber-{esc(featured['id'])}.html">Gelişmenin ayrıntılarını oku</a>{featured_dossier}</div></article>'''
if '<!-- home-feature:start -->' not in home:
    raise ValueError('Ana sayfada önemli haber alanı bulunamadı')
home = re.sub(r'<!-- home-feature:start -->.*?<!-- home-feature:end -->',
              lambda _: f'<!-- home-feature:start -->{featured_html}<!-- home-feature:end -->', home, count=1, flags=re.S)
home_ordered_news = [item for item in ordered_news if item['id'] != featured['id']]
home_news = '\n    '.join(home_news_card(item) for item in home_ordered_news[:3])
home = re.sub(r'<!-- home-news:start -->.*?<!-- home-news:end -->',
              lambda _: f'<!-- home-news:start -->\n    {home_news}\n    <!-- home-news:end -->', home, count=1, flags=re.S)
home_path.write_text(home, encoding='utf-8')

center_data = json.loads((ROOT / 'centers.json').read_text(encoding='utf-8'))
directory_names = {'clinic': 'Klinik bakım', 'genetics': 'Tanı ve genetik', 'fa-test': 'FA genetik testi FXN', 'research': 'Klinik araştırma'}
search_centers = []
for center in center_data['centers']:
    country = center_data['countries'][center['country']]
    area = f'{center["city"]}, {country}'
    people = ', '.join(person['name'] for person in center.get('people', []))
    labels = [directory_names[kind] for kind in center['types']]
    services = [service['name'] for service in center.get('services', [])]
    search_centers.append([center['name'], f'merkezler.html#{center_id(center)}', area,
                           ' '.join([people, *labels, *services])])
search_data = {
    'Tedavi dosyaları': [[names[key], f'ilac-{key}.html', sponsors[key], milestones[key]['target'] + ' ' + card_details[key][1]]
                         for key in profiles],
    'FA Merkezleri': search_centers,
    'Haberler': [[item['title'], f'haber-{item["id"]}.html', item['date'], ' · '.join(names[key] for key in story_drugs(item)) if story_drugs(item) else item['topic_label']]
                 for item in ordered_news] + [
                     ['GV101 için FA klinik araştırma izni', 'haber-gv101.html', '11 Ağustos 2026', 'Graviton BioScience']
                 ],
    'Site sayfaları': [
        ['FA’yı tanı', 'fa-hakkinda.html', 'Belirtiler, tanı ve genetik temel', 'FXN frataxin Friedreich ataksisi'],
        ['Tedavi ve bakım', 'tedaviler.html', 'Ruhsatlı tedavi ve destekleyici bakım', 'Skyclarys'],
        ['Araştırma takvimi', 'arastirma-takvimi.html', 'Duyurular ve beklenen gelişmeler', 'klinik çalışma'],
        ['Klinik araştırmalar', 'klinik-arastirmalar.html', 'Çalışma kayıtları ve araştırma türleri', 'ClinicalTrials.gov'],
        ['Topluluk', 'topluluk.html', 'FA ile yaşayan kişiler ve yakınları', 'dayanışma'],
        ['Kaynaklar', 'kaynaklar.html', 'Kurumlar ve bilimsel kaynaklar', 'FARA'],
    ],
}
(ROOT / 'arama-verileri.json').write_text(json.dumps(search_data, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')

category_options = ''.join(f'<option value="{key}">{esc(value)}</option>' for key,value in news_categories.items())
drug_options = ''.join(f'<option value="{key}">{esc(names[key])}</option>' for key in names if any(key in story_drugs(n) for n in news))
news_filters = f'''<form class="news-filters" id="news-filters" role="search" aria-label="Haberleri filtrele" hidden>
<label>Haberde ara<input type="search" id="news-query" placeholder="Örn. GV101, kalp"></label>
<label>Konu<select id="news-category"><option value="">Tüm konular</option>{category_options}</select></label>
<label>İlaç veya program<select id="news-drug"><option value="">Tüm programlar</option>{drug_options}</select></label>
<button type="reset">Filtreleri temizle</button></form><p class="article-meta" id="news-result" role="status" aria-atomic="true" hidden></p>'''
body = '<div class="editorial-intro"><h1>Friedreich ataksisi haberleri</h1><p>Ne açıklandı, hangi veriye dayanıyor, hastalar için ne ifade ediyor? Kısa kartlardan kaynaklı tam haberlere geçin.</p><p class="article-meta">Haber tarihleri gelişmenin tarihini gösterir. Her yazıda kaynak kontrol tarihini bulabilirsiniz.</p></div>'+news_filters+'<div class="dossier-grid news-archive">'+newscards+'</div><p id="news-empty" class="note" hidden>Eşleşen haber bulunamadı. Arama sözcüğünü kısaltın veya filtreleri temizleyin.</p>'
archive = page('Son haberler',body,'haberler.html','FA araştırmalarını ayrıntılı ve kaynaklı Türkçe haberlerle takip edin.','haberler.html')
archive = archive.replace("articles.css?v=palette-2", "articles.css?v=news-3").replace('</head>', '<script src="haber-filtreleri.js?v=3" defer></script></head>')
(ROOT / 'haberler.html').write_text(archive)

# Existing dedicated GV101 address remains useful and consistent.
legacy_gv = ROOT / 'gv101.html'
if legacy_gv.exists():
    legacy = legacy_gv.read_text(encoding='utf-8')
    pattern = r'<section class="milestone-panel" id="son-gelismeler".*?</section>'
    legacy = re.sub(pattern, lambda _: treatment_updates('gv101'), legacy, count=1, flags=re.S)
    legacy_gv.write_text(legacy, encoding='utf-8')
else:
    legacy_gv.write_text(page(g['title'],article_body(g['title'],g['status'],g['sections'],g['sources'],'İlaç kütüphanesi','ilaclar.html',sponsors['gv101'],studies=study_centers.dossier('gv101'), updates=treatment_updates('gv101')),'gv101.html',g['sections'][0][1]))

# Generate a participation guide for every listed program, including closed/preclinical ones.
guide = json.loads((ROOT / 'participation-guide.json').read_text())
guide_toc = '<nav class="article-toc" aria-label="Programa göre katılım"><h2>Program seçin</h2><ol>' + ''.join(f'<li><a href="#program-{k}">{esc(names[k])}</a></li>' for k in guide) + '</ol></nav>'
guide_sections = ''
for key, item in guide.items():
    contact = esc(item['contact'])
    contact = re.sub(r'[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}', lambda m: f'<a href="mailto:{m.group()}">{m.group()}</a>', contact)
    guide_sections += f'''<section id="program-{key}" class="article-section guide-program"><span class="badge">{esc(item['label'])}</span><h2>{esc(names[key])}</h2><h3>Koşullar ve araştırma yükü</h3><p>{esc(item['criteria'])}</p><h3>Türkiye’den ve Avrupa’dan katılım</h3><p>{esc(item['action'])}</p><h3>İletişim ve sonraki adım</h3><p>{contact}</p><p><a href="{esc(item['source'])}" target="_blank" rel="noopener">Resmî bilgi / çalışma kaydı</a> · <a href="ilac-{key}.html">Kapsamlı ilaç ve çalışma dosyası →</a></p></section>'''
guide_intro = '<p class="breadcrumb"><a href="index.html">← Ana Sayfa</a></p><article class="long-article"><div class="article-heading"><span class="badge">Klinik araştırmaya katılım</span><h1>Her program için ayrı bir yol haritası</h1><p class="article-lead">12 ilaç ve çalışma başlığı: kimler değerlendirilebilir, nerede yürütülüyor, Türkiye’den ne sorulmalı ve hangi iletişim kullanılmalı?</p><p class="article-meta">Kaynak kontrolü: 14 Kasım 2026. Merkezlerin durumu başvuru günü yeniden teyit edilmelidir.</p></div>'
steps = '<section class="article-section"><h2>İlk iletişimden önce</h2><ol><li>İlacın, araştırmanın ve sponsorun tam adını kontrol edin. Aynı ilacın farklı çalışmaları farklı koşullar taşıyabilir.</li><li>Yaş, genetik tanı ve ikamet koşullarını okuyun; kayıtlı merkezin fiilen tarama yaptığını sorun.</li><li>Türkiye’de yaşadığınızı belirtip seyahat, konaklama, bakım veren ve uzun dönem takip koşullarını öğrenin.</li><li>Mevcut ilaçlarınızı kendi başınıza değiştirmeyin. Uygunluk ve güvenlilik değerlendirmesini hekim ve çalışma ekibi yapar.</li><li>İlk aşamada bilgi isteyin; sağlık belgelerini yalnızca doğrulanmış kurumun istediği güvenli kanaldan iletin.</li></ol></section>'
questions = '<section class="article-section"><h2>Çalışma ekibine sorulabilecek sorular</h2><p>Türkiye’de ikamet edenleri kabul ediyor musunuz? Hangi kohort taramaya açık? Kaç ziyaret ve ne kadar bölgede kalış gerekiyor? Bakım veren gerekli mi? Seyahat desteği neleri kapsıyor? Kullanılan ilaçlar uygunluğu nasıl etkiliyor? Değerlendirme sonucunu kim ve hangi kanaldan bildiriyor?</p><p>Bu site başvuru toplamaz ve kişisel uygunluk kararı vermez. Açık alım kaydı bile kabul garantisi değildir. Ruhsatlı tedaviye erişim, webinar kaydı ve klinik araştırma başvurusu birbirinden farklı süreçlerdir.</p></section>'
guide_body = guide_intro + guide_toc + '<div class="article-prose">' + steps + guide_sections + questions + '</div></article>'
(ROOT / 'katilim-rehberi.html').write_text(page('Klinik araştırmalara katılım rehberi',guide_body,'katilim-rehberi.html','12 FA ilaç ve çalışma programı için katılım, merkez ve resmî iletişim rehberi.','katilim-rehberi.html'))

build_trial_finder(ROOT)

# Replace old query links throughout retained pages; old shared URLs still resolve.
newslinks = {'lx2006':'lx2006-mds','dt216p2':'dt216p2-ilk-veri','brave':'brave-alim'}
for path in ROOT.glob('*.html'):
    text=path.read_text()
    text=re.sub(r'<span class="mark"(?: aria-hidden="true")?>FA</span>', '<img class="brand-symbol" src="fa-turkiye-logo.png" width="52" height="52" alt="" aria-hidden="true">', text)
    text=text.replace('<a class="brand" href="index.html">FA Türkiye Haber Merkezi</a>', '<a class="brand" href="index.html"><img class="brand-symbol" src="fa-turkiye-logo.png" width="52" height="52" alt="" aria-hidden="true"><span>FA Türkiye<br><small>Haber Merkezi</small></span></a>')
    if '<link rel="icon"' not in text:
        text=text.replace('</head>', '<link rel="icon" type="image/png" href="fa-turkiye-logo.png"></head>')
    if path.name=='index.html':
        for k,v in newslinks.items():
            text=text.replace('href="ilaclar.html?ilac='+k+'"','href="haber-'+v+'.html"')
    for k in profiles:
        text=text.replace('href="ilaclar.html?ilac='+k+'"','href="ilac-'+k+'.html"')
    if path.name=='tedaviler.html':
        if 'Skyclarys kapsamlı dosyasını oku' not in text:
            text=text.replace('EMA ürün bilgisi</a>', 'EMA ürün bilgisi</a><p><a href="ilac-skyclarys.html">Skyclarys kapsamlı dosyasını oku →</a></p>')
    path.write_text(text)

build_site_metadata(ROOT)

print(json.dumps({'profiles':len(profiles),'news':len(news)+1,'profile_words':{k:sum(len(p.split()) for _,p in v['sections']) for k,v in profiles.items()}},ensure_ascii=False))


# Keep the panel's page selector in sync with the complete static site.
page_catalog = []
page_labels = {
    'index.html': 'Ana sayfa',
    'merkezler.html': 'FA Merkezleri',
    'ilaclar.html': 'İlaç kütüphanesi',
    'haberler.html': 'Haberler',
}
for path in [*ROOT.glob('*.html'), *(ROOT / 'merkezler').glob('*.html')]:
    title = html.unescape(re.search(r'<title>(.*?)</title>', path.read_text(), re.S).group(1)).strip()
    title = re.sub(r'\s*[·|—–-]\s*FA Türkiye(?: Haber Merkezi)?$', '', title)
    page_catalog.append({'path': path.relative_to(ROOT).as_posix(), 'title': page_labels.get(path.name, title)})
page_catalog.sort(key=lambda item: (
    item['path'] != 'index.html', item['path'].startswith('merkezler/'), item['path'].startswith(('haber-', 'ilac-')), item['title'].casefold(),
))
(ROOT / 'panel' / 'pages.json').write_text(json.dumps(page_catalog, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
