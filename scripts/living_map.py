"""The flat drawing of the Living Systems Map, and the HTML around it.

js/three/map.js draws the same map in 3D from the same data, with the same camera,
so the labels sit in the same places in both.
"""
from __future__ import annotations

import html
import json
import math

SIZE = 600
CAMERA = {"azimuth": -24, "elevation": 23, "distance": 25.0, "fov": 25}
LAYER_Y = [3.3, 1.1, -1.1, -3.3]
SLAB = (8.0, 4.2)  # width, depth
RADIUS, HEIGHT = 0.46, 0.42
NEXT = {"follow": "Find the snag", "snag": "Choose the fix", "fix": "See it work", "work": "Start again"}


def esc(s) -> str:
    return html.escape(str(s), quote=True)


def _basis():
    a, e = math.radians(CAMERA["azimuth"]), math.radians(CAMERA["elevation"])
    d = CAMERA["distance"]
    pos = (d * math.cos(e) * math.sin(a), d * math.sin(e), d * math.cos(e) * math.cos(a))
    f = tuple(-v / d for v in pos)
    r = (-f[2], 0.0, f[0])
    n = math.hypot(r[0], r[2])
    r = (r[0] / n, 0.0, r[2] / n)
    u = (r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0])
    return pos, r, u, f


def project(p) -> tuple[float, float]:
    pos, r, u, f = _basis()
    rel = [p[i] - pos[i] for i in range(3)]
    x, y, z = (sum(rel[i] * axis[i] for i in range(3)) for axis in (r, u, f))
    k = 1 / (z * math.tan(math.radians(CAMERA["fov"]) / 2))
    return ((x * k + 1) / 2 * SIZE, (1 - y * k) / 2 * SIZE)


def pts(points) -> str:
    return " ".join(f"{x:.1f},{y:.1f}" for x, y in map(project, points))


def position(node) -> tuple[float, float, float]:
    return (node["x"], LAYER_Y[node["layer"]], node["z"])


def curve(a, b, steps: int = 40):
    """An S-shaped route between two nodes; an arc when they share a layer."""
    p0 = (a[0], a[1] + HEIGHT / 2, a[2])
    p3 = (b[0], b[1] + HEIGHT / 2, b[2])
    mid = (p0[1] + p3[1]) / 2 if a[1] != b[1] else p0[1] + 1.0
    p1, p2 = (p0[0], mid, p0[2]), (p3[0], mid, p3[2])
    out = []
    for i in range(steps + 1):
        t = i / steps
        k = ((1 - t) ** 3, 3 * (1 - t) ** 2 * t, 3 * (1 - t) * t ** 2, t ** 3)
        out.append(tuple(k[0] * p0[j] + k[1] * p1[j] + k[2] * p2[j] + k[3] * p3[j] for j in range(3)))
    return out


def links(view):
    """Every route as (class, from, to). Classes drive what each stage shows."""
    snag, via = tuple(view["snag"]), view["via"]
    out = [("path", a, b) for a, b in zip(view["path"], view["path"][1:]) if (a, b) != snag]
    out += [("side", a, b) for a, b in view["side"]]
    out += [("whole", *snag), ("fix", snag[0], via), ("fix", via, snag[1])]
    return out


