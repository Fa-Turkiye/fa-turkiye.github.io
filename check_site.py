"""Validate published FA Türkiye pages and editorial source references."""
from datetime import date
from html.parser import HTMLParser
import json
from pathlib import Path
import posixpath
import re
import sys
from urllib.parse import unquote, urlsplit
from xml.etree import ElementTree as ET

ROOT = Path(__file__).resolve().parent
SITE = "fa-turkiye.github.io"
LEGACY_WITHOUT_PRIMARY = {
    "nbib223-facet", "dt216p2-takvim", "brave-alim",
    "ppl001-uretim", "nomlabofusp-bla", "dt216p2-ilk-veri",
}
LEGACY_WITHOUT_REVIEW = LEGACY_WITHOUT_PRIMARY | {"vatiquinone-prove", "sgt212-avrupa", "lx2006-mds"}
LINK_ATTRIBUTES = {"href", "src", "action"}


class Page(HTMLParser):
    def __init__(self, path=None, text=None):
        super().__init__()
        self.anchors = set()
        self.links = []
        self.source_links = set()
        self.in_sources = False
        self.descriptions = []
        self.canonicals = []
        self.logo_errors = []
        self.noindex = False
        self.feed(text if text is not None else path.read_text(encoding="utf-8"))
        self.close()

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "meta" and attrs.get("name") == "description":
            self.descriptions.append(attrs.get("content", ""))
        if tag == "meta" and attrs.get("name") == "robots":
            self.noindex = "noindex" in attrs.get("content", "").lower()
        if tag == "link" and attrs.get("rel") == "canonical":
            self.canonicals.append(attrs.get("href", ""))
        if tag == "img" and "fa-turkiye-logo.png" in attrs.get("src", ""):
            if attrs.get("alt") != "FA Türkiye logosu" or attrs.get("aria-hidden") == "true":
                self.logo_errors.append("Logo açıklaması eksik veya ekran okuyucudan gizlenmiş.")
        if tag == "section" and attrs.get("id") == "kaynaklar":
            self.in_sources = True
        if attrs.get("id"):
            self.anchors.add(attrs["id"])
        if tag == "a" and attrs.get("name"):
            self.anchors.add(attrs["name"])
        for key in LINK_ATTRIBUTES:
            url = attrs.get(key)
            if url:
                self.links.append(url)
                if self.in_sources and tag == "a" and key == "href" and is_https(url):
                    self.source_links.add(url)

    def handle_endtag(self, tag):
        if tag == "section":
            self.in_sources = False


def is_https(url):
    if not isinstance(url, str):
        return False
    parsed = urlsplit(url)
    return parsed.scheme == "https" and bool(parsed.hostname) and not parsed.username


def local_target(page, href):
    url = urlsplit(href)
    if url.scheme not in ("", "http", "https") or url.netloc not in ("", SITE):
        return None
    path = unquote(url.path)
    if not path:
        path = "index.html" if url.netloc else page
    elif path.endswith("/"):
        path += "index.html"
    elif not path.startswith("/"):
        path = posixpath.join(posixpath.dirname(page), path)
    return posixpath.normpath(path.lstrip("/")), unquote(url.fragment)


def check_links(pages, only=None):
    for name, page in pages.items():
        if only is not None and name not in only:
            continue
        for href in page.links:
            target = local_target(name, href)
            if target is None:
                continue
            path, anchor = target
            if path == ".." or path.startswith("../") or not (ROOT / path).is_file():
                yield f"{name}: eksik iç bağlantı: {href}"
            elif anchor and path in pages and anchor not in pages[path].anchors:
                yield f"{name}: eksik bölüm bağlantısı: {href}"


