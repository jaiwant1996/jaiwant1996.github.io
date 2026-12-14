# "Things I've Built" showcase: plan, decisions, report

Branch: `showcase` (nothing pushed, nothing committed yet). Preview command is at the bottom.

## 0. Your TODO(jai) checklist (fill these in one pass)

Edit `data/projects.json`, then run `python scripts/build_projects.py`.

- [ ] **Steering Club, GitHub repo**: `links.code` is empty, so no Code button is shown. TODO(jai)
- [ ] **Steering Club, Android store link**: `links.store` is empty. TODO(jai)
- [ ] **Steering Club, which URL is the product?** I verified `app.steeringclub.com` is the working web app (title "Steering Club", language chooser then phone sign-in) and `steeringclub.com` is a "Coming soon" page. The Visit button points at `app.steeringclub.com`, and the case study says the main domain is coming soon. If the main site launches, change `links.live` and drop `links.note`. TODO(jai)
- [ ] **Steering Club, native Android screenshots**: capture on your phone (demo data or a test account only, no real numbers or driver names). Save as `assets/projects/steering-club/android-<n>-390x844.webp`, then add a `screenshots` entry. TODO(jai)
- [ ] **On Duty Club, your brief and the live site disagree.** Your draft called it "the wider community home for India's working drivers". `ondutyclub.com` is live and says "The seafarers' community" (and the repo README says merchant-navy seafarers). I used the real description and flagged it rather than publish a claim I know is wrong. The "Sister project of Steering Club" label is kept because you described that relationship. Confirm or reword it. TODO(jai)
- [ ] **On Duty Club status**: kept as "Building" per your brief, though sign-up is open on the live site. Switch to `live` if you prefer. TODO(jai)
- [ ] **Freelancer Marketplace**: the hook is your draft and it has no screenshot, link or repo, so it shows as a text-only row (`tile: strip`, `casestudy: false`). To upgrade it, add screenshots, set `tile` to `small` and `casestudy` to `true`, and fill `problem/built/decisions`. TODO(jai)
- [ ] **Kundli Studio**: your brief says "Kundli", the app itself says "Kundali Studio". I used your spelling. Confirm. Also confirm "Android tablet version in progress" under What's next. TODO(jai)
- [ ] **"What's next" lists** for Steering Club, On Duty Club and SNATCH! are my drafts (SNATCH!'s "relay option" comes from its README's TURN note). Edit or delete. TODO(jai)
- [ ] **SoundCloud**: the embed loads your profile (`soundcloud.com/jaiwant96`), which plays your latest tracks. To pin one track, replace the URL in `js/projects.js` (search `soundcloud.com/jaiwant96`) with the track's URL. TODO(jai)
- [ ] **Hero badge** says "Currently building: Steering Club" (from `currently_building: true`). Remove the flag to hide it.
- [ ] **Review every screenshot once** (see section 5), especially if you recapture anything.

## 0b. Simplification pass (the redesign that followed)

**Positioning:** "A technologist who does strategy by day and ships real products on the side." One person, two proofs: the day job and the side projects. Everything on the page now supports that one story.

**Page structure, top to bottom:** Hero, About, Things I've Built (the centrepiece, on its own lifted band with the biggest heading), Experience, Beyond work, Contact. Anchors: `#top #about #built #work #beyond #contact`. Section numbers ("01 /") are gone.