def poster(view) -> str:
    nodes = {n["id"]: n for n in view["nodes"]}
    out = [f'<svg class="map-poster" viewBox="0 0 {SIZE} {SIZE}" aria-hidden="true" focusable="false">']
    w, d = SLAB[0] / 2, SLAB[1] / 2
    for layer in reversed(range(4)):                                    # lowest first: the camera looks down
        y = LAYER_Y[layer] - HEIGHT / 2
        out.append(f'<polygon class="m-slab" points="{pts([(-w, y, -d), (w, y, -d), (w, y, d), (-w, y, d)])}"/>')
    for kind, a, b in links(view):
        c = curve(position(nodes[a]), position(nodes[b]))
        if kind == "whole":
            out.append(f'<polyline class="m-link m-whole" points="{pts(c)}"/>')
            out.append(f'<g class="m-broken"><polyline class="m-link" points="{pts(c[:17])}"/>'
                       f'<polyline class="m-link" points="{pts(c[24:])}"/>')
            x, y = project(c[20])
            out.append(f'<circle class="m-ring" cx="{x:.1f}" cy="{y:.1f}" r="11"/></g>')
        else:
            out.append(f'<polyline class="m-link m-{kind}" points="{pts(c)}"/>')
    ring = [(math.cos(i / 28 * math.tau) * RADIUS, math.sin(i / 28 * math.tau) * RADIUS) for i in range(28)]
    for n in sorted(view["nodes"], key=lambda n: (-n["layer"], n["z"])):
        x, y, z = position(n)
        top = [(x + cx, y + HEIGHT / 2, z + cz) for cx, cz in ring]
        low = [(x + cx, y - HEIGHT / 2, z + cz) for cx, cz in ring]
        cls = "m-node" + (" m-on" if n["id"] in view["path"] else "") + (" m-new" if n.get("fix") else "")
        out.append(f'<g class="{cls}"><polygon class="m-wall" points="{pts(low)}"/>'
                   f'<polygon class="m-wall" points="{pts([top[0], top[14], low[14], low[0]])}"/>'
                   f'<polygon class="m-top" points="{pts(top)}"/></g>')
    out.append("</svg>")
    return "".join(out)


def labels(view) -> str:
    out = []
    w, d = SLAB[0] / 2, SLAB[1] / 2
    for i, name in enumerate(view["layers"]):
        x, y = project((w - 0.2, LAYER_Y[i] - HEIGHT / 2, d - 0.35))        # front right of its layer
        out.append(f'<span class="map-layer" data-layer="{i}" style="left:{x / SIZE * 100:.2f}%;top:{y / SIZE * 100:.2f}%">{esc(name)}</span>')
    for n in view["nodes"]:
        px, py, pz = position(n)
        x, y = project((px, py + HEIGHT / 2, pz))
        cls = "map-node" + (" is-new" if n.get("fix") else "")
        out.append(f'<button type="button" class="{cls}" data-id="{n["id"]}" aria-pressed="false" '
                   f'style="left:{x / SIZE * 100:.2f}%;top:{y / SIZE * 100:.2f}%"><span>{esc(n["label"])}</span></button>')
    return "".join(out)


def block(data: dict, where: str) -> str:
    """One place the map appears. The hero can switch views; the method follows the page."""
    views = data["views"] if where == "hero" else data["views"][:1]
    first = views[0]
    stage = "".join(
        f'<div class="map-view" data-view="{v["id"]}"{"" if v is first else " hidden"}>{poster(v)}'
        f'<div class="map-labels">{labels(v)}</div></div>' for v in views)
    controls = ""
    if where == "hero":
        switch = "".join(
            f'<button type="button" class="map-tab" data-view="{v["id"]}" aria-pressed="{"true" if v is first else "false"}">{esc(v["name"])}</button>'
            for v in views)
        controls = (f'<div class="map-controls" hidden><div class="map-switch" role="group" aria-label="Choose a journey">{switch}</div>'
                    f'<button type="button" class="map-step">{NEXT["follow"]}</button></div>')
    extra = ""
    if where == "hero":
        blob = json.dumps({"camera": CAMERA, "layerY": LAYER_Y, "slab": SLAB, "radius": RADIUS, "height": HEIGHT,
                           "next": NEXT, "views": data["views"]}, ensure_ascii=False).replace("</", "<\\/")
        extra = f'<script type="application/json" id="mapData">{blob}</script>'
    name = "A map of a system in four layers" if where == "hero" else "The same map, following the four stages"
    title = ('<div class="map-head"><h2 class="map-title">The Living Systems Map</h2><p>Select a point to see what it does.</p></div>'
             if where == "hero" else "")
    return (f'<div class="map map--{where}" data-map="{where}" data-view="{first["id"]}" data-mode="follow" role="group" aria-label="{name}">'
            f'{title}<div class="map-stage">{stage}</div>{controls}'
            f'<p class="map-say" role="status">{esc(first["say"]["follow"])}</p>'
            f'<p class="map-note">{esc(data["note"])}</p>{extra}</div>')
