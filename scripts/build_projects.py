#!/usr/bin/env python3
"""Build the "Things I've Built" showcase from data/projects.json.

    python scripts/build_projects.py

What it does (standard library only, no dependencies):
  * injects the project tiles, the hero "currently building" status line and the
    "Tools I work with" logo strip into index.html, between the marker comments
    (<!-- PROJECTS:START --> ... <!-- PROJECTS:END -->, BUILD-BADGE, TOOLS)
  * writes one case-study page per project to projects/<slug>/index.html
  * writes sitemap.xml and robots.txt, and ensures .nojekyll exists
  * writes an SVG placeholder for every screenshot that doesn't exist yet

Screenshots: drop files named  <name>-<W>x<H>.webp  into assets/projects/<slug>/
(scripts/capture_screenshots.py does this for you). In projects.json a screenshot's
"src" is the path WITHOUT extension or size suffix, e.g.
"assets/projects/snatch/home-desktop". Every matching size becomes a srcset entry.
"""
from __future__ import annotations

import datetime as dt
import html
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data" / "projects.json"
INDEX = ROOT / "index.html"
SITE = "https://jaiwant.com"
AUTHOR = "Jaiwant Bhushan"

FRAME_DIMS = {"browser": (1440, 900), "phone": (390, 844)}
STATUS = {
    "live": ("Live", "pj-pill--live"),
    "building": ("Building", "pj-pill--building"),
    "private": ("Private tool", "pj-pill--private"),
}
STATUS_GLYPH = {"building": "◐", "private": "◆"}  # ◐ ◆ (live uses a pulsing dot)


def esc(s) -> str:
    return html.escape(str(s), quote=True)


# --------------------------------------------------------------------------- data
TOOLS: list[dict] = []


def load() -> list[dict]:
    raw = json.loads(DATA.read_text(encoding="utf-8"))
    projects = sorted(raw["projects"], key=lambda p: p.get("order", 999))
    TECH_MAP.update(raw.get("tech_icons", {}))
    TOOLS[:] = raw.get("tools", [])
    for p in projects:
        p.setdefault("category", [])
        p.setdefault("links", {})
        p.setdefault("stack", [])
        p.setdefault("facts", [])
        p.setdefault("screenshots", [])
        p.setdefault("tile", "small")
        p.setdefault("frame", "browser")
        p.setdefault("hue", 168)
        p["tags"] = sorted({p["status"], *p["category"], *(["tools"] if p["status"] == "private" else [])})
    return projects


def page_url(p: dict) -> str:
    if p.get("kind") == "anchor":
        return p.get("anchor", "#built")
    return f"/projects/{p['slug']}/"


def has_page(p: dict) -> bool:
    return bool(p.get("casestudy")) and p.get("kind") != "anchor"


# --------------------------------------------------------------------------- images
def placeholder_svg(p: dict, frame: str) -> str:
    w, h = FRAME_DIMS[frame]
    hue = p["hue"]
    initial = esc(p["name"][0].upper())
    big = int(min(w, h) * 0.5)
    small = 26 if frame == "browser" else 20
    return f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}">
