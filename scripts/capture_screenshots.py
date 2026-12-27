#!/usr/bin/env python3
"""Capture project screenshots and draw the link-preview cards.

    pip install playwright pillow
    python -m playwright install chromium        # once
    python scripts/capture_screenshots.py                   # everything in data/projects.json
    python scripts/capture_screenshots.py --only snatch     # one project
    python scripts/capture_screenshots.py --list            # show what would be captured
    python scripts/capture_screenshots.py --cards           # only redraw the link-preview cards

For every project, data/projects.json can carry a "capture" list:

    "capture": [
      {"name": "home", "url": "https://snatch.jaiwant.com", "viewports": ["desktop", "mobile"],
       "steps": [{"click": "#start"}, {"fill": ["#phone", "9999999999"]}, {"wait": 800}, {"css": ".banner{display:none}"}]}
    ]

Output (assets/projects/<slug>/):
    <name>-desktop-480x300.webp, -960x600.webp, -1440x900.webp   (desktop 1440x900 @1x)
    <name>-mobile-390x844.webp,  -780x1688.webp                  (mobile 390x844 @2x)
    og.jpg                                                       (1200x630; JPEG on purpose:
                                                                  LinkedIn / WhatsApp don't reliably render WebP link previews)
The build script (scripts/build_projects.py) turns these into srcset images.

Unreachable URLs are skipped and logged; the build then falls back to a generated
"Screenshot coming soon" placeholder. A summary at the end lists what still needs
a manual capture (e.g. screens from the native Android app).

PRIVACY: always look at every new image before committing it. No real phone
numbers, OTPs, emails, driver names, API keys, Firebase config or birth data.
Use demo data (the Steering Club demo backend, a sample chart in Kundli Studio).
"""
from __future__ import annotations

import argparse
import base64
import html
import io
import json
import re
import sys
from pathlib import Path

try:
    from PIL import Image, ImageDraw, ImageFont
    from playwright.sync_api import sync_playwright
except ImportError:  # pragma: no cover
    sys.exit("Missing dependencies. Run:  pip install playwright pillow  &&  python -m playwright install chromium")

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data" / "projects.json"
OUT = ROOT / "assets" / "projects"

VIEWPORTS = {
    "desktop": {"viewport": {"width": 1440, "height": 900}, "dsf": 1, "mobile": False, "widths": [480, 960, 1440]},
    "mobile": {"viewport": {"width": 390, "height": 844}, "dsf": 2, "mobile": True, "widths": [390, 780]},
}

# Hide cookie banners, consent popups and framework dev overlays before capturing.
HIDE_CSS = """
[id*="cookie" i], [class*="cookie" i], [id*="consent" i], [class*="consent" i],
#onetrust-banner-sdk, .cc-window, .cky-consent-container,
nextjs-portal, #nextjs-portal, vite-error-overlay, [data-nextjs-toast], [data-nextjs-dev-tools-button],
#webpack-dev-server-client-overlay, .grecaptcha-badge { display: none !important; }
"""

HIDE_JS_NOTE = "cookie banners / dev overlays hidden"


def find_font(bold: bool, size: int):
    names = (["segoeuib.ttf", "arialbd.ttf", "DejaVuSans-Bold.ttf"] if bold else ["segoeui.ttf", "arial.ttf", "DejaVuSans.ttf"])
    for d in ("C:/Windows/Fonts/", "/usr/share/fonts/truetype/dejavu/", "/Library/Fonts/", "/System/Library/Fonts/Supplemental/"):
        for n in names:
            try:
                return ImageFont.truetype(d + n, size)
            except OSError:
                continue
    try:
        return ImageFont.load_default(size=size)
    except TypeError:
        return ImageFont.load_default()


def save_variants(png: bytes, slug: str, name: str, vp: str) -> list[str]:
    cfg = VIEWPORTS[vp]
    im = Image.open(io.BytesIO(png)).convert("RGB")
    folder = OUT / slug
    folder.mkdir(parents=True, exist_ok=True)
    for old in folder.glob(f"{name}-{vp}-*.webp"):
        old.unlink()
    written = []
    for w in cfg["widths"]:
        h = round(im.height * w / im.width)
        im.resize((w, h), Image.LANCZOS).save(folder / f"{name}-{vp}-{w}x{h}.webp", "WEBP", quality=80, method=6)
        written.append(f"{name}-{vp}-{w}x{h}.webp")
    return written


