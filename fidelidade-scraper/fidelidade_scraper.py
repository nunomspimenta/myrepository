#!/usr/bin/env python3
"""
Fidelidade institutional site scraper.

Crawls the institutional micro-site under fidelidade.pt starting from a
homepage, extracts the relevant page content (excluding navigation menus,
footers, forms, cookie banners, etc.) and writes everything to Markdown.

Usage:
    python fidelidade_scraper.py
    python fidelidade_scraper.py --start-url https://www.fidelidade.pt/PT/a-fidelidade/Paginas/institucional.aspx \
        --path-prefix /PT/a-fidelidade/ --max-pages 300 --delay 1.0

Output:
    output/fidelidade-institucional.md   -- single combined Markdown file
    output/pages/<slug>.md               -- one Markdown file per page
    output/crawl-log.json                -- list of visited/skipped URLs (audit trail)
"""

from __future__ import annotations

import argparse
import json
import re
import sys
import time
import urllib.robotparser
from collections import deque
from dataclasses import dataclass, field
from pathlib import Path
from urllib.parse import urljoin, urlparse, urlunparse

import requests
from bs4 import BeautifulSoup

try:
    import trafilatura
except ImportError:
    print("Missing dependency 'trafilatura'. Install with: pip install -r requirements.txt", file=sys.stderr)
    raise

DEFAULT_START_URL = "https://www.fidelidade.pt/PT/a-fidelidade/Paginas/institucional.aspx"
DEFAULT_PATH_PREFIX = "/PT/a-fidelidade/"
USER_AGENT = (
    "Mozilla/5.0 (compatible; FidelidadeContentArchiver/1.0; "
    "+contact: nunopimenta@gmail.com; personal-archival-scrape)"
)
NON_CONTENT_EXTENSIONS = (
    ".pdf", ".jpg", ".jpeg", ".png", ".gif", ".svg", ".zip", ".docx", ".doc",
    ".xlsx", ".xls", ".pptx", ".ppt", ".mp4", ".mp3", ".css", ".js", ".ico",
    ".woff", ".woff2", ".ttf",
)


@dataclass
class Page:
    url: str
    title: str
    markdown: str


@dataclass
class CrawlResult:
    pages: list[Page] = field(default_factory=list)
    skipped: list[dict] = field(default_factory=list)


def normalize_url(url: str) -> str:
    """Strip fragment and normalize trailing slash / case of scheme+host."""
    parsed = urlparse(url)
    parsed = parsed._replace(fragment="")
    path = parsed.path
    if path.endswith("/") and path != "/":
        path = path.rstrip("/")
    parsed = parsed._replace(path=path, netloc=parsed.netloc.lower())
    return urlunparse(parsed)


def is_in_scope(url: str, domain: str, path_prefix: str) -> bool:
    parsed = urlparse(url)
    if parsed.scheme not in ("http", "https"):
        return False
    if parsed.netloc.lower() != domain.lower():
        return False
    if path_prefix and not parsed.path.lower().startswith(path_prefix.lower()):
        return False
    if any(parsed.path.lower().endswith(ext) for ext in NON_CONTENT_EXTENSIONS):
        return False
    return True


def slugify(url: str) -> str:
    parsed = urlparse(url)
    slug = re.sub(r"[^a-zA-Z0-9]+", "-", parsed.path.strip("/")).strip("-").lower()
    return slug or "index"


def load_robots(session: requests.Session, base_url: str) -> urllib.robotparser.RobotFileParser:
    robots_url = urljoin(base_url, "/robots.txt")
    rp = urllib.robotparser.RobotFileParser()
    try:
        resp = session.get(robots_url, timeout=15)
        if resp.status_code == 200:
            rp.parse(resp.text.splitlines())
        else:
            rp.parse([])  # no restrictions found / not retrievable -> allow all
    except requests.RequestException:
        rp.parse([])
    return rp


def extract_links(html: str, page_url: str) -> set[str]:
    soup = BeautifulSoup(html, "lxml")
    links = set()
    for a in soup.find_all("a", href=True):
        href = a["href"].strip()
        if not href or href.startswith(("javascript:", "mailto:", "tel:", "#")):
            continue
        links.add(normalize_url(urljoin(page_url, href)))
    return links


def extract_content(html: str, url: str) -> tuple[str, str] | None:
    """Return (title, markdown) with nav/menu/footer/forms stripped, or None if no content."""
    soup = BeautifulSoup(html, "lxml")
    title_tag = soup.find("title")
    title = title_tag.get_text(strip=True) if title_tag else url

    markdown = trafilatura.extract(
        html,
        url=url,
        output_format="markdown",
        include_links=True,
        include_images=True,
        include_formatting=True,
        include_tables=True,
        favor_precision=True,
        deduplicate=True,
    )
    if not markdown or not markdown.strip():
        return None
    return title, markdown.strip()