def check_news(pages):
    items = json.loads((ROOT / "editorial-news.json").read_text(encoding="utf-8"))
    seen = set()
    for item in items:
        identifier = item["id"]
        filename = f"haber-{identifier}.html"
        if identifier in seen:
            yield f"{filename}: tekrarlanan haber kimliği"
        seen.add(identifier)
        page = pages.get(filename)
        if page is None:
            yield f"{filename}: haber sayfası eksik"
        elif not page.source_links:
            yield f"{filename}: kaynak bölümünde HTTPS bağlantısı eksik"
        primary = item.get("primary_source")
        if primary is None and identifier in LEGACY_WITHOUT_PRIMARY:
            continue
        if (not isinstance(primary, list) or len(primary) != 2
                or not isinstance(primary[0], str) or not primary[0].strip()
                or not is_https(primary[1])):
            yield f"{filename}: geçerli primary_source alanı eksik"
        elif page and identifier not in LEGACY_WITHOUT_REVIEW and primary[1] not in page.source_links:
            yield f"{filename}: birincil kaynak yayımlanan kaynaklar arasında bulunamadı"
        if identifier not in LEGACY_WITHOUT_REVIEW:
            review = item.get("source_review") or {}
            try:
                date.fromisoformat(review.get("checked_on", ""))
                if not review.get("checked_label", "").strip():
                    raise ValueError
            except (AttributeError, TypeError, ValueError):
                yield f"{filename}: geçerli kaynak kontrol tarihi eksik"
    if "haber-gv101.html" not in pages or not pages["haber-gv101.html"].source_links:
        yield "haber-gv101.html: arşiv haberi veya HTTPS kaynağı eksik"


def check_page_catalog(pages):
    entries = json.loads((ROOT / "panel" / "pages.json").read_text(encoding="utf-8"))
    paths = [entry["path"] for entry in entries]
    root_pages = {name for name in pages if "/" not in name}
    if set(paths) != root_pages or len(paths) != len(root_pages) or paths[0] != "index.html":
        yield "Panelin sayfa listesi yayımlanan sayfalarla eşleşmiyor."
    if any(not entry["title"].strip() for entry in entries):
        yield "Panelin sayfa listesinde başlıksız sayfa var."


def check_discovery():
    items = json.loads((ROOT / 'editorial-news.json').read_text(encoding='utf-8'))
    featured = [item for item in items if item.get('homepage_featured')]
    home = (ROOT / 'index.html').read_text(encoding='utf-8')
    feature = re.search(r'<!-- home-feature:start -->(.*?)<!-- home-feature:end -->', home, re.S)
    latest = re.search(r'<!-- home-news:start -->(.*?)<!-- home-news:end -->', home, re.S)
    if len(featured) != 1 or not feature or f'haber-{featured[0]["id"]}.html' not in feature.group(1):
        yield 'Ana sayfada kaynaklı öne çıkan gelişme eksik.'
    if not latest:
        yield 'Ana sayfanın son haber bölümü eksik.'
    else:
        times = re.findall(r'<time datetime="(\d{4}-\d{2}-\d{2})"', latest.group(1))
        if len(times) != 3 or times != sorted(times, reverse=True):
            yield 'Ana sayfada son üç haber gelişme tarihine göre sıralı değil.'
    dossier = (ROOT / 'ilac-gv101.html').read_text(encoding='utf-8')
    first = re.search(r'<section class="milestone-panel".*?<time datetime="([^"]+)".*?</section>', dossier, re.S)
    latest_gv = max((item for item in items if item.get('drug') == 'gv101' and item.get('primary_source')),
                    key=lambda item: item['iso'])
    if not first or first.group(1) < latest_gv['iso'] or (
            first.group(1) == latest_gv['iso'] and f'haber-{latest_gv["id"]}.html' not in first.group(0)):
        yield 'GV101 dosyasında son kaynaklı haber gelişme çizelgesine yansımıyor.'
    entries = json.loads((ROOT / 'trial-finder.json').read_text(encoding='utf-8'))
    finder = (ROOT / 'klinik-arastirmalar.html').read_text(encoding='utf-8')
    if len(re.findall(r'class="trial-card"', finder)) != len(entries):
        yield 'Klinik araştırma kartları kaynak verisiyle eşleşmiyor.'
    for item in entries:
        if item['id'] not in finder or item['checked_on'] not in finder or item['status_source'].replace('&', '&amp;') not in finder:
            yield f'{item["id"]}: çalışma kaydı, kaynak bağlantısı veya kontrol tarihi eksik.'


