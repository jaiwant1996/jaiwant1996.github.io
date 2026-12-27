#!/usr/bin/env python3
"""Build the generated parts of jaiwant.com from the files in data/.

    python scripts/build_projects.py

Standard library only. It:
  * fills the marked blocks in index.html (<!-- NAME:START --> ... <!-- NAME:END -->):
      PHOTO     assets/profile-photo.jpg if it exists, otherwise assets/profile.jpg
      WORK      client case cards, from data/work.json
      PROJECTS  project cards, from data/projects.json
      QUOTES    recommendations from data/work.json (nothing at all when there are none)
      METHOD, ABOUT, CAPS, BEYOND   the sections about you, from data/profile.json
  * writes /work/<slug>/, /projects/<slug>/, 404.html, sitemap.xml, robots.txt, .nojekyll
  * adds the cost model (data/cost.json) to any project with "cost_model": true

Never edit the marked blocks or the generated pages by hand: edit data/ and run this again.

Screenshots: files named <name>-<W>x<H>.webp in assets/projects/<slug>/
(scripts/capture_screenshots.py makes them). In projects.json a screenshot's "src" is the
path without extension or size, and every matching size becomes a srcset entry.
Diagrams: one inline SVG per case in assets/work/<slug>.svg.
"""
from __future__ import annotations

import datetime as dt
import html
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE = "https://jaiwant.com"
AUTHOR = "Jaiwant Bhushan"
LINKEDIN = "https://www.linkedin.com/in/jaiwant/"
GITHUB = "https://github.com/jaiwant1996/"
SOUNDCLOUD = "https://soundcloud.com/jaiwant96"

FRAME_DIMS = {"browser": (1440, 900), "phone": (390, 844)}
STATUS = {"live": "Live", "early": "Live, early version", "building": "Still being built", "private": "Private tool"}
NEW_TAB = '<span class="sr-only"> (opens in a new tab)</span>'


def esc(s) -> str:
    return html.escape(str(s), quote=True)


def read_json(name: str, default):
    f = ROOT / "data" / name
    return json.loads(f.read_text(encoding="utf-8")) if f.exists() else default


def write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8", newline="\n")


def ext(url: str, label: str, cls: str = "") -> str:
    c = f' class="{cls}"' if cls else ""
    return f'<a{c} href="{esc(url)}" target="_blank" rel="noopener">{esc(label)}{NEW_TAB}</a>'


def ul(items: list, cls: str = "list") -> str:
    return f'<ul class="{cls}">' + "".join(f"<li>{esc(i)}</li>" for i in items) + "</ul>"