def make_og(slug: str, desktop_png: bytes | None, p: dict) -> str:
    """1200x630 OG image: the top of the desktop shot, or a branded gradient card."""
    folder = OUT / slug
    folder.mkdir(parents=True, exist_ok=True)
    if desktop_png:
        im = Image.open(io.BytesIO(desktop_png)).convert("RGB")
        left = max(0, (im.width - 1200) // 2)
        og = im.crop((left, 0, left + 1200, min(im.height, 630)))
        if og.size != (1200, 630):
            og = og.resize((1200, 630), Image.LANCZOS)
    else:
        og = Image.new("RGB", (1200, 630), (19, 41, 92))
        d = ImageDraw.Draw(og)
        d.text((72, 210), p["name"], font=find_font(True, 92), fill=(238, 241, 248))
        d.text((72, 330), p["hook"][:80] + ("…" if len(p["hook"]) > 80 else ""), font=find_font(False, 32), fill=(183, 192, 214))
        d.text((72, 540), "jaiwant.com", font=find_font(False, 28), fill=(201, 163, 91))
    og.save(folder / "og.jpg", "JPEG", quality=85, optimize=True)
    return "og.jpg"


def make_share_cards() -> None:
    """1200x630 link previews in the site's colours: assets/og-home.jpg and assets/work/<slug>.jpg."""
    page_html = (ROOT / "index.html").read_text(encoding="utf-8")
    headline = re.search(r'class="intro-name">[^<]*</span>\s*([^<]+)</h1>', page_html).group(1).strip()
    font = base64.b64encode((ROOT / "assets" / "fonts" / "source-sans-3.woff2").read_bytes()).decode()
    serif = base64.b64encode((ROOT / "assets" / "fonts" / "newsreader.woff2").read_bytes()).decode()
    css = ("@font-face{font-family:S;src:url(data:font/woff2;base64," + font + ");font-weight:400 700}"
           "@font-face{font-family:H;src:url(data:font/woff2;base64," + serif + ");font-weight:500}"
           "*{margin:0;box-sizing:border-box}body{width:1200px;height:630px;background:#13295C;color:#EEF1F8;font-family:S;"
           "padding:72px 80px;display:flex;gap:64px}h1{font-family:H;font-weight:500;font-size:68px;line-height:1.08;text-wrap:balance;font-variant-numeric:lining-nums}"
           ".name{font-family:H;font-weight:500;color:#E9C884;font-size:36px;margin-bottom:22px}.foot{color:#B7C0D6;font-size:28px;margin-top:auto}"
           ".col{display:flex;flex-direction:column;flex:1}.bar{width:120px;height:8px;background:#C9A35B;margin-bottom:40px}"
           ".diagram{width:440px;height:486px;flex:none}.dg-box{fill:#1C3771;stroke:#5871AB;stroke-width:1.25}"
           ".dg-mark{fill:rgba(201,163,91,.18);stroke:#C9A35B;stroke-width:2}.dg-line{stroke:#B7C0D6;stroke-width:1.5}"
           ".dg-head{fill:#B7C0D6}.dg-tie{stroke:#C9A35B;stroke-width:2}.dg-title{fill:#EEF1F8;font-size:15px;font-weight:700}"
           ".dg-text{fill:#EEF1F8;font-size:14px}.dg-sub{fill:#B7C0D6;font-size:13.5px}.dg-mine{fill:#D9B66F;font-size:14.5px;font-weight:700}")

    def card(body: str) -> str:
        return f"<!DOCTYPE html><meta charset=utf-8><style>{css}</style><body>{body}</body>"

    shots = {ROOT / "assets" / "og-home.jpg": card(
        '<div class="col"><div class="bar"></div><p class="name">Jaiwant Bhushan</p>'
        f'<h1 style="max-width:900px">{headline}</h1>'
        '<p class="foot">jaiwant.com</p></div>')}
    work = ROOT / "data" / "work.json"
    for c in json.loads(work.read_text(encoding="utf-8"))["cases"] if work.exists() else []:
        svg = (ROOT / "assets" / "work" / f"{c['slug']}.svg").read_text(encoding="utf-8")
        shots[ROOT / "assets" / "work" / f"{c['slug']}.jpg"] = card(
            f'<div class="col"><div class="bar"></div><p class="name">{html.escape(c["client"])}</p>'
            f'<h1 style="font-size:58px">{html.escape(c["title"])}</h1><p class="foot">Jaiwant Bhushan · jaiwant.com</p></div>{svg}')

    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        page = browser.new_page(viewport={"width": 1200, "height": 630})
        for path, markup in shots.items():
            page.set_content(markup)
            page.evaluate("document.fonts.ready")
            path.write_bytes(page.screenshot(type="jpeg", quality=86))
            print(f"  card  {path.relative_to(ROOT)}")
        browser.close()


def run_steps(page, steps: list) -> None:
    for st in steps or []:
        if "click" in st:
            page.click(st["click"], timeout=8000)
        elif "fill" in st:
            page.fill(st["fill"][0], st["fill"][1], timeout=8000)
        elif "press" in st:
            page.keyboard.press(st["press"])
        elif "wait" in st:
            page.wait_for_timeout(int(st["wait"]))
        elif "css" in st:
            page.add_style_tag(content=st["css"])
        elif "wait_for" in st:
            page.wait_for_selector(st["wait_for"], timeout=10000)
        elif "goto" in st:
            page.goto(st["goto"], wait_until="networkidle")


def capture_one(browser, url: str, vp: str, steps: list) -> bytes:
    cfg = VIEWPORTS[vp]
    ctx = browser.new_context(
        viewport=cfg["viewport"], device_scale_factor=cfg["dsf"], is_mobile=cfg["mobile"], has_touch=cfg["mobile"],
        reduced_motion="reduce", locale="en-IN", color_scheme="dark",
    )
    try:
        page = ctx.new_page()
        page.goto(url, wait_until="networkidle", timeout=30000)
        page.evaluate("document.fonts && document.fonts.ready")
        run_steps(page, steps)
        page.add_style_tag(content=HIDE_CSS)
        page.wait_for_timeout(700)  # let entrance animations settle
        return page.screenshot(type="png", full_page=False)
    finally:
        ctx.close()


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--only", help="capture just this project slug")
    ap.add_argument("--list", action="store_true", help="list capture targets and exit")
    ap.add_argument("--headed", action="store_true", help="show the browser")
    ap.add_argument("--cards", action="store_true", help="only redraw the link-preview cards")
    args = ap.parse_args()
    if args.cards:
        make_share_cards()
        return

    projects = sorted(json.loads(DATA.read_text(encoding="utf-8"))["projects"], key=lambda p: p.get("order", 999))
    if args.only:
        projects = [p for p in projects if p["slug"] == args.only]
        if not projects:
            sys.exit(f"No project with slug {args.only!r}")

    if args.list:
        for p in projects:
            for c in p.get("capture", []):
                print(f"{p['slug']:24} {c['name']:12} {','.join(c.get('viewports', ['desktop'])):16} {c['url']}")
        return

    captured, skipped = [], []
    desktop_for_og: dict[str, bytes] = {}

    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=not args.headed)
        for p in projects:
            for c in p.get("capture", []):
                for vp in c.get("viewports", ["desktop", "mobile"]):
                    label = f"{p['slug']}/{c['name']}-{vp}"
                    try:
                        png = capture_one(browser, c["url"], vp, c.get("steps", []))
                    except Exception as e:  # unreachable, timeout, bad selector...
                        skipped.append((label, c["url"], str(e).splitlines()[0][:110]))
                        print(f"  skip  {label}  ({c['url']}): {str(e).splitlines()[0][:90]}")
                        continue
                    files = save_variants(png, p["slug"], c["name"], vp)
                    if vp == "desktop" and p["slug"] not in desktop_for_og:
                        desktop_for_og[p["slug"]] = png
                    captured.append((label, c["url"], files))
                    print(f"  ok    {label}  {c['url']}")
        browser.close()

    # link previews for project pages (captured crop if we have one, else a plain card)
    for p in projects:
        if p["slug"] in desktop_for_og or not (OUT / p["slug"] / "og.jpg").exists():
            make_og(p["slug"], desktop_for_og.get(p["slug"]), p)

    if not args.only:
        make_share_cards()

    # ---- summary ----
    print("\n=== Capture summary ===")
    print(f"Captured: {len(captured)}   Skipped: {len(skipped)}   ({HIDE_JS_NOTE})")
    for label, url, _ in captured:
        print(f"  + {label:40} {url}")
    for label, url, why in skipped:
        print(f"  - {label:40} {url}  [{why}]")

    print("\nStill needs a manual screenshot (placeholder is shown until you add one):")
    allp = sorted(json.loads(DATA.read_text(encoding="utf-8"))["projects"], key=lambda p: p.get("order", 999))
    todo = False
    for p in allp:
        for s in p.get("screenshots", []):
            base = ROOT / s["src"]
            if not list(base.parent.glob(f"{base.name}-*x*.webp")):
                todo = True
                print(f"  * {p['slug']}: {s['src']}  ({s.get('frame', p.get('frame'))} frame)")
    if not todo:
        print("  (nothing — every screenshot in projects.json exists)")
    print("  * Steering Club native Android app: capture on your phone")
    print("\nReminder: open every new image in assets/projects/ and check for real phone numbers, OTPs,")
    print("emails, driver names, API keys, Firebase config or birth data BEFORE committing.")


if __name__ == "__main__":
    main()
