"""Página de revisión satelital de un spot, para modelar hitos como el CESFAM Gustavo Molina (js/hitos.js, lagunaSur).

Uso (desde la raíz del repositorio):
    python scripts/satelite.py NOMBRE X Y [RADIO]

X, Y: centro en metros de grilla (origen en la Plaza de Armas, x al este, y al norte; la de pipeline/build_scene.py).
RADIO: medio lado de la caja en metros (por omisión 160).

Baja las teselas de Esri World Imagery (zoom 18, ~0,5 m por píxel) a data/raw/sat/NOMBRE/ y escribe ahí un index.html
con una marca cada 20 m (rotulada cada 100 m) y los nombres de OpenStreetMap de data/raw (lugares, usos, edificios
con nombre), para medir plantas y canchas en metros de grilla. Verla con el servidor del proyecto:
    http://localhost:8765/data/raw/sat/NOMBRE/index.html#s=2         (s: escala; x=, y=: otro centro)

Las teselas son solo para mirar: data/raw/ no se versiona y nada de ellas se copia a la maqueta ni al repositorio.
"""

import json
import math
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "pipeline"))
from build_scene import loc, unloc  # noqa: E402

Z = 18
TILE_URL = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"


def tile_xy(lat: float, lon: float) -> tuple[float, float]:
    n = 2**Z
    return (lon + 180) / 360 * n, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n


def names_in(x0: float, y0: float, x1: float, y1: float) -> list[dict]:
    out = []
    for name in ("pois.json", "land.json", "buildings.json"):
        path = ROOT / "data" / "raw" / name
        if not path.exists():
            continue
        for e in json.loads(path.read_text(encoding="utf-8")).get("elements", []):
            tags = e.get("tags") or {}
            label = tags.get("name")
            kind = tags.get("amenity") or tags.get("leisure") or tags.get("shop") or tags.get("healthcare") or ""
            if not label and kind not in ("pitch", "school", "clinic", "place_of_worship", "kindergarten"):
                continue
            geometry = e.get("geometry") or ([{"lat": e["lat"], "lon": e["lon"]}] if "lat" in e else [])
            if not geometry:
                continue
            pts = [loc(p["lon"], p["lat"]) for p in geometry]
            cx = sum(p[0] for p in pts) / len(pts)
            cy = sum(p[1] for p in pts) / len(pts)
            if x0 <= cx <= x1 and y0 <= cy <= y1:
                out.append({"t": label or kind, "k": kind, "x": round(cx, 1), "y": round(cy, 1),
                            "p": [[round(x, 1), round(y, 1)] for x, y in pts] if len(pts) > 2 else None})
    return out