**Cut entirely:** ⌘K command palette, "For Recruiters" panel and chatbot, Skills Radar, jargon marquee, Konami/sparkle egg, typewriter rotator, time-of-day greeting, the "Tidy it up" KPI demo, the four stat tiles, the three skill/tag-cloud tiles, the certifications tile, the GitHub live-stats tile and its API call, the scroll-progress bar, cursor glow, tilt and magnetic hover, grain, starfield and the 3D wireframe (so Three.js, GSAP and ScrollTrigger are no longer loaded at all), the second contact block, the "Open to new opportunities" hero badge (the same message now sits in the Contact lede), the phone number, the two education cards (now one line in the About facts row), the project filter chips (five tiles don't need them).

**Kept and simplified:** Experience is plain English, three points, no acronyms and no client names. The recruiter panel's real value became an always-visible Résumé button (nav, hero and contact) plus a facts row in About. One contact section holds the email, copy button, résumé, socials and the working web3forms form (same access key, same endpoint). The brand logo sign-off stays. Case-study pages, the build-badge injection, `sitemap.xml`, `robots.txt` and all meta/OG tags are intact; the home page title, description and OG image text were rewritten to the new positioning.

**Single source of truth is unchanged:** content still comes from `data/projects.json` via `python scripts/build_projects.py`. I edited the JSON (plain-language hooks and facts) and regenerated. Removed from the build script: the ⌘K data block (`PROJECTS-DATA` markers), the filter chips and the number in the section tag. The generated `PROJECTS:START/END` block was never hand-edited.

**Files changed in this pass:** `index.html` (rewritten), `css/style.css` (rewritten, 854 to 240 lines), `css/projects.css` (removed hero/recruiter/⌘K/filter/perf-hack rules), `js/main.js` (1080 to about 90 lines), `js/projects.js` (filter code removed; it also drives every fade-in via the `.pj-fade` class), `scripts/build_projects.py`, `scripts/capture_screenshots.py` (home OG card wording), `data/projects.json`, `assets/og-home.jpg`.

**Verification (local server, Playwright + Lighthouse):**

| Check | Result |
|---|---|
| Console errors, failed requests, horizontal overflow | none, on the home page and all four case pages at 375 / 768 / 1280 / 1920 px |
| Mobile menu (open, Escape closes, link closes), scroll highlight, copy email, SoundCloud facade (iframe only after click) | pass |
| Contact form with a mocked web3forms response | success message shown and form reset; failure message shown on a network error; the access key is still posted |
| Duplicate IDs, dead anchors, broken internal links, bad `aria-controls`/`for` refs, unbalanced tags | none |
| Lighthouse mobile, home (3 runs) | Performance 99 / 100 / 100, Accessibility 100, Best Practices 100, SEO 100 (CLS 0 to 0.019, LCP about 1.3 s) |
| Lighthouse mobile, `/projects/steering-club/` | 99 / 100 / 100 / 100 |

Earlier numbers in section 4 (home Performance about 90) are from the first pass, before Three.js, GSAP and the canvases were removed.

**Graphics pass (icons, logos, timeline):** inline SVG icon sprite in `index.html` (hand-drawn line icons plus a guitar glyph in the Lucide style, ISC). Technology logos come from [Simple Icons](https://simpleicons.org) (CC0), 17 small SVGs in `assets/icons/tech/` (source and trademark note in `assets/icons/README.md`). The build script inlines them into every stack chip (mapping in `tech_icons` in `data/projects.json`) and into a "Tools I work with" strip in About (`tools` in the same JSON, injected between the `TOOLS` markers). A "The path so far" timeline in Experience uses only dates already on the site (BS Apr 2020, AWS 2022, MBA and KPMG Apr 2023, Azure 2025, now building Steering Club); its last node links to `/projects/steering-club/` and is hand-written in `index.html`, so update it if the flagship changes. A credit line sits in the footers. Checks repeated: no overflow or console errors, no dead links, Lighthouse mobile home 100 / 100 / 100 / 100 and case page 99 / 100 / 100 / 100.

**Interactive / 3D pass (`css/fx.css`, `js/fx.js`, about 190 lines of vanilla JS, no libraries):** 3D pointer tilt on the portrait (up to 9 degrees, with the Strategy and Products chips floating in front on the Z axis), on the project tiles (up to 3.5 degrees, with a moving highlight and the Steering Club phone drifting ahead of its browser) and on the two hero cards; a cursor-following dot grid in the hero; the "Tools I work with" list turns into a draggable 3D logo sphere (the same `<ul>`, positioned by JS, slow idle spin, drag or swipe to spin, pauses off-screen); and the timeline line draws and its nodes light up as it scrolls into view. Tilt runs only on mouse-like devices; under `prefers-reduced-motion` nothing moves (the tools stay a plain grid and the timeline is fully lit). This deliberately brings back a little of what the simplification pass cut, but without Three.js, GSAP or any canvas. Lighthouse mobile home after this pass: 99 / 100 / 100 / 100 (TBT 0 ms, CLS 0.019).

**Things to know:** the nav label is "Things I've built" and the hero CTA is "See what I've built ↓". Sections 1 to 5 below describe the first pass; where they mention ⌘K, the recruiter panel, filters or the KPI demo, those were removed here.

## 1. What I found (Step 0)

- Stack: plain static HTML / CSS / vanilla JS. No build step, no framework. GitHub Pages, `CNAME` = `jaiwant.com`.
- The footer says "Built with Python energy", which is a joke, not a claim. The new build script is genuinely Python, so the claim is now honest.
- Design tokens live in `css/style.css` `:root`. The accent is `--cyan: #55e6d1`; surfaces are `--glass-bg`, borders `--glass-border`, fonts Space Grotesk / Inter / JetBrains Mono. I reuse all of them. New tokens (status colours, one lifted surface) are in `css/projects.css`.
- ⌘K palette and the recruiter panel are plain JS in `js/main.js` and markup in `index.html`.
- `README.md` is **gitignored** in this repo (see `.gitignore`), so I documented the commands here and in the README locally but the README won't show on GitHub unless you stop ignoring it.
- `img/cover.png` (384x384) and `logo_chat-gpt.png`, `me.png` exist but are unused by the page. Untouched.

## 2. Files touched

New:
- `data/projects.json`: single source of truth
- `scripts/build_projects.py`: renders tiles, case-study pages, ⌘K data, hero badge, `sitemap.xml`, `robots.txt`, `.nojekyll`; stdlib only
- `scripts/capture_screenshots.py`: Playwright + Pillow capture (needs `pip install playwright pillow`)
- `css/projects.css`, `js/projects.js`
- `projects/<slug>/index.html` (generated; 4 pages)
- `assets/projects/<slug>/*.webp`, `og.jpg`, `*.svg` placeholders; `assets/og-home.jpg`
- `sitemap.xml`, `robots.txt`, `.nojekyll`, this doc

Edited (listing everything that changed in existing files):
- `index.html`: new `<head>` meta (canonical, OG image, Twitter card), `projects.css` link, nav "Built" link, hero badge + third CTA "See what I've built", generated section between `<!-- PROJECTS:START/END -->` markers, `id="kpi-demo"` on the existing demo, section renumber, recruiter fact, SoundCloud facade, aria-labels on the 3 contact-form inputs, hero photo no longer lazy-loaded, GSAP/main.js `defer`, Google Fonts made non-blocking, three.js `<script>` tag removed (now lazy-loaded from `main.js`).
- `js/main.js`: ⌘K "Projects" group + "Go to Things I've Built" + "Play SNATCH!"; recruiter link closes the panel; one recruiter Q&A entry about projects; three.js is fetched only when the hero 3D canvas is actually visible (>1280px, where it already was shown); removed the GSAP hero entrance (replaced by CSS, see section 4).
- `css/style.css`: **not modified.**

**Deleted:** nothing. Existing sections and copy are intact. Only numbers changed: Experience 03 → 04, Beyond the Spreadsheets 04 → 05.

## 3. Decisions and assumptions

- **Placement and number.** You asked for "05 / Things I've Built" but also "directly after 02 / What I Do, renumber the rest". Those conflict, so I followed the placement: it is **03**, Experience is 04, Beyond is 05. Skills are immediately backed by proof, which reads better than burying it after Experience.
- **Real pages, not a modal**, for SEO and shareable links. Tiles use a stretched title link, so the whole tile is clickable without nested anchors, and action buttons sit above it.
- **Grid.** 3-column bento on desktop: flagship 2 wide (duo frames, phone overlapping the browser), SNATCH! 2 wide, the rest 1 wide. Two columns on tablet, one on phones. Tiles use container queries, so a tile lays itself out by its own width. Filtering switches to an even grid so there are no gaps.
- **Hover.** Fine pointers only: the screenshot lifts ~2.5% and scales 3.5% inside its frame. No tilt. Respects `prefers-reduced-motion`.
- **Crossfade** is implemented for any tile with 2+ same-frame screenshots (pauses on hover/focus, off under reduced motion). Kundli Studio's tile uses it (two browser shots). Every case-study page has a gallery with a **lightbox**: native `<dialog>`, focus trap, Escape, arrow keys, focus returns to the thumbnail.
- **OG images are JPEG**, not WebP, on purpose: LinkedIn and WhatsApp don't reliably render WebP link previews. In-page images are WebP with `srcset`/`sizes` and explicit `width`/`height`.
- **Absolute paths** (`/css/...`, `/assets/...`) in generated pages, which is correct for the custom domain root. Preview with `python -m http.server` from the repo root.
- **No Code buttons** where `links.code` is empty. No Visit button for Kundli (screenshots only) or Freelancer (in progress).
- **Copy.** I only used facts from your brief, the live sites, and the READMEs of SNATCH!, On Duty Club, Kundli Studio and Steering Club. No numbers, users, costs, pricing or revenue. The 4 "decisions" for Steering Club follow your brief; wording is qualitative on purpose. No KPMG client names anywhere. The footer line on case pages says it's a personal project unrelated to your day job.
- **Removed later at your request:** the KPI Pipeline demo tile and the Collective Meditation tile. The original "Tidy it up" demo in What I Do is untouched. The "1 app, 0 co-founders" stat and "Built an Android app solo" line elsewhere on the site were not changed.

## 4. Quality bar

### Lighthouse (mobile, run locally with `python -m http.server`: no gzip, no HTTP caching, so it understates production)

| Page | Perf | A11y | Best Practices | SEO |
|---|---|---|---|---|
| Home, **before** my changes (master) | 76 | 95 | 100 | 100 |
| Home, after | 90–91 typical (dipped to 80–85 in some runs when the machine was busy) | 100 | 100 | 100 |
| `/projects/steering-club/` | 99 | 100 | 100 | 100 |
| `/projects/snatch/` | 99 | 100 | 100 | 100 |

Home is the borderline one, and it was already below 90 before this work (76). What I changed for it: the hero entrance is now CSS (the LCP text no longer waits for GSAP from a CDN), hero photo isn't lazy, scripts are `defer`, Google Fonts is non-blocking, three.js is no longer downloaded on phones, and on phones the 2%-opacity grain overlay and the animated 90px-blur hero blobs are dropped (visually the same). The remaining cost is the existing site's own style/layout work (blurs, canvases). Re-run on the real GitHub Pages URL before merging to get the production numbers.

### Other checks (Playwright)
- Widths 360, 390, 768, 1024, 1440, on home and two case pages: **0 px horizontal overflow, 0 console errors.**
- Full-page screenshots at 390 and 1440 reviewed by eye. Fixed during review: feature tile too tall (re-did the grid), missing list-marker reset, container padding mismatch on case pages.
- Filters, ⌘K (Projects group, SNATCH! command), recruiter link, SoundCloud facade (iframe only after click), lightbox with keyboard: all exercised and passing.
- Internal links and anchors: no broken ones after renumbering. External links have `rel="noopener"`.
- Keyboard: visible focus ring everywhere (new global `:focus-visible` rule), skip link on case pages, `aria-pressed` on filters, a polite live region announces filter results. Pills and chips use the lighter status colours on tinted dark backgrounds, all comfortably above AA. I did not use `--text-2` for small text in the new section (it's ~3.7:1).
- GitHub Pages: `/projects/<slug>/index.html`, `.nojekyll` added, `CNAME` untouched, `sitemap.xml` and `robots.txt` created (the site had neither).

## 5. Screenshot capture report and privacy review

Captured by `scripts/capture_screenshots.py` (desktop 1440x900, mobile 390x844 @2x, WebP q80 at 3 / 2 widths, OG crop 1200x630):

| Project | Source | Result |
|---|---|---|
| SNATCH! | https://snatch.jaiwant.com (live) | captured, desktop + mobile |
| On Duty Club | https://ondutyclub.com (live) | captured, desktop + mobile. The "Example profile" on the page is sample data ("Arjun R.", "MV Example Star") |
| Steering Club | https://app.steeringclub.com (live): first screen only | captured (language chooser) |
| Steering Club | **local demo copy** of the web app on `:8765` | captured: Home and All rooms, desktop + mobile |
| Kundli Studio | **local copy on `:8764`** with an empty profile folder | captured: Overview and Birth chart |
| Freelancer Marketplace | no URL | none (text-only row) |
| Steering Club Android app | n/a | **manual**: capture on your phone |

How the sensitive ones were made safe:
- **Steering Club:** I did not capture your live backend. I copied the web app to a scratch folder, set `firebase: null` (the app's built-in demo mode, where the OTP is always the documented demo code) and signed in with a made-up number and the alias "Demo Driver". The Firebase config in your real `config.js` was never copied into this repo or visible in any image. The demo banner showing the code is hidden. Room lists are empty ("Empty. Be the first."), so no fake user counts appear. Captions say "demo data".
- **Kundli Studio:** I ran it from a scratch copy with **no `data/profiles`** (so none of your saved charts can appear) and added one fictional native: "Demo Native, 1 Jan 2000 12:00, New Delhi". Your real `D:\Kundli_Studio` was not modified.
- I viewed every image. None shows a real phone number, OTP, email, API key, Firebase config, birth data or driver name. The Steering Club language chooser and the SNATCH! open-lobbies list (empty when captured) show no one. Nothing was flagged as uncertain.
- To recapture Steering Club or Kundli screenshots, repeat those two setups (the `note` fields in `projects.json` say how). Live URLs just work.

## 6. How to use it

```
python scripts/build_projects.py          # regenerate tiles, case pages, sitemap from data/projects.json
python -m http.server 8123                # then open http://localhost:8123
pip install playwright pillow && python -m playwright install chromium
python scripts/capture_screenshots.py     # or: --only snatch   |   --list
```

Adding a project: add one entry to `data/projects.json` (copy an existing one; the `_readme` field at the top lists every field), drop screenshots in `assets/projects/<slug>/` or add a `capture` entry, run the build. `index.html` between the `PROJECTS` markers and everything under `projects/` is generated: edit the JSON, not the HTML.

## 7. Before merging to main

1. Fill the checklist in section 0 and rebuild.
2. Decide the On Duty Club wording (seafarers vs drivers).
3. Look at the preview on your phone (LinkedIn is the main audience).
4. Push the branch; GitHub Pages deploys from `main`, so merge to publish. After deploy, test a link in the LinkedIn Post Inspector / WhatsApp to refresh the preview cache.
5. Re-run Lighthouse on the production URL.
