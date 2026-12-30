# Tekstur relief detail Jawa dari data ketinggian terbuka (AWS Terrain Tiles, format terrarium).
import io, json, math, sys, urllib.request
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

Z = 9; N = 256 * 2**Z
W, E, S, Nn = 104.8, 116.2, -9.3, -5.3
px = lambda lo: (lo + 180) / 360 * N
py = lambda la: (1 - math.log(math.tan(math.pi/4 + math.radians(la)/2)) / math.pi) / 2 * N
x0, x1, y0, y1 = int(px(W)), int(px(E)), int(py(Nn)), int(py(S))
size = (x1 - x0, y1 - y0)

def dem():
    if "--fake" in sys.argv:  # hanya untuk menguji kode tanpa internet
        yy, xx = np.mgrid[0:size[1], 0:size[0]]
        return (900 + 800*np.sin(xx/90)*np.cos(yy/70)).astype(np.float32)
    out = np.zeros((size[1], size[0]), np.float32)
    for tx in range(x0//256, (x1-1)//256 + 1):
        for ty in range(y0//256, (y1-1)//256 + 1):
            url = f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{tx}/{ty}.png"
            a = np.asarray(Image.open(io.BytesIO(urllib.request.urlopen(url, timeout=60).read())).convert("RGB"), np.float32)
            h = a[..., 0]*256 + a[..., 1] + a[..., 2]/256 - 32768
            ox, oy = tx*256 - x0, ty*256 - y0
            sx, sy, dx, dy = max(0, -ox), max(0, -oy), max(0, ox), max(0, oy)
            w, hh = min(256-sx, size[0]-dx), min(256-sy, size[1]-dy)
            out[dy:dy+hh, dx:dx+w] = h[sy:sy+hh, sx:sx+w]
    return out

h = np.clip(dem(), 0, None)
# warna menurut ketinggian: hijau zaitun -> cokelat muda -> cokelat tua -> puncak terang
ks = [0, 120, 350, 800, 1600, 2600, 3700]
cs = np.array([(112,128,70), (134,140,76), (166,146,86), (180,134,84), (156,108,72), (140,104,84), (205,190,170)], np.float32)
rgb = np.stack([np.interp(h, ks, cs[:, i]) for i in range(3)], -1).astype(np.float32)
# bayangan lereng (matahari dari barat laut)
mpp = 156543.03 * math.cos(math.radians(7.5)) / 2**Z
gy, gx = np.gradient(h, mpp)
zf = 5.0
nx, ny, nz = -gx*zf, -gy*zf, np.ones_like(h)
ln = np.sqrt(nx*nx + ny*ny + nz*nz)
lx, ly, lz = -0.5, -0.5, 0.707
shade = (nx*lx + ny*ly + nz*lz) / ln
rgb *= (0.45 + 0.78*np.clip(shade, 0, 1))[..., None]
rng = np.random.default_rng(7)
rgb += (rng.random(h.shape, np.float32) - .5)[..., None] * 12

def pts(r): return [(px(a)-x0, py(b)-y0) for a, b in r]
mask = Image.new("L", size, 0); d = ImageDraw.Draw(mask)
g = json.load(open("public/basemap/land_asia_10m.geojson"))["features"][0]["geometry"]
for p in (g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]):
    d.polygon(pts(p[0]), fill=255)
    for hole in p[1:]: d.polygon(pts(hole), fill=0)

img = Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8))
if "--fake" not in sys.argv:
    url = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_rivers_lake_centerlines.geojson"
    dr = ImageDraw.Draw(img)
    for f in json.load(urllib.request.urlopen(url, timeout=120))["features"]:
        gm = f["geometry"]
        if not gm: continue
        for l in (gm["coordinates"] if gm["type"] == "MultiLineString" else [gm["coordinates"]]):
            if any(W < a < E and S < b < Nn for a, b in l): dr.line(pts(l), fill=(105,190,214), width=3, joint="curve")

# laut transparan agar menyatu dengan peta dasar; tepi kotak dihaluskan
alpha = np.asarray(mask.filter(ImageFilter.GaussianBlur(.8)), np.float32)
yy, xx = np.mgrid[0:size[1], 0:size[0]]
alpha *= np.clip(np.minimum.reduce([xx, size[0]-1-xx, yy, size[1]-1-yy]) / 60, 0, 1)
img.putalpha(Image.fromarray(alpha.astype(np.uint8)))
img.save("public/basemap/relief_java.webp", quality=90)
lon = lambda x: x/N*360 - 180
lat = lambda y: math.degrees(2*math.atan(math.exp((1 - 2*y/N)*math.pi)) - math.pi/2)
print("bounds", [round(lon(x0), 5), round(lat(y1), 5), round(lon(x1), 5), round(lat(y0), 5)])