def main() -> None:
    if len(sys.argv) < 4:
        print(__doc__)
        sys.exit(1)
    name, cx, cy = sys.argv[1], float(sys.argv[2]), float(sys.argv[3])
    r = float(sys.argv[4]) if len(sys.argv) > 4 else 160
    out = ROOT / "data" / "raw" / "sat" / name
    out.mkdir(parents=True, exist_ok=True)
    lat0, lon0 = unloc(cx - r, cy + r)
    lat1, lon1 = unloc(cx + r, cy - r)
    tx0, ty0 = (int(v) for v in tile_xy(lat0, lon0))
    tx1, ty1 = (int(v) for v in tile_xy(lat1, lon1))
    imgs = []
    for tx in range(tx0, tx1 + 1):
        for ty in range(ty0, ty1 + 1):
            f = out / f"t_{tx}_{ty}.jpg"
            if not f.exists():
                req = urllib.request.Request(TILE_URL.format(z=Z, x=tx, y=ty), headers={"User-Agent": "pudahuel-isometrico-review"})
                f.write_bytes(urllib.request.urlopen(req, timeout=30).read())
            imgs.append(f'<img src="{f.name}" style="position:absolute;left:{(tx - tx0) * 256}px;top:{(ty - ty0) * 256}px">')

    # Grid metres -> page pixels, linear over the box (an affine fit on three points).
    def px(x: float, y: float) -> tuple[float, float]:
        lat, lon = unloc(x, y)
        tx, ty = tile_xy(lat, lon)
        return (tx - tx0) * 256, (ty - ty0) * 256

    a, b, c = px(cx, cy), px(cx + 100, cy), px(cx, cy + 100)
    affine = [a[0], a[1], (b[0] - a[0]) / 100, (b[1] - a[1]) / 100, (c[0] - a[0]) / 100, (c[1] - a[1]) / 100]
    data = {"c": [cx, cy], "r": r, "A": affine, "osm": names_in(cx - r, cy - r, cx + r, cy + r)}
    html = """<!DOCTYPE html><html><head><meta charset="utf-8"><title>Satélite · %s</title>
<style>body{margin:0;background:#000;overflow:hidden;font:11px sans-serif}#w{position:absolute;transform-origin:0 0}
svg{position:absolute;left:0;top:0;overflow:visible}#info{position:fixed;left:6px;bottom:6px;color:#fff;background:#0009;padding:4px 8px}</style>
</head><body><div id="w">%s<svg id="s" width="1" height="1"></svg></div><div id="info"></div><script>
const D=%s;const [A0,A1,KX0,KX1,KY0,KY1]=D.A;
const P=(x,y)=>[A0+KX0*(x-D.c[0])+KY0*(y-D.c[1]),A1+KX1*(x-D.c[0])+KY1*(y-D.c[1])];
const q=new URLSearchParams(location.hash.slice(1));const sc=+(q.get('s')||2),vx=+(q.get('x')||D.c[0]),vy=+(q.get('y')||D.c[1]);
const [px,py]=P(vx,vy);const w=document.getElementById('w');w.style.left=(innerWidth/2-px*sc)+'px';w.style.top=(innerHeight/2-py*sc)+'px';w.style.transform='scale('+sc+')';
let g='';const r=D.r,x0=Math.ceil((D.c[0]-r)/20)*20,y0=Math.ceil((D.c[1]-r)/20)*20;
for(let x=x0;x<=D.c[0]+r;x+=20)for(let y=y0;y<=D.c[1]+r;y+=20){const[p,o]=P(x,y);const big=x%%100==0&&y%%100==0;
 g+=`<circle cx="${p}" cy="${o}" r="${big?1.6:0.7}" fill="${big?'#f33':'#ff0a'}"/>`;if(big)g+=`<text x="${p+2}" y="${o-2}" font-size="6" fill="#ff0">${x},${y}</text>`;}
for(const f of D.osm){if(f.p)g+=`<polyline points="${f.p.map(v=>P(...v).join(',')).join(' ')}" fill="none" stroke="#0ff" stroke-width="0.5" stroke-dasharray="2 1"/>`;
 const[p,o]=P(f.x,f.y);g+=`<text x="${p}" y="${o}" font-size="5" fill="#0ff" text-anchor="middle">${f.t}</text>`;}
document.getElementById('s').innerHTML=g;addEventListener('hashchange',()=>location.reload());
w.addEventListener('mousemove',e=>{const b=w.getBoundingClientRect();const sx=(e.clientX-b.left)/sc,sy=(e.clientY-b.top)/sc;
 const det=KX0*KY1-KY0*KX1,dx=sx-A0,dy=sy-A1;const gx=D.c[0]+(dx*KY1-dy*KY0)/det,gy=D.c[1]+(KX0*dy-KX1*dx)/det;
 document.getElementById('info').textContent=`x ${gx.toFixed(1)}  y ${gy.toFixed(1)}`;});
</script></body></html>""" % (name, "".join(imgs), json.dumps(data, ensure_ascii=False))
    (out / "index.html").write_text(html, encoding="utf-8")
    print(f"{len(imgs)} teselas, {len(data['osm'])} nombres de OSM -> {out / 'index.html'}")
    print(f"http://localhost:8765/data/raw/sat/{name}/index.html#s=2")


if __name__ == "__main__":
    main()