<defs>
<radialGradient id="g" cx="30%" cy="20%" r="95%">
<stop offset="0" stop-color="hsl({hue} 70% 34%)"/><stop offset="0.55" stop-color="hsl({hue} 55% 14%)"/><stop offset="1" stop-color="#0a0f16"/>
</radialGradient>
</defs>
<rect width="{w}" height="{h}" fill="url(#g)"/>
<text x="50%" y="46%" text-anchor="middle" dominant-baseline="middle" font-family="'Space Grotesk','Segoe UI',Arial,sans-serif" font-weight="700" font-size="{big}" fill="hsl({hue} 80% 78%)" fill-opacity="0.9">{initial}</text>
<text x="50%" y="{int(h * 0.82)}" text-anchor="middle" font-family="'JetBrains Mono',Consolas,monospace" font-size="{small}" letter-spacing="2" fill="#a6b0ba">SCREENSHOT COMING SOON</text>
</svg>
"""


def resolve_image(p: dict, shot: dict) -> dict:
    """Find <src>-WxH.webp variants; fall back to a generated SVG placeholder."""
    frame = shot.get("frame", p["frame"])
    base = shot["src"]
    folder = ROOT / Path(base).parent
    stem = Path(base).name
    variants = []
    if folder.is_dir():
        rx = re.compile(rf"^{re.escape(stem)}-(\d+)x(\d+)\.webp$")
        for f in folder.iterdir():
            m = rx.match(f.name)
            if m:
                variants.append((int(m.group(1)), int(m.group(2)), f"/{Path(base).parent.as_posix()}/{f.name}"))
    variants.sort()
    if variants:
        stale = ROOT / f"{base}.svg"
        if stale.exists():
            stale.unlink()  # a real screenshot now exists; drop the old placeholder
        mid = variants[len(variants) // 2]
        return {
            "src": mid[2], "width": mid[0], "height": mid[1], "frame": frame, "placeholder": False,
            "srcset": ", ".join(f"{u} {w}w" for w, _, u in variants),
            "max": variants[-1][2], "alt": shot["alt"], "caption": shot.get("caption", ""),
        }
    w, h = FRAME_DIMS[frame]
    svg_path = ROOT / f"{base}.svg"
    svg_path.parent.mkdir(parents=True, exist_ok=True)
    svg_path.write_text(placeholder_svg(p, frame), encoding="utf-8")
    return {
        "src": f"/{base}.svg", "width": w, "height": h, "frame": frame, "placeholder": True,
        "srcset": "", "max": f"/{base}.svg", "alt": shot["alt"], "caption": shot.get("caption", ""),
    }


def img_tag(im: dict, sizes: str, *, eager=False, active=True, cls="") -> str:
    attrs = [f'src="{esc(im["src"])}"']
    if im["srcset"]:
        attrs += [f'srcset="{esc(im["srcset"])}"', f'sizes="{esc(sizes)}"']
    attrs += [f'width="{im["width"]}"', f'height="{im["height"]}"', f'alt="{esc(im["alt"])}"', 'decoding="async"']
    attrs += ['fetchpriority="high"'] if eager else ['loading="lazy"']
    c = (cls + (" is-active" if active else "")).strip()
    if c:
        attrs.append(f'class="{c}"')
    return "<img " + " ".join(attrs) + ">"


def display_host(p: dict) -> str:
    if p["links"].get("display_url"):
        return p["links"]["display_url"]
    live = p["links"].get("live", "")
    if live:
        return re.sub(r"^https?://", "", live).rstrip("/")
    return "localhost"


def browser_frame(p: dict, images: list[dict], sizes: str, *, eager=False, cls="") -> str:
    ar = f'{images[0]["width"]}/{images[0]["height"]}'
    imgs = "".join(img_tag(im, sizes, eager=eager and i == 0, active=i == 0) for i, im in enumerate(images))
    cycle = ' data-cycle="1"' if len(images) > 1 else ""
    return (
        f'<div class="pj-device pj-device--browser {cls}"><div class="pj-chrome" aria-hidden="true">'
        f'<span class="pj-lights"><i></i><i></i><i></i></span><span class="pj-url">{esc(display_host(p))}</span></div>'
        f'<div class="pj-screen" style="aspect-ratio:{ar}"{cycle}>{imgs}</div></div>'
    )


def phone_frame(p: dict, images: list[dict], sizes: str, *, eager=False, cls="") -> str:
    ar = f'{images[0]["width"]}/{images[0]["height"]}'
    imgs = "".join(img_tag(im, sizes, eager=eager and i == 0, active=i == 0) for i, im in enumerate(images))
    cycle = ' data-cycle="1"' if len(images) > 1 else ""
    return (
        f'<div class="pj-device pj-device--phone {cls}"><div class="pj-bezel"><span class="pj-notch" aria-hidden="true"></span>'
        f'<div class="pj-screen" style="aspect-ratio:{ar}"{cycle}>{imgs}</div></div></div>'
    )


def media_block(p: dict, *, size: str, eager=False) -> str:
    """The framed screenshot(s) for a tile (size: 'tile' or 'hero')."""
    resolved = [resolve_image(p, s) for s in p["screenshots"]]
    browsers = [r for r in resolved if r["frame"] == "browser"]
    phones = [r for r in resolved if r["frame"] == "phone"]
    duo = (p["tile"] == "feature" or size == "hero") and browsers and phones
    hue = p["hue"]
    if size == "hero":
        bs, ps = "(max-width: 900px) 92vw, 640px", "(max-width: 900px) 40vw, 220px"
    elif p["tile"] == "feature":
        bs, ps = "(max-width: 720px) 90vw, (max-width: 1100px) 60vw, 520px", "(max-width: 720px) 38vw, 190px"
    else:
        bs, ps = "(max-width: 720px) 90vw, (max-width: 1100px) 45vw, 400px", "(max-width: 720px) 44vw, 180px"
    if duo:
        inner = browser_frame(p, browsers[:1], bs, eager=eager, cls="pj-device--main") + phone_frame(
            p, phones[:1], ps, eager=eager, cls="pj-device--overlap"
        )
        kind = "duo"
    elif p["frame"] == "phone" and phones:
        inner = phone_frame(p, phones, ps, eager=eager)
        kind = "phone"
    elif browsers:
        inner = browser_frame(p, browsers, bs, eager=eager)
        kind = "browser"
    elif phones:
        inner = phone_frame(p, phones, ps, eager=eager)
        kind = "phone"
    else:
        return ""
    return f'<div class="pj-media pj-media--{kind}" style="--project-hue:{hue}">{inner}</div>'


# --------------------------------------------------------------------------- tiles
def pill(p: dict) -> str:
    label, cls = STATUS[p["status"]]
    glyph = '<i class="pj-dot" aria-hidden="true"></i>' if p["status"] == "live" else f'<span class="pj-glyph" aria-hidden="true">{STATUS_GLYPH[p["status"]]}</span>'
    return f'<span class="pj-pill {cls}">{glyph}{label}</span>'


def family_link(p: dict, by_slug: dict) -> str:
    fam = p.get("family")
    if not fam or fam.get("with") not in by_slug or not has_page(by_slug[fam["with"]]):
        return ""
    return f'<a class="pj-family" href="{page_url(by_slug[fam["with"]])}">{esc(fam["label"])} <span aria-hidden="true">→</span></a>'


def facts_html(p: dict) -> str:
    if not p["facts"]:
        return ""
    items = "".join(f'<div><dt>{esc(f["k"])}</dt><dd>{esc(f["v"])}</dd></div>' for f in p["facts"])
    return f'<dl class="pj-facts">{items}</dl>'


ICON_DIR = ROOT / "assets" / "icons" / "tech"
_ICON_CACHE: dict[str, str] = {}
TECH_MAP: dict[str, str] = {}


def icon_svg(slug: str, cls: str = "pj-tech") -> str:
    """Inline a Simple Icons logo (CC0) from assets/icons/tech/<slug>.svg; "" if the file is missing."""
    if slug not in _ICON_CACHE:
        f = ICON_DIR / f"{slug}.svg"
        m = re.search(r'<path[^>]*\sd="([^"]+)"', f.read_text(encoding="utf-8")) if f.exists() else None
        _ICON_CACHE[slug] = m.group(1) if m else ""
    d = _ICON_CACHE[slug]
    return f'<svg class="{cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="{d}"/></svg>' if d else ""


def chips_html(p: dict, limit=5) -> str:
    return '<ul class="pj-chips" aria-label="Stack">' + "".join(
        f"<li>{icon_svg(TECH_MAP[s]) if s in TECH_MAP else ''}{esc(s)}</li>" for s in p["stack"][:limit]) + "</ul>"


def tools_html(tools: list[dict]) -> str:
    items = "".join(f'<li>{icon_svg(t["icon"], "tool-logo")}<span>{esc(t["name"])}</span></li>' for t in tools)
    return f'<ul class="tools-strip" aria-label="Tools I work with">{items}</ul>'


def actions_html(p: dict, *, tile=True) -> str:
    L = p["links"]
    out = []
    cta = p.get("cta")
    if p.get("kind") == "anchor":
        out.append(f'<a class="pj-btn pj-btn--primary" href="{esc(p["anchor"])}">{esc(cta or "Try it live")} <span aria-hidden="true">↑</span></a>')
    elif L.get("live"):
        label = cta or "Visit"
        extra = "" if cta else ' <span aria-hidden="true">↗</span>'
        arrow = ' <span aria-hidden="true">→</span>' if cta else extra
        primary = " pj-btn--primary" if (cta or p["slug"] == "steering-club") else ""
        out.append(f'<a class="pj-btn{primary}" href="{esc(L["live"])}" target="_blank" rel="noopener">{esc(label)}{arrow}<span class="sr-only"> (opens in a new tab)</span></a>')
    if L.get("store"):
        out.append(f'<a class="pj-btn" href="{esc(L["store"])}" target="_blank" rel="noopener">Google Play <span aria-hidden="true">↗</span><span class="sr-only"> (opens in a new tab)</span></a>')
    if L.get("code"):
        out.append(f'<a class="pj-btn" href="{esc(L["code"])}" target="_blank" rel="noopener">Code <span aria-hidden="true">↗</span><span class="sr-only"> (opens in a new tab)</span></a>')
    if has_page(p):
        out.append(f'<a class="pj-btn pj-btn--text" href="{page_url(p)}" aria-label="{esc(p["name"])} case study">Case study <span aria-hidden="true">→</span></a>')
    if not L.get("live") and not L.get("store") and L.get("note") and p.get("kind") != "anchor":
        out.append(f'<span class="pj-note">{esc(L["note"])}</span>')
    return f'<div class="pj-actions">{"".join(out)}</div>' if out else ""


def tile_html(p: dict, by_slug: dict, idx: int) -> str:
    media = media_block(p, size="tile")
    linked = has_page(p) or p.get("kind") == "anchor"
    title = f'<a class="pj-stretch" href="{page_url(p)}">{esc(p["name"])}</a>' if linked else esc(p["name"])
    fam = family_link(p, by_slug)
    meta = f'<div class="pj-meta">{pill(p)}{fam}</div>'
    hook = f'<p class="pj-hook">{esc(p["hook"])}</p>'
    cls = f'pj-tile pj-tile--{p["tile"]}' + (" pj-tile--cta" if p.get("cta") and p["slug"] == "snatch" else "") + (" pj-tile--linked" if linked else "")
    return (
        f'<article class="{cls}" data-tags="{" ".join(p["tags"])}" data-slug="{p["slug"]}" '
        f'style="--project-hue:{p["hue"]};--i:{idx}">'
        f'<div class="pj-inner">{media}'
        f'<div class="pj-body">{meta}<h3 class="pj-title">{title}</h3>{hook}'
        f"{facts_html(p)}{chips_html(p)}{actions_html(p)}</div></div></article>"
    )


def section_html(projects: list[dict]) -> str:
    by_slug = {p["slug"]: p for p in projects}
    tiles = "\n".join(tile_html(p, by_slug, i) for i, p in enumerate(projects))
    return f"""<section class="projects-section container" id="built" aria-labelledby="builtHeading">
    <div class="section-head pj-fade">
      <p class="section-tag">Side projects</p>
      <h2 id="builtHeading">Things I've built.</h2>
      <p class="pj-lede">Apps and tools I design, build and launch on my own time. Open any tile for a short write-up: the problem, what I built, and the trade-offs I chose.</p>
    </div>
    <div class="pj-grid" id="pjGrid">
{tiles}
    </div>
  </section>"""


def hero_badge(projects: list[dict]) -> str:
    cur = next((p for p in projects if p.get("currently_building")), None)
    if not cur:
        return ""
    return (
        f'<a class="status" href="{page_url(cur)}">'
        f'<span class="status-dot" aria-hidden="true"></span>Currently building: {esc(cur["name"])}</a>'
    )


# --------------------------------------------------------------------------- case pages
def og_image(p: dict) -> str:
    f = ROOT / "assets" / "projects" / p["slug"] / "og.jpg"
    return f"{SITE}/assets/projects/{p['slug']}/og.jpg" if f.exists() else f"{SITE}/assets/logo.png"


def arch_html(p: dict) -> str:
    lanes = p.get("architecture") or []
    if not lanes:
        return ""
    if lanes and isinstance(lanes[0], dict) and "label" in lanes[0]:
        lanes = [{"title": "", "nodes": lanes}]
    out = []
    for lane in lanes:
        nodes = []
        for i, n in enumerate(lane["nodes"]):
            if i:
                nodes.append('<li class="pj-arrow" aria-hidden="true"></li>')
            note = f'<span class="pj-node-note">{esc(n["note"])}</span>' if n.get("note") else ""
            nodes.append(f'<li class="pj-node"><span class="pj-node-label">{esc(n["label"])}</span>{note}</li>')
        title = f'<p class="pj-lane-title">{esc(lane["title"])}</p>' if lane.get("title") else ""
        out.append(f'<div class="pj-lane">{title}<ol class="pj-flow">{"".join(nodes)}</ol></div>')
    return "".join(out)


def page_html(p: dict, projects: list[dict]) -> str:
    by_slug = {q["slug"]: q for q in projects}
    pages = [q for q in projects if has_page(q)]
    i = pages.index(p)
    prev_p, next_p = pages[i - 1], pages[(i + 1) % len(pages)]
    url = f"{SITE}/projects/{p['slug']}/"
    title = f'{p["name"]} — case study | {AUTHOR}'
    desc = p["hook"] if len(p["hook"]) <= 155 else p["hook"][:152].rstrip() + "…"
    og = og_image(p)
    resolved = [resolve_image(p, s) for s in p["screenshots"]]
    L = p["links"]

    def sec(tag, heading, body):
        return f'<section class="pj-sec container" style="--project-hue:{p["hue"]}"><div class="pj-sec-inner pj-fade"><p class="section-tag">{tag}</p><h2>{heading}</h2>{body}</div></section>'

    parts = []
    if p.get("problem"):
        parts.append(sec("The problem", "Why it exists", f'<p class="pj-prose">{esc(p["problem"])}</p>'))
    if p.get("built"):
        parts.append(sec("What I built", "What it does", '<ul class="pj-list">' + "".join(f"<li>{esc(b)}</li>" for b in p["built"]) + "</ul>"))
    if p.get("architecture"):
        parts.append(sec("How it works", "The moving parts", f'<div class="pj-arch">{arch_html(p)}</div>'))
    if p.get("decisions"):
        parts.append(sec("Decisions and trade-offs", "What I chose, and what it cost",
                         '<ol class="pj-decisions">' + "".join(f"<li>{esc(d)}</li>" for d in p["decisions"]) + "</ol>"))
    if resolved:
        btns = []
        for n, im in enumerate(resolved):
            thumb = img_tag(im, "(max-width: 720px) 90vw, 360px", active=False)
            cap = f'<span class="pj-cap">{esc(im["caption"])}</span>' if im["caption"] else ""
            btns.append(
                f'<li><button type="button" class="pj-shot pj-shot--{im["frame"]}" data-index="{n}" data-full="{esc(im["max"])}" '
                f'data-alt="{esc(im["alt"])}" data-caption="{esc(im["caption"])}" data-w="{im["width"]}" data-h="{im["height"]}" aria-label="Open screenshot {n + 1} of {len(resolved)}: {esc(im["caption"] or im["alt"])}">{thumb}{cap}</button></li>'
            )
        parts.append(sec("Gallery", "Screenshots", f'<ul class="pj-gallery">{"".join(btns)}</ul>'))
    if p.get("next"):
        parts.append(sec("What's next", "Where it goes from here", '<ul class="pj-list">' + "".join(f"<li>{esc(b)}</li>" for b in p["next"]) + "</ul>"))

    btn = []
    if L.get("live"):
        label = p.get("cta") or "Visit"
        btn.append(f'<a class="pj-btn pj-btn--primary" href="{esc(L["live"])}" target="_blank" rel="noopener">{esc(label)} <span aria-hidden="true">→</span><span class="sr-only"> (opens in a new tab)</span></a>')
    if L.get("store"):
        btn.append(f'<a class="pj-btn" href="{esc(L["store"])}" target="_blank" rel="noopener">Google Play <span aria-hidden="true">↗</span></a>')
    if L.get("code"):
        btn.append(f'<a class="pj-btn" href="{esc(L["code"])}" target="_blank" rel="noopener">Code <span aria-hidden="true">↗</span><span class="sr-only"> (opens in a new tab)</span></a>')
    if not btn and L.get("note"):
        btn.append(f'<span class="pj-note">{esc(L["note"])}</span>')
    note = f'<p class="pj-linknote">{esc(L["note"])}</p>' if L.get("live") and L.get("note") else ""
    fam = family_link(p, by_slug)
    hero_media = media_block(p, size="hero", eager=True)

    def nav_card(q, label):
        return (f'<a class="pj-pn" href="{page_url(q)}" style="--project-hue:{q["hue"]}"><span class="pj-pn-label">{label}</span>'
                f'<span class="pj-pn-name">{esc(q["name"])}</span><span class="pj-pn-hook">{esc(q["hook"])}</span></a>')

    prevnext = ""
    if len(pages) > 1:
        prevnext = (f'<nav class="pj-prevnext container" aria-label="More projects">{nav_card(prev_p, "← Previous project")}'
                    f'{nav_card(next_p, "Next project →")}</nav>')

    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="theme-color" content="#05070b">
<title>{esc(title)}</title>
<meta name="description" content="{esc(desc)}">
<link rel="canonical" href="{url}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="{AUTHOR}">
<meta property="og:title" content="{esc(p['name'])} — a project by {AUTHOR}">
<meta property="og:description" content="{esc(desc)}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{og}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="{esc(resolved[0]['alt'] if resolved else p['name'])}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{esc(title)}">
<meta name="twitter:description" content="{esc(desc)}">
<meta name="twitter:image" content="{og}">
<link rel="icon" type="image/png" sizes="256x256" href="/assets/favicon-emblem.png">
<link rel="icon" type="image/png" sizes="64x64" href="/assets/favicon-64.png">
<link rel="apple-touch-icon" href="/assets/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;600;700&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/css/style.css">
<link rel="stylesheet" href="/css/projects.css">
</head>
<body class="pj-page">
<a class="pj-skip" href="#main">Skip to content</a>
<header class="pj-nav">
  <div class="pj-nav-inner">
    <a href="/" class="logo" aria-label="Jaiwant Bhushan, home"><img src="/assets/logo-emblem.png" alt="" class="logo-mark" width="34" height="34"><span class="logo-word">Jaiwant<span class="logo-dot">.</span></span></a>
    <nav class="pj-nav-links" aria-label="Site"><a href="/#built">All projects</a><a href="/#contact" class="nav-cta">Get in touch</a></nav>
  </div>
</header>
<main id="main">
  <section class="pj-hero container" style="--project-hue:{p['hue']}">
    <a class="pj-back" href="/#built"><span aria-hidden="true">←</span> All projects</a>
    <div class="pj-hero-grid">
      <div class="pj-hero-copy pj-fade">
        <div class="pj-meta">{pill(p)}{fam}</div>
        <h1>{esc(p['name'])}</h1>
        <p class="pj-hero-hook">{esc(p['hook'])}</p>
        {facts_html(p)}
        {chips_html(p, 6)}
        <div class="pj-actions">{"".join(btn)}</div>
        {note}
      </div>
      <div class="pj-hero-media pj-fade">{hero_media}</div>
    </div>
  </section>
  {"".join(parts)}
  {prevnext}
</main>
<footer class="pj-footer container">
  <p>© 2026 {AUTHOR}. A personal project, unrelated to my day job. Technology logos by <a href="https://simpleicons.org" target="_blank" rel="noopener">Simple Icons</a> (CC0); trademarks belong to their owners.</p>
  <p><a href="/">jaiwant.com</a> · <a href="/#contact">Get in touch</a></p>
</footer>
<dialog class="pj-lightbox" id="pjLightbox" aria-label="Screenshot viewer">
  <div class="pj-lb-inner">
    <button type="button" class="pj-lb-btn pj-lb-close" id="pjLbClose" aria-label="Close viewer">✕</button>
    <button type="button" class="pj-lb-btn pj-lb-prev" id="pjLbPrev" aria-label="Previous screenshot">‹</button>
    <figure><img id="pjLbImg" alt="" decoding="async"><figcaption id="pjLbCap"></figcaption></figure>
    <button type="button" class="pj-lb-btn pj-lb-next" id="pjLbNext" aria-label="Next screenshot">›</button>
  </div>
</dialog>
<script src="/js/projects.js" defer></script>
</body>
</html>
"""