# --------------------------------------------------------------------------- images
def shot_images(shot: dict, frame: str) -> dict | None:
    """Find <src>-WxH.webp variants of a screenshot."""
    base = Path(shot["src"])
    rx = re.compile(rf"^{re.escape(base.name)}-(\d+)x(\d+)\.webp$")
    folder = ROOT / base.parent
    found = []
    if folder.is_dir():
        for f in folder.iterdir():
            m = rx.match(f.name)
            if m:
                found.append((int(m.group(1)), int(m.group(2)), f"/{base.parent.as_posix()}/{f.name}"))
    if not found:
        print(f"  missing screenshot: {shot['src']}")
        return None
    found.sort()
    mid = found[len(found) // 2]
    return {"src": mid[2], "width": mid[0], "height": mid[1], "frame": frame, "max": found[-1][2],
            "srcset": ", ".join(f"{u} {w}w" for w, _, u in found),
            "alt": shot["alt"], "caption": shot.get("caption", "")}


def images_of(p: dict) -> list[dict]:
    out = (shot_images(s, s.get("frame", p.get("frame", "browser"))) for s in p.get("screenshots", []))
    return [i for i in out if i]


def img_tag(im: dict, sizes: str, *, eager: bool = False) -> str:
    load = 'fetchpriority="high"' if eager else 'loading="lazy"'
    return (f'<img src="{esc(im["src"])}" srcset="{esc(im["srcset"])}" sizes="{esc(sizes)}" '
            f'width="{im["width"]}" height="{im["height"]}" alt="{esc(im["alt"])}" decoding="async" {load}>')


def device(im: dict, host: str, sizes: str, *, eager: bool = False) -> str:
    """A screenshot inside a plain CSS frame."""
    ratio = f'style="aspect-ratio:{im["width"]}/{im["height"]}"'
    if im["frame"] == "phone":
        return f'<div class="device device--phone"><div class="screen" {ratio}>{img_tag(im, sizes, eager=eager)}</div></div>'
    return (f'<div class="device device--browser"><div class="chrome" aria-hidden="true"><i></i><i></i><i></i>'
            f'<span>{esc(host)}</span></div><div class="screen" {ratio}>{img_tag(im, sizes, eager=eager)}</div></div>')


def media(p: dict, *, eager: bool = False, name: str = "") -> str:
    """Browser screenshot, with a phone overlapping it when the project has both."""
    ims = images_of(p)
    browser = next((i for i in ims if i["frame"] == "browser"), None)
    phone = next((i for i in ims if i["frame"] == "phone"), None)
    host = re.sub(r"^https?://", "", p["links"].get("live", "")).rstrip("/") or p["links"].get("display_url", "")
    parts = []
    if browser:
        parts.append(device(browser, host, "(max-width: 760px) 90vw, 560px", eager=eager))
    if phone and (p.get("tile") == "lead" or not browser):
        parts.append(device(phone, host, "(max-width: 760px) 30vw, 180px", eager=eager))
    if not parts:
        return ""
    kind = "duo" if len(parts) == 2 else "single"
    style = f' style="view-transition-name:{name}"' if name else ""
    return f'<div class="media media--{kind}"{style}>{"".join(parts)}</div>'


def diagram(slug: str) -> str:
    f = ROOT / "assets" / "work" / f"{slug}.svg"
    return f.read_text(encoding="utf-8").strip() if f.exists() else ""


def photo_html() -> str:
    real = ROOT / "assets" / "profile-photo.jpg"
    src = "assets/profile-photo.jpg" if real.exists() else "assets/profile.jpg"
    alt = f"{AUTHOR}" if real.exists() else f"Pencil sketch of {AUTHOR}"
    return f'<img class="portrait" src="{src}" alt="{alt}" width="720" height="720" loading="lazy" decoding="async">'


# --------------------------------------------------------------------------- home blocks
def work_cards(work: dict) -> str:
    cards = []
    for c in work.get("cases", []):
        url = f"/work/{c['slug']}/"
        cards.append(
            f'<article class="case">\n'
            f'<div class="case-text"><p class="case-client">{esc(c["client"])}</p>'
            f'<h3><a class="stretch" href="{url}">{esc(c["title"])}</a></h3>'
            f'<p><strong>The problem.</strong> {esc(c["problem"])}</p>'
            f'<p><strong>What I did.</strong> {esc(c["summary"])}</p>'
            f'<p class="more" aria-hidden="true">Read the case study</p></div>\n'
            f'<figure class="case-figure" style="view-transition-name:wk-{c["slug"]}">{diagram(c["slug"])}</figure>\n'
            f"</article>"
        )
    if work.get("also"):
        cards.append(f'<p class="work-also">{esc(work["also"])}</p>')
    return "\n".join(cards)


def status_html(p: dict) -> str:
    return f'<span class="status status--{p["status"]}">{STATUS[p["status"]]}</span>'


def card_links(p: dict) -> str:
    L, out = p["links"], []
    out.append(f'<a href="/projects/{p["slug"]}/" aria-label="How {esc(p["name"])} works">How it works</a>')
    if L.get("live"):
        out.append(ext(L["live"], p.get("cta", "Open it")))
    if L.get("code"):
        out.append(ext(L["code"], "Code"))
    if p.get("cost_model") and (ROOT / "data" / "cost.json").exists():
        out.append(f'<a href="/projects/{p["slug"]}/#cost">What does it cost to run?</a>')
    return f'<p class="links">{"".join(out)}</p>'


def project_cards(projects: list[dict]) -> str:
    def card(p: dict) -> str:
        return (f'<article class="project project--{p["tile"]}">\n'
                f'{media(p, name="pj-" + p["slug"])}\n'
                f'<div class="project-text"><h3><a class="stretch" href="/projects/{p["slug"]}/">{esc(p["name"])}</a></h3>'
                f'{status_html(p)}<p>{esc(p["hook"])}</p>{card_links(p)}</div>\n</article>')

    out = [card(p) for p in projects if p["tile"] == "lead"]
    side = [card(p) for p in projects if p["tile"] == "side"]
    if side:
        out.append('<div class="project-pair">\n' + "\n".join(side) + "\n</div>")
    also = [f'<a href="/projects/{p["slug"]}/">{esc(p["name"])}</a>' for p in projects if p["tile"] == "also"]
    if also:
        out.append(f'<p class="also">Also built: {", ".join(also)}, a Vedic astrology chart tool.</p>')
    return "\n".join(out)


def quotes_html(work: dict) -> str:
    """Up to two recommendations, only with confirmed permission. Empty string means no section."""
    ok = [q for q in work.get("recommendations", []) if q.get("permission") is True and q.get("quote") and q.get("name")][:2]
    if not ok:
        return ""
    items = "".join(
        f'<figure class="quote"><blockquote><p>{esc(q["quote"])}</p></blockquote>'
        f'<figcaption>{esc(q["name"])}{", " + esc(q["role"]) if q.get("role") else ""}</figcaption></figure>'
        for q in ok)
    return f'<section class="section wrap quotes" aria-labelledby="quotesHeading"><h2 id="quotesHeading">What people I\'ve worked with say</h2><div class="quote-grid">{items}</div></section>'


def method_html(m: dict) -> str:
    """The four-step method. js/home.js and js/system.js bring the drawing to life."""
    if not m:
        return ""
    steps = "".join(
        f'<li class="step" data-mode="{esc(s["mode"])}"><span class="step-n" aria-hidden="true">{n}</span>'
        f'<h3>{esc(s["title"])}</h3><p>{esc(s["text"])}</p><p class="step-proof">{esc(s["proof"])}</p></li>'
        for n, s in enumerate(m["steps"], 1))
    tabs = "".join(f'<button type="button" class="chip" aria-pressed="{"true" if n == 0 else "false"}">{esc(s["title"])}</button>'
                   for n, s in enumerate(m["steps"]))
    also = "".join(f'<div><h3>{esc(a["title"])}</h3><p>{a["html"]}</p></div>' for a in m.get("also", []))
    return f"""<section class="section method" id="approach" aria-labelledby="methodHeading">
<div class="wrap">
  <h2 id="methodHeading">{esc(m["heading"])}</h2>
  <p class="lede">{esc(m["lede"])}</p>
  <div class="method-grid">
    <figure class="method-visual"><canvas data-system="method" aria-hidden="true"></canvas><figcaption>{esc(m["note"])}</figcaption></figure>
    <div class="method-tabs" role="group" aria-label="Steps" hidden>{tabs}</div>
    <ol class="method-steps">{steps}</ol>
  </div>
  <div class="method-also">{also}</div>
</div>
</section>"""


def about_html(a: dict) -> str:
    if not a:
        return ""
    text = "".join(f"<p>{esc(x)}</p>" for x in a["paragraphs"])
    items = []
    for t in a["timeline"]:
        more = ""
        if t.get("more"):
            li = "".join(f'<li><a href="{esc(x["url"])}">{esc(x["text"])}</a></li>' if x.get("url") else f'<li>{esc(x["text"])}</li>'
                         for x in t["more"])
            more = f'<details><summary>{esc(t["more_label"])}</summary><ul class="list">{li}</ul></details>'
        body = f'<p>{esc(t["text"])}</p>' if t.get("text") else ""
        items.append(f'<li><p class="t-when">{esc(t["when"])}</p><div><h3>{esc(t["title"])}</h3>'
                     f'<p class="t-place">{esc(t["place"])}</p>{body}{more}</div></li>')
    return f"""<section class="section wrap about" id="about" aria-labelledby="aboutHeading">
  <h2 id="aboutHeading">{esc(a["heading"])}</h2>
  <div class="about-grid">
    <div class="about-text">{text}</div>
    {photo_html()}
  </div>
  <ol class="timeline">{"".join(items)}</ol>
  <p class="small certs">{esc(a["certifications"])}</p>
</section>"""


def caps_html(c: dict) -> str:
    """Capabilities, each tagged with where it was used, so a visitor can filter."""
    if not c:
        return ""
    where = c["where"]
    buttons = '<button type="button" class="chip" data-where="" aria-pressed="true">All</button>' + "".join(
        f'<button type="button" class="chip" data-where="{k}" aria-pressed="false">{esc(v)}</button>' for k, v in where.items())
    groups = []
    for g in c["groups"]:
        items = []
        for i in g["items"]:
            said = ", ".join(where[w] for w in i["in"])
            sr = f'<span class="sr-only"> (used in: {esc(said)})</span>' if said else ""
            items.append(f'<li data-in="{" ".join(i["in"])}">{esc(i["name"])}{sr}</li>')
        groups.append(f'<div class="cap-group"><h3>{esc(g["title"])}</h3><ul>{"".join(items)}</ul></div>')
    return f"""<section class="section section--tint caps" id="skills" aria-labelledby="capsHeading">
<div class="wrap">
  <h2 id="capsHeading">{esc(c["heading"])}</h2>
  <p class="lede caps-lede" hidden>{esc(c["lede"])}</p>
  <div class="caps-filter" role="group" aria-label="Show skills used in" hidden>{buttons}</div>
  <p class="sr-only" id="capsStatus" role="status"></p>
  <div class="cap-grid">{"".join(groups)}</div>
</div>
</section>"""


def beyond_html(b: dict) -> str:
    if not b:
        return ""
    items = "".join(f'<div class="beyond-item"><h3>{esc(i["title"])}</h3><p>{i["html"]}</p></div>' for i in b["items"])
    return f"""<section class="section wrap beyond" id="outside" aria-labelledby="outsideHeading">
  <h2 id="outsideHeading">{esc(b["heading"])}</h2>
  <div class="beyond-grid">{items}</div>
</section>"""


# --------------------------------------------------------------------------- page shell
THEME_BOOT = ("<script>document.documentElement.classList.add('js');"
              "try{var t=localStorage.getItem('theme');if(t)document.documentElement.setAttribute('data-theme',t)}catch(e){}</script>")

SUN_MOON = ('<svg class="sun" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.2"/>'
            '<path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/></svg>'
            '<svg class="moon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z"/></svg>')


def head(title: str, desc: str, path: str, og: str, og_alt: str, *, og_type: str = "article", extra: str = "") -> str:
    url = SITE + path
    canonical = f'<link rel="canonical" href="{url}">\n' if path else ""
    return f"""<!DOCTYPE html>
<html lang="en-GB">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="theme-color" content="#13295C" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#0A1533" media="(prefers-color-scheme: dark)">
<title>{esc(title)}</title>
<meta name="description" content="{esc(desc)}">
{canonical}<meta property="og:type" content="{og_type}">
<meta property="og:site_name" content="{AUTHOR}">
<meta property="og:title" content="{esc(title)}">
<meta property="og:description" content="{esc(desc)}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{og}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="{esc(og_alt)}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" type="image/png" sizes="256x256" href="/assets/favicon-emblem.png">
<link rel="icon" type="image/png" sizes="64x64" href="/assets/favicon-64.png">
<link rel="apple-touch-icon" href="/assets/apple-touch-icon.png">
<link rel="preload" href="/assets/fonts/source-sans-3.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/assets/fonts/newsreader.woff2" as="font" type="font/woff2" crossorigin>
{THEME_BOOT}
<link rel="stylesheet" href="/css/style.css">
<link rel="stylesheet" href="/css/projects.css">
{extra}</head>"""


def site_header() -> str:
    return f"""<a class="skip" href="#main">Skip to content</a>
<header class="site-head">
  <div class="wrap head-row">
    <a class="brand" href="/"><img src="/assets/logo-emblem.png" alt="" width="32" height="32">Jaiwant<span class="sr-only"> Bhushan, home</span></a>
    <nav class="nav" id="navMenu" aria-label="Main">
      <ul><li><a href="/#work">Work</a></li><li><a href="/#approach">Approach</a></li><li><a href="/#built">Built</a></li><li><a href="/#about">About</a></li><li><a href="/#contact">Contact</a></li></ul>
    </nav>
    <button class="icon-btn" id="themeBtn" type="button" aria-label="Switch between light and dark">{SUN_MOON}</button>
    <a class="btn btn-small" href="/assets/resume.pdf" download>Résumé</a>
    <button class="icon-btn nav-toggle" id="navToggle" type="button" aria-label="Menu" aria-expanded="false" aria-controls="navMenu"><span></span></button>
  </div>
</header>"""


def site_footer(note: str) -> str:
    return f"""<footer class="site-foot wrap">
  <p>{esc(note)}</p>
  <p class="links">{ext(LINKEDIN, "LinkedIn")}{ext(GITHUB, "GitHub")}{ext(SOUNDCLOUD, "SoundCloud")}</p>
</footer>"""


def section(heading: str, body: str, *, anchor: str = "", cls: str = "") -> str:
    a = f' id="{anchor}"' if anchor else ""
    return f'<section class="doc-sec {cls}"{a}><h2>{esc(heading)}</h2>{body}</section>'


def pager(items: list[tuple[str, str]], label: str) -> str:
    links = "".join(f'<a href="{url}">{esc(text)}</a>' for url, text in items)
    return f'<nav class="pager" aria-label="{label}">{links}</nav>'


# --------------------------------------------------------------------------- client case pages
def case_page(c: dict, cases: list[dict]) -> str:
    facts = [("Client", c.get("client")), ("My role", c.get("role")), ("Team", c.get("team")),
             ("Dates", c.get("dates")), ("Outcome", c.get("outcome"))]
    summary = "".join(f"<div><dt>{k}</dt><dd>{esc(v)}</dd></div>" for k, v in facts if v)
    fig = diagram(c["slug"])

    parts = []
    if c.get("situation"):
        parts.append(section(c["situation_heading"], "".join(f"<p>{esc(x)}</p>" for x in c["situation"])))
    if fig:
        scene = ""
        if c.get("flow"):                              # 3D version, built by js/three/flow.js
            flow_json = json.dumps(c["flow"], ensure_ascii=False).replace("</", "<\\/")
            scene = f'<script type="application/json">{flow_json}</script>'
        attr = ' data-scene="flow"' if scene else ""
        parts.append(section(c["diagram_heading"],
                             f'<figure class="doc-figure"{attr} style="view-transition-name:wk-{c["slug"]}">{fig}{scene}'
                             f'<figcaption>{esc(c["diagram_caption"])}</figcaption></figure>'))
    if c.get("did"):
        parts.append(section(c["did_heading"], ul(c["did"])))
    general = "General background, not findings or details from this client."
    if c.get("background"):
        terms = "".join(f'<div><dt>{esc(i["term"])}</dt><dd>{esc(i["text"])}</dd></div>' for i in c["background"]["items"])
        parts.append(section(c["background"]["heading"], f'<p class="note">{general}</p><dl class="terms">{terms}</dl>'))
    if c.get("questions"):
        parts.append(section(c["questions"]["heading"], f'<p class="note">{general}</p>' + ul(c["questions"]["items"])))
    if c.get("team_did"):
        parts.append(section("What the rest of the team did", ul(c["team_did"])))
    for j in c.get("judgement", []):
        body = ul(j["options"]) if j.get("options") else ""
        body += f'<p><strong>What we chose.</strong> {esc(j["chose"])}</p><p><strong>Why.</strong> {esc(j["why"])}</p>'
        parts.append(section(j["question"], body))
    if c.get("led_to"):
        parts.append(section("What the work led to", f'<p>{esc(c["led_to"])}</p>'))
    if c.get("differently"):
        parts.append(section("What I would do differently", f'<p>{esc(c["differently"])}</p>'))

    others = [(f"/work/{o['slug']}/", f"Next case: {o['title']}") for o in cases if o is not c][:1]
    title = f"{c['title']} | {AUTHOR}"
    og_file = ROOT / "assets" / "work" / f"{c['slug']}.jpg"
    og = f"{SITE}/assets/work/{c['slug']}.jpg" if og_file.exists() else f"{SITE}/assets/og-home.jpg"
    path = f"/work/{c['slug']}/"
    return f"""{head(title, c["description"], path, og, c["title"])}
<body>
{site_header()}
<main id="main" class="wrap doc">
  <div class="doc-head">
  <p class="back"><a href="/#work">All client work</a></p>
  <h1>{esc(c["title"])}</h1>
  </div>
  <dl class="summary">{summary}</dl>
  {"".join(parts)}
  {pager(others + [("/#contact", "Ask me about this work")], "More")}
</main>
{site_footer("Client names and details are left out on purpose.")}
<script src="/js/main.js" defer></script>
<script src="/js/scenes.js" defer></script>
</body>
</html>
"""


# --------------------------------------------------------------------------- cost model
def cost_section(cost: dict) -> str:
    prov, server, a = cost["provider"], cost["server"], cost["assume"]
    drivers = "".join(
        f'<label><input type="radio" name="drivers" value="{n}"{" checked" if n == a["default_drivers"] else ""}><span>{n:,}</span></label>'
        for n in a["driver_options"])
    plans = "".join(
        f"<tr><th scope=\"row\">{esc(pl['name'])}</th><td>${pl['fee']}</td><td>{pl['minutes']:,}</td>"
        f"<td>{'$' + format(pl['per_min'], '.4f') if pl['per_min'] else 'No extra allowed'}</td>"
        f"<td>{pl['gb']:,} GB</td><td>{'$' + format(pl['per_gb'], '.2f') if pl['per_gb'] else 'No extra allowed'}</td>"
        f"<td>{pl['concurrent']:,}</td></tr>" for pl in prov["plans"])
    notes = [
        f"A month is {a['days']} days.",
        "A provider bills for every minute a driver is connected to a room, whether they are talking or listening.",
        f"Each connected phone receives about {a['kbps']} kilobits of audio a second.",
        f"The day's use is packed into {a['busy_hours']} busy hours, which sets how many are connected at once.",
        f"One server handles {server['capacity']} connected drivers. This is an estimate, not a measured figure: LiveKit's published test has a 16-processor server sending audio to 3,000 listeners.",
        f"The server is a {server['name']} at ${server['fee']} a month, with {server['gb']:,} GiB of outgoing data included, then ${server['per_gb']:.2f} per GiB.",
        "Not counted: my own time, text messages for sign-in codes, the app's database, taxes, and the extra pieces needed to join several servers together.",
    ]
    sources = "".join(f'<li>{ext(s["url"], s["label"])}</li>' for s in cost["sources"])
    data = json.dumps(cost).replace("</", "<\\/")
    return f"""<section class="doc-sec cost" id="cost" aria-labelledby="costHeading" data-scene="cost">
<h2 id="costHeading">What does a free voice app cost to run?</h2>
<p>A voice room costs money for every minute people spend in it. Pick the size of the app and compare two ways of paying: a provider that charges by the minute ({esc(prov["name"])}), or my own server running the same open-source software.</p>
<noscript><p><strong>The calculator needs JavaScript.</strong> The assumptions and prices are listed below.</p></noscript>
<form class="cost-form" id="costForm">
  <fieldset><legend>Daily drivers</legend><div class="choices">{drivers}</div></fieldset>
  <label class="slider" for="costMins">Minutes each driver spends in a voice room per day: <output id="costMinsOut" for="costMins">{a["default_minutes"]}</output></label>
  <input type="range" id="costMins" name="minutes" min="5" max="240" step="5" value="{a["default_minutes"]}">
</form>
<div class="cost-results" aria-live="polite">
  <div><h3>Paying a provider by the minute</h3><p class="cost-num" id="costProv">–</p><p class="cost-detail" id="costProvDetail"></p></div>
  <div><h3>Running my own server</h3><p class="cost-num" id="costOwn">–</p><p class="cost-detail" id="costOwnDetail"></p></div>
</div>
<p class="cost-cross" id="costCross" aria-live="polite"></p>
<figure class="scene-cost" hidden>
  <h3>The same comparison at every size</h3>
  <div class="scene-3d"><div class="scene-host"></div><div class="scene-labels" aria-hidden="true"></div></div>
  <p class="sr-only"></p>
  <figcaption><span class="key key--prov"></span> Provider <span class="key key--own"></span> My own server. The numbers underneath are daily drivers. Tap a column to pick that size, or drag sideways to turn.</figcaption>
</figure>
<details class="cost-assume">
  <summary>Every assumption and price behind these numbers</summary>
  {ul(notes)}
  <div class="table-scroll" tabindex="0" role="region" aria-label="Provider plans"><table>
    <caption>{esc(prov["name"])} plans, in US dollars</caption>
    <thead><tr><th scope="col">Plan</th><th scope="col">Per month</th><th scope="col">Minutes included</th><th scope="col">Each extra minute</th><th scope="col">Data included</th><th scope="col">Each extra GB</th><th scope="col">Connected at once</th></tr></thead>
    <tbody>{plans}</tbody>
  </table></div>
  <p>Prices checked on {esc(cost["checked"])} on the providers' own pages:</p>
  <ul class="list">{sources}</ul>
</details>
<script type="application/json" id="costData">{data}</script>
</section>"""


# --------------------------------------------------------------------------- project pages
def arch_html(p: dict) -> str:
    out = []
    for lane in p.get("architecture", []):
        nodes = "".join(f'<li><strong>{esc(n["label"])}</strong><span>{esc(n.get("note", ""))}</span></li>' for n in lane["nodes"])
        out.append(f'<h3>{esc(lane["title"])}</h3><ol class="flow">{nodes}</ol>')
    return "".join(out)


def project_page(p: dict, projects: list[dict], cost: dict | None) -> str:
    name, L = p["name"], p["links"]
    by_slug = {q["slug"]: q for q in projects}
    path = f"/projects/{p['slug']}/"
    ims = images_of(p)

    facts = [("Status", STATUS[p["status"]]), ("My role", p.get("role")), ("Time taken", p.get("duration"))]
    facts += [(f["k"], f["v"]) for f in p.get("facts", [])]
    facts.append(("Built with", ", ".join(p.get("stack", []))))
    summary = "".join(f"<div><dt>{esc(k)}</dt><dd>{esc(v)}</dd></div>" for k, v in facts if v)

    actions = []
    if L.get("live"):
        actions.append(ext(L["live"], p.get("cta", "Open it"), "btn btn-primary"))
    if L.get("code"):
        actions.append(ext(L["code"], "Read the code", "btn"))
    fam = p.get("family")
    if fam and fam.get("with") in by_slug:
        actions.append(f'<a class="btn" href="/projects/{fam["with"]}/">{esc(fam["label"])}</a>')
    act = f'<p class="actions">{"".join(actions)}</p>' if actions else ""
    note = f'<p class="note">{esc(L["note"])}</p>' if L.get("note") else ""

    parts, jumps = [], []

    def add(anchor: str, label: str, html_block: str) -> None:
        jumps.append(f'<li><a href="#{anchor}">{label}</a></li>')
        parts.append(html_block)

    if p.get("problem"):
        add("why", "Why", section(f"Why {name} exists", f'<p>{esc(p["problem"])}</p>', anchor="why"))
    if p.get("built"):
        add("today", "What it does", section(f"What {name} does today", ul(p["built"]), anchor="today"))
    if p.get("architecture"):
        add("how", "How it works", section(f"How {name} fits together", arch_html(p), anchor="how"))
    if p.get("cost_model") and cost:
        add("cost", "Running cost", cost_section(cost))
    if p.get("decisions"):
        add("choices", "Choices", section("Choices I made, and why", ul(p["decisions"]), anchor="choices"))
    if p.get("learned"):
        add("learned", "Lessons", section(f"What I learned from {name}", ul(p["learned"]), anchor="learned"))
    if ims:
        shots = []
        for n, im in enumerate(ims):
            cap = f"<span>{esc(im['caption'])}</span>" if im["caption"] else ""
            shots.append(
                f'<li><button type="button" class="shot shot--{im["frame"]}" data-full="{esc(im["max"])}" data-alt="{esc(im["alt"])}" '
                f'data-caption="{esc(im["caption"])}" aria-label="Enlarge screenshot {n + 1} of {len(ims)}: {esc(im["caption"] or im["alt"])}">'
                f'{img_tag(im, "(max-width: 760px) 44vw, 260px")}{cap}</button></li>')
        add("screens", "Screenshots", section(f"{name} on screen", f'<ul class="gallery">{"".join(shots)}</ul>', anchor="screens"))
    if p.get("next"):
        add("next", "What's next", section(f"What I'm adding to {name} next", ul(p["next"]), anchor="next"))
    bar = f'<nav class="toc" aria-label="On this page"><ul>{"".join(jumps)}</ul></nav>' if len(jumps) > 3 else ""

    i = projects.index(p)
    others = [(f"/projects/{q['slug']}/", f"Next project: {q['name']}") for q in [projects[(i + 1) % len(projects)]]]
    og_file = ROOT / "assets" / "projects" / p["slug"] / "og.jpg"
    og = f"{SITE}/assets/projects/{p['slug']}/og.jpg" if og_file.exists() else f"{SITE}/assets/og-home.jpg"
    desc = p["hook"] if len(p["hook"]) <= 155 else p["hook"][:152].rstrip() + "…"
    scripts = '<script src="/js/main.js" defer></script>\n<script src="/js/projects.js" defer></script>'
    if p.get("cost_model") and cost:
        scripts += '\n<script src="/js/cost.js" defer></script>\n<script src="/js/scenes.js" defer></script>'
    return f"""{head(f"{name} | {AUTHOR}", desc, path, og, ims[0]["alt"] if ims else name)}
<body>
{site_header()}
<main id="main" class="wrap doc">
  <div class="doc-head">
  <p class="back"><a href="/#built">All projects</a></p>
  <h1>{esc(name)}</h1>
  <p class="standfirst">{esc(p["hook"])}</p>
  {act}{note}
  </div>
  <div class="doc-media">{media(p, eager=True, name="pj-" + p["slug"])}</div>
  <dl class="summary">{summary}</dl>
  {bar}
  {"".join(parts)}
  {pager(others + [("/#contact", "Ask me about it")], "More projects")}
</main>
{site_footer("A personal project, separate from my job.")}
<dialog class="lightbox" id="lightbox" aria-label="Screenshot viewer">
  <div class="lb-inner">
    <button type="button" class="lb-btn lb-close" id="lbClose" aria-label="Close viewer">✕</button>
    <button type="button" class="lb-btn lb-prev" id="lbPrev" aria-label="Previous screenshot">‹</button>
    <figure><img id="lbImg" alt=""><figcaption id="lbCap"></figcaption></figure>
    <button type="button" class="lb-btn lb-next" id="lbNext" aria-label="Next screenshot">›</button>
  </div>
</dialog>
{scripts}
</body>
</html>
"""


def not_found_page() -> str:
    return f"""{head(f"Page not found | {AUTHOR}", "This page does not exist on jaiwant.com.", "", f"{SITE}/assets/og-home.jpg", AUTHOR, og_type="website", extra='<meta name="robots" content="noindex">' + chr(10))}
<body>
{site_header()}
<main id="main" class="wrap doc">
  <div class="doc-head">
  <h1>That page isn't here</h1>
  <p class="standfirst">The address may have changed, or it was typed wrong.</p>
  <p class="actions"><a class="btn btn-primary" href="/">Go to the home page</a><a class="btn" href="/#work">See my client work</a></p>
  </div>
</main>
{site_footer(f"© {dt.date.today().year} {AUTHOR}")}
<script src="/js/main.js" defer></script>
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
    projects = sorted(read_json("projects.json", {})["projects"], key=lambda p: p.get("order", 999))
    for p in projects:
        p.setdefault("links", {})
        p.setdefault("tile", "side")
    work = read_json("work.json", {"cases": []})
    cost = read_json("cost.json", None)

    index = ROOT / "index.html"
    text = index.read_text(encoding="utf-8")
    profile = read_json("profile.json", {})
    text = inject(text, "METHOD", method_html(profile.get("method")))
    text = inject(text, "ABOUT", about_html(profile.get("about")))
    text = inject(text, "CAPS", caps_html(profile.get("capabilities")))
    text = inject(text, "BEYOND", beyond_html(profile.get("beyond")))
    text = inject(text, "WORK", work_cards(work))
    text = inject(text, "PROJECTS", project_cards(projects))
    text = inject(text, "QUOTES", quotes_html(work))
    write(index, text)

    paths = ["/"]
    cases = work.get("cases", [])
    for c in cases:
        write(ROOT / "work" / c["slug"] / "index.html", case_page(c, cases))
        paths.append(f"/work/{c['slug']}/")
    for p in projects:
        write(ROOT / "projects" / p["slug"] / "index.html", project_page(p, projects, cost))
        paths.append(f"/projects/{p['slug']}/")
    write(ROOT / "404.html", not_found_page())

    today = dt.date.today().isoformat()
    urls = "".join(f"  <url><loc>{SITE}{u}</loc><lastmod>{today}</lastmod></url>\n" for u in paths)
    write(ROOT / "sitemap.xml", '<?xml version="1.0" encoding="UTF-8"?>\n'
          '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + urls + "</urlset>\n")
    write(ROOT / "robots.txt", f"User-agent: *\nAllow: /\n\nSitemap: {SITE}/sitemap.xml\n")
    (ROOT / ".nojekyll").touch()
    print(f"Built {len(cases)} case pages, {len(projects)} project pages, 404.html and sitemap ({len(paths)} addresses)")


if __name__ == "__main__":
    main()
