"""Keep public metadata, logo alternatives and discovery files reproducible."""
from html import escape
from html.parser import HTMLParser
from pathlib import Path
import re
from xml.etree import ElementTree as ET

ORIGIN = "https://fa-turkiye.github.io/"
DESCRIPTIONS = {
    "fa-hakkinda.html": "Friedreich ataksisinin genetik temeli, belirtileri, tanısı ve takibi hakkında Türkçe bilgi; güvenilir kaynaklara bağlantılar.",
    "tedaviler.html": "Friedreich ataksisinde ruhsatlı tedaviler, destekleyici bakım ve tedaviye erişim hakkında kaynaklara dayalı Türkçe bilgi.",
    "arastirma-takvimi.html": "Friedreich ataksisi araştırmalarında açıklanan gelişmeler, çalışma aşamaları ve beklenen duyuruların kaynaklı takvimi.",
    "avrupa-merkezleri.html": "Avrupa’daki Friedreich ataksisi araştırma merkezleri ve çalışma kayıtları; ülkelere göre resmî kaynaklar ve katılım bilgileri.",
    "topluluk.html": "FA Türkiye topluluğunu tanıyın; Friedreich ataksisiyle yaşayan kişiler ve yakınları için bilgi paylaşımı ve dayanışma.",
    "kaynaklar.html": "Friedreich ataksisi için güvenilir kaynaklar: düzenleyici kurumlar, klinik araştırma kayıtları, hasta kuruluşları ve genetik bilgi.",
    "arama.html": "FA Türkiye’de ilaç dosyaları, araştırma haberleri, merkezler, hekimler ve bilgilendirme sayfaları arasında arama yapın.",
}


class Metadata(HTMLParser):
    def __init__(self, text):
        super().__init__()
        self.canonical = None
        self.noindex = False
        self.feed(text)

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "link" and attrs.get("rel") == "canonical":
            self.canonical = attrs.get("href")
        if tag == "meta" and attrs.get("name") == "robots":
            self.noindex = "noindex" in attrs.get("content", "").lower()


def logo_alternative(match):
    tag = match.group()
    if 'fa-turkiye-logo.png' not in tag:
        return tag
    tag = re.sub(r'\saria-hidden="true"', '', tag)
    if re.search(r'\balt="[^"]*"', tag):
        return re.sub(r'\balt="[^"]*"', 'alt="FA Türkiye logosu"', tag)
    return tag.replace('<img', '<img alt="FA Türkiye logosu"', 1)


def build(root):
    for filename, description in DESCRIPTIONS.items():
        path = root / filename
        text = path.read_text(encoding="utf-8")
        text = re.sub(r'<meta\s+name="description"[^>]*>\s*', '', text)
        text = re.sub(r'<link\s+rel="canonical"[^>]*>\s*', '', text)
        metadata = (f'<meta name="description" content="{escape(description)}">\n'
                    f'<link rel="canonical" href="{ORIGIN}{filename}">\n')
        text = text.replace('</head>', metadata + '</head>', 1)
        path.write_text(text, encoding="utf-8")

    home = (root / "index.html").read_text(encoding="utf-8")
    header = re.search(r'<header>.*?</header>', home, re.S).group()
    header = header.replace(' aria-current="page"', '')
    header = re.sub(r'(href|src)="(?![a-z]+:|/|#)([^"]+)"', r'\1="/\2"', header)
    (root / "404.html").write_text(f'''<!doctype html>
<html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Sayfa bulunamadı · FA Türkiye</title>
<meta name="description" content="Aradığınız FA Türkiye sayfası bulunamadı. Ana sayfaya, aramaya veya merkez rehberine ulaşın.">
<meta name="robots" content="noindex"><meta name="theme-color" content="#0a1224">
<link rel="stylesheet" href="/style.css?v=sitewide-1"><link rel="icon" href="/fa-turkiye-logo.png" type="image/png">
<script src="/script.js?v=aqua-jade-1" defer></script></head>
<body data-fa-page="404.html"><a class="skip-link" href="#main-content">İçeriğe geç</a>{header}
<main class="wrap" id="main-content" tabindex="-1"><section aria-labelledby="not-found-title">
<p class="eyebrow">404 · Sayfa bulunamadı</p><h1 id="not-found-title">Aradığınız sayfaya ulaşılamadı</h1>
<p>Bağlantı değişmiş veya adres yanlış yazılmış olabilir. Aramayı kullanabilir ya da aşağıdaki sayfalardan devam edebilirsiniz.</p>
<form class="site-search-form" action="/arama.html" role="search"><label for="not-found-search">FA Türkiye’de ara</label>
<div><input id="not-found-search" name="q" type="search" placeholder="Örn. SGT-212, Ankara" required><button type="submit">Ara</button></div></form>
<p><a href="/">Ana sayfa</a> · <a href="/merkezler.html">FA Merkezleri</a> · <a href="/ilaclar.html">İlaç kütüphanesi</a> · <a href="/haberler.html">Haberler</a></p>
</section></main><footer><div class="wrap">FA Türkiye · Friedreich ataksisi bilgi merkezi.</div></footer></body></html>
''', encoding="utf-8")

    for path in [*root.glob("*.html"), *(root / "merkezler").glob("*.html"), *(root / "panel").glob("*.html")]:
        text = path.read_text(encoding="utf-8")
        if path.parent != root / "panel":
            text = re.sub(r'(src="/?script\.js)\?[^"\s]+', r'\1?v=full-editor-1', text)
            text = re.sub(r'(href="/?style\.css)\?[^"\s]+', r'\1?v=full-editor-1', text)
        if path.parent == root and path.name != "404.html" and not Metadata(text).canonical:
            text = text.replace('</head>', f'<link rel="canonical" href="{ORIGIN}{path.name}"></head>', 1)
        path.write_text(re.sub(r'<img\b[^>]*>', logo_alternative, text), encoding="utf-8")

    (root / "robots.txt").write_text(f"User-agent: *\nAllow: /\nDisallow: /panel/\n\nSitemap: {ORIGIN}sitemap.xml\n", encoding="utf-8")
    ns = "http://www.sitemaps.org/schemas/sitemap/0.9"
    ET.register_namespace("", ns)
    sitemap = ET.Element(f"{{{ns}}}urlset")
    urls = set()
    for path in [*root.glob("*.html"), *(root / "merkezler").glob("*.html")]:
        info = Metadata(path.read_text(encoding="utf-8"))
        if not info.noindex and info.canonical and info.canonical.startswith(ORIGIN):
            urls.add(info.canonical)
    for url in sorted(urls):
        node = ET.SubElement(sitemap, f"{{{ns}}}url")
        ET.SubElement(node, f"{{{ns}}}loc").text = url
    ET.indent(sitemap, space="  ")
    ET.ElementTree(sitemap).write(root / "sitemap.xml", encoding="utf-8", xml_declaration=True)


if __name__ == "__main__":
    build(Path(__file__).resolve().parent)