# --------------------------------------------------------------------------- output
def inject(text: str, name: str, payload: str) -> str:
    rx = re.compile(rf"(<!-- {name}:START[^>]*-->)(.*?)(<!-- {name}:END -->)", re.S)
    if not rx.search(text):
        sys.exit(f"index.html is missing the <!-- {name}:START --> / <!-- {name}:END --> markers")
    return rx.sub(lambda m: f"{m.group(1)}\n{payload}\n{m.group(3)}", text, count=1)


def main() -> None:
    projects = load()
    text = INDEX.read_text(encoding="utf-8")
    text = inject(text, "PROJECTS", section_html(projects))
    text = inject(text, "BUILD-BADGE", hero_badge(projects))
    text = inject(text, "TOOLS", tools_html(TOOLS))
    INDEX.write_text(text, encoding="utf-8", newline="\n")

    made = []
    for p in projects:
        if not has_page(p):
            continue
        out = ROOT / "projects" / p["slug"] / "index.html"
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(page_html(p, projects), encoding="utf-8", newline="\n")
        made.append(p["slug"])

    today = dt.date.today().isoformat()
    urls = [f"{SITE}/"] + [f"{SITE}/projects/{s}/" for s in made]
    sm = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    for u in urls:
        sm.append(f"  <url><loc>{u}</loc><lastmod>{today}</lastmod></url>")
    sm.append("</urlset>")
    (ROOT / "sitemap.xml").write_text("\n".join(sm) + "\n", encoding="utf-8", newline="\n")
    (ROOT / "robots.txt").write_text(f"User-agent: *\nAllow: /\n\nSitemap: {SITE}/sitemap.xml\n", encoding="utf-8", newline="\n")
    nj = ROOT / ".nojekyll"
    if not nj.exists():
        nj.write_text("", encoding="utf-8")

    print(f"Built {len(projects)} tiles, {len(made)} case-study pages: {', '.join(made)}")


if __name__ == "__main__":
    main()