def crawl(
    start_url: str,
    path_prefix: str,
    max_pages: int,
    delay: float,
    timeout: float,
    respect_robots: bool,
) -> CrawlResult:
    domain = urlparse(start_url).netloc
    session = requests.Session()
    session.headers.update({"User-Agent": USER_AGENT, "Accept-Language": "pt-PT,pt;q=0.9"})

    rp = load_robots(session, start_url) if respect_robots else None

    start_url = normalize_url(start_url)
    queue = deque([start_url])
    visited: set[str] = set()
    result = CrawlResult()

    while queue and len(result.pages) < max_pages:
        url = queue.popleft()
        if url in visited:
            continue
        visited.add(url)

        if rp is not None and not rp.can_fetch(USER_AGENT, url):
            result.skipped.append({"url": url, "reason": "blocked by robots.txt"})
            continue

        try:
            resp = session.get(url, timeout=timeout)
        except requests.RequestException as exc:
            result.skipped.append({"url": url, "reason": f"request error: {exc}"})
            continue

        if resp.status_code != 200:
            result.skipped.append({"url": url, "reason": f"HTTP {resp.status_code}"})
            continue

        content_type = resp.headers.get("Content-Type", "")
        if "html" not in content_type:
            result.skipped.append({"url": url, "reason": f"non-HTML content-type: {content_type}"})
            continue

        html = resp.text
        print(f"[{len(result.pages) + 1}/{max_pages}] fetched {url}")

        extracted = extract_content(html, url)
        if extracted is None:
            result.skipped.append({"url": url, "reason": "no extractable content"})
        else:
            title, markdown = extracted
            result.pages.append(Page(url=url, title=title, markdown=markdown))

        for link in extract_links(html, url):
            if link not in visited and is_in_scope(link, domain, path_prefix):
                queue.append(link)

        time.sleep(delay)

    return result


def write_output(result: CrawlResult, output_dir: Path, combined_filename: str) -> None:
    output_dir.mkdir(parents=True, exist_ok=True)
    pages_dir = output_dir / "pages"
    pages_dir.mkdir(parents=True, exist_ok=True)

    combined_path = output_dir / combined_filename
    with combined_path.open("w", encoding="utf-8") as f:
        f.write("# Fidelidade – Conteúdo Institucional\n\n")
        f.write(f"_Total de páginas extraídas: {len(result.pages)}_\n\n")
        f.write("## Índice\n\n")
        for page in result.pages:
            anchor = re.sub(r"[^a-z0-9]+", "-", page.title.lower()).strip("-")
            f.write(f"- [{page.title}](#{anchor}) — `{page.url}`\n")
        f.write("\n---\n\n")

        for page in result.pages:
            f.write(f"## {page.title}\n\n")
            f.write(f"**Fonte:** {page.url}\n\n")
            f.write(page.markdown)
            f.write("\n\n---\n\n")

            slug = slugify(page.url)
            page_path = pages_dir / f"{slug}.md"
            with page_path.open("w", encoding="utf-8") as pf:
                pf.write(f"# {page.title}\n\n")
                pf.write(f"**Fonte:** {page.url}\n\n")
                pf.write(page.markdown)
                pf.write("\n")

    log_path = output_dir / "crawl-log.json"
    with log_path.open("w", encoding="utf-8") as f:
        json.dump(
            {
                "pages": [{"url": p.url, "title": p.title} for p in result.pages],
                "skipped": result.skipped,
            },
            f,
            ensure_ascii=False,
            indent=2,
        )

    print(f"\nWrote {len(result.pages)} pages.")
    print(f"Combined file: {combined_path}")
    print(f"Per-page files: {pages_dir}/")
    print(f"Crawl log: {log_path}")
    if result.skipped:
        print(f"Skipped {len(result.skipped)} URLs (see crawl-log.json for reasons).")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--start-url", default=DEFAULT_START_URL, help="Homepage/start URL of the institutional site")
    parser.add_argument(
        "--path-prefix",
        default=DEFAULT_PATH_PREFIX,
        help="Restrict crawl to URLs whose path starts with this prefix (case-insensitive). Use '' to disable.",
    )
    parser.add_argument("--max-pages", type=int, default=300, help="Safety cap on number of pages to fetch")
    parser.add_argument("--delay", type=float, default=1.0, help="Delay in seconds between requests (politeness)")
    parser.add_argument("--timeout", type=float, default=20.0, help="Per-request timeout in seconds")
    parser.add_argument("--output-dir", default="output", help="Directory to write Markdown output into")
    parser.add_argument("--combined-filename", default="fidelidade-institucional.md", help="Name of the combined Markdown file")
    parser.add_argument("--ignore-robots", action="store_true", help="Do not check robots.txt (not recommended)")
    args = parser.parse_args()

    result = crawl(
        start_url=args.start_url,
        path_prefix=args.path_prefix,
        max_pages=args.max_pages,
        delay=args.delay,
        timeout=args.timeout,
        respect_robots=not args.ignore_robots,
    )
    write_output(result, Path(args.output_dir), args.combined_filename)


if __name__ == "__main__":
    main()