def check_directory(pages):
    catalogs = list((ROOT / "merkezler").glob("index.*.json"))
    if len(catalogs) != 1:
        yield "Merkez rehberinin tek bir güncel dizini olmalı."
        return
    catalog = json.loads(catalogs[0].read_text(encoding="utf-8"))
    from study_centers import center_id
    source = json.loads((ROOT / "centers.json").read_text(encoding="utf-8"))
    source_ids = {center_id(center) for center in source["centers"]}
    indexed = [center["id"] for center in catalog["centers"]]
    if set(indexed) != source_ids or len(indexed) != len(source_ids):
        yield "Merkez dizininde kayıp veya tekrarlanan kayıt var."
    for name, page in pages.items():
        if name == "merkezler.html" or name.startswith("merkezler/"):
            if len(page.anchors & source_ids) > catalog["pageSize"]:
                yield f"{name}: bir sayfada gereğinden fazla merkez var."
    # Shared dossier/search links target records rendered by merkezler.js.
    pages["merkezler.html"].anchors.update(source_ids)
    pages["merkezler.html"].anchors.update("ulke-" + code.lower() for code in catalog["countries"])
    chunks = {}
    for code, filename in catalog["assets"].items():
        path = ROOT / "merkezler" / filename
        if not path.is_file():
            yield f"{code}: merkez veri parçası eksik."
            continue
        content = json.loads(path.read_text(encoding="utf-8"))
        expected = {item["id"] for item in catalog["centers"] if item["country"] == code}
        if set(content) != expected:
            yield f"{code}: ayrıntılar dizinle eşleşmiyor."
        fallback = [page for name, page in pages.items() if name.startswith(f"merkezler/{code.lower()}-")]
        ids = [identifier for page in fallback for identifier in page.anchors & source_ids]
        if set(ids) != expected or len(ids) != len(expected):
            yield f"{code}: JavaScript olmadan kullanılan sayfalarda kayıp veya tekrar var."
        for identifier, markup in content.items():
            chunks[f"merkezler/veri-{identifier}.html"] = Page(text=markup)
    yield from check_links({**pages, **chunks}, only=set(chunks))


def check_metadata(pages):
    expected = set()
    for name, page in pages.items():
        if len(page.descriptions) != 1 or not page.descriptions[0].strip():
            yield f"{name}: tek ve dolu bir meta açıklaması gerekli."
        if name != "404.html":
            if len(page.canonicals) != 1 or not page.canonicals[0].startswith(f"https://{SITE}/"):
                yield f"{name}: geçerli bir canonical adresi gerekli."
            elif not page.noindex:
                expected.add(page.canonicals[0])
        if page.logo_errors:
            yield f"{name}: {page.logo_errors[0]}"
    sitemap = ROOT / "sitemap.xml"
    if not sitemap.is_file():
        yield "sitemap.xml eksik."
    else:
        try:
            tree = ET.parse(sitemap)
            urls = [node.text for node in tree.findall(".//{http://www.sitemaps.org/schemas/sitemap/0.9}loc")]
            if set(urls) != expected or len(urls) != len(expected):
                yield "Site haritası canonical adreslerle eşleşmiyor veya tekrar içeriyor."
            for url in urls:
                path, _ = local_target("index.html", url)
                if not (ROOT / path).is_file() or path.startswith("panel/"):
                    yield f"Site haritasında geçersiz veya özel sayfa: {url}"
        except ET.ParseError:
            yield "sitemap.xml geçerli XML değil."
    robots = ROOT / "robots.txt"
    if not robots.is_file() or f"Sitemap: https://{SITE}/sitemap.xml" not in robots.read_text():
        yield "robots.txt içinde site haritası bağlantısı eksik."
    if "404.html" not in pages or not pages["404.html"].noindex:
        yield "Özel 404 sayfası eksik veya arama dizinine kapatılmamış."


def main():
    paths = [*ROOT.glob("*.html"), *(ROOT / "merkezler").glob("*.html")]
    pages = {path.relative_to(ROOT).as_posix(): Page(path) for path in sorted(paths)}
    # Directory validation adds only known generated anchors before ordinary link checks.
    directory_errors = list(check_directory(pages))
    errors = [*directory_errors, *check_links(pages), *check_news(pages),
              *check_page_catalog(pages), *check_discovery(), *check_metadata(pages)]
    if errors:
        print("\n".join(errors), file=sys.stderr)
        return 1
    print(f"{len(pages)} sayfa: iç bağlantılar ve haber kaynak alanları doğrulandı.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
