# v0.22–v0.25: cuts painted battle-map props off their flat magenta background into lean WebP sprites with alpha.
# Usage: python3 tools/cut_props.py [only_shared]
import numpy as np, os, sys
from PIL import Image, ImageFilter
from scipy import ndimage

A = '/cursor/stores/user/grok-bot/agents/af325b9c-5802-45ad-aed6-55c512f7df46/assets/'
ROOT = os.path.join(os.path.dirname(__file__), '..', 'assets', 'props')

DOCK = {  # Docklands v0.22 set -> assets/props/docklands/
  'truck-grey': ('3025ba95', 560), 'van-white': ('ba2897ea', 560), 'van-dark': ('1ca5ea37', 560), 'truck-wreck': ('7a2efdc8', 560),
  'crate-wood': ('33ae75b4', 220), 'crate-wrap': ('3f37ab27', 220), 'crate-steel': ('d33ca947', 220),
  'barrier-yellow': ('99c1bed4', 220), 'barrier-red': ('e5774318', 220),
  'barrel-red': ('f60b2fec', 110), 'barrel-burn': ('e9934653', 110), 'barrel-wreck': ('3efaa628', 120),
  'lamp': ('18bf048e', 120), 'tug': ('9efac850', 300), 'desk': ('a81b48c3', 220), 'shelf': ('5d0a1c06', 220), 'bollard': ('13f95348', 70), 'tyres': ('2d3f1f21', 200),
}

SHARED = {  # v0.25 all-maps set -> assets/props/shared/
  # Vehicles & transport
  'sedan-blue': ('2e0aaa66', 440), 'sedan-black': ('d8df31b6', 440), 'sedan-red': ('81a7c87f', 440), 'sedan-taxi': ('69a088b7', 440),
  'forklift': ('98cd543d', 260), 'rusty-boat': ('7d8b5ca3', 440), 'wagon': ('f3ecc087', 520),
  # Street furniture & urban
  'planter': ('e26dcf66', 240), 'dumpster': ('0fc576fd', 240), 'bin': ('c5386704', 140),
  'phone-box': ('c77fcc67', 160), 'bus-shelter': ('1a703222', 260), 'bench': ('b5ca8aba', 220),
  'postbox': ('f89c3d17', 130), 'skip': ('f5cd8345', 260),
  # Foliage & bayou
  'tree': ('81496c7b', 300), 'hedge': ('8d2cd68f', 240), 'reeds': ('2d4912d0', 180), 'stump': ('86bbfea0', 200),
  'traps': ('a45b404e', 220), 'still': ('6989b552', 220), 'lantern': ('12ab2315', 140), 'stilt-shack': ('95eb4886', 480),
  # Wharf & industrial
  'gas-tank': ('b69770a4', 280), 'crane-base': ('e55c527f', 240), 'fish-stall': ('5f5172cf', 260),
  'ice-box': ('6d7f3340', 200), 'warehouse': ('7bf2d1e9', 480), 'press': ('7af6fef9', 460),
  'pipes': ('4ef610db', 260), 'beams': ('3ad0272a', 260), 'scrap': ('8f0f6716', 240),
  'workbench': ('d326f691', 240), 'conveyor': ('a52346b8', 460),
  # Neon strip, club & estate
  'neon-shop': ('384b2c9c', 480), 'neon-sign': ('53d3f1d4', 160), 'speakers': ('90ea9f53', 200),
  'booth': ('eae68e07', 260), 'rope': ('ba752fdb', 220), 'garage': ('78ba9045', 480),
}

FIX = {  # blank out small painted lettering (number plates) before cutting: (x0, y0, x1, y1) in source px
  'van-white': [(728, 474, 772, 502)],
}
# Props that legitimately contain pink/magenta glow inside the sprite (protect interior from magenta keying & global purple despill)
KEEP_MAGENTA = {'neon-shop'}

files = os.listdir(A)
def src(prefix): return A + next(f for f in files if f.startswith(prefix))

def cut_set(spec, subdir):
    out_dir = os.path.join(ROOT, subdir)
    os.makedirs(out_dir, exist_ok=True)
    total = 0
    for name, (pre, width) in spec.items():
        img0 = Image.open(src(pre)).convert('RGB')
        im = np.asarray(img0).astype(np.float32).copy()
        for (x0, y0, x1, y1) in FIX.get(name, []):
            patch = im[y0:y1, x0:x1]
            im[y0:y1, x0:x1] = np.median(patch.reshape(-1, 3), axis=0) * 0.8
        r0, g0, b0 = im[..., 0], im[..., 1], im[..., 2]
        border = np.concatenate([im[:6].reshape(-1, 3), im[-6:].reshape(-1, 3), im[:, :6].reshape(-1, 3), im[:, -6:].reshape(-1, 3)])
        bg = np.median(border, axis=0)
        d = np.sqrt(((im - bg) ** 2).sum(-1))
        mag = (np.minimum(r0, b0) - g0 > 40) & (np.abs(r0 - b0) < 80)
        hard = (d < 80) | mag
        lab, n = ndimage.label(hard)
        edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
        bgm = np.isin(lab, list(edge))
        if name not in KEEP_MAGENTA:
            lab2, n2 = ndimage.label((d < 60) & ~bgm)
            if n2:
                sizes = ndimage.sum(np.ones_like(d), lab2, range(1, n2 + 1))
                keep = np.zeros(n2 + 1, bool); keep[1:] = sizes >= 10
                bgm |= keep[lab2]
        pur = (np.minimum(r0, b0) - g0 > 18) & (np.abs(r0 - b0) < 70) & ~bgm
        lab3, n3 = ndimage.label(pur)
        touch = set(np.unique(lab3[ndimage.binary_dilation(bgm, iterations=2) & pur])) - {0}
        bgm |= np.isin(lab3, list(touch))
        if name not in KEEP_MAGENTA:
            lab4, n4 = ndimage.label(mag & ~bgm)
            if n4:
                sz4 = ndimage.sum(np.ones_like(d), lab4, range(1, n4 + 1))
                k4 = np.zeros(n4 + 1, bool); k4[1:] = sz4 >= 6
                bgm |= k4[lab4]
        bgm = ndimage.binary_opening(bgm, iterations=1) | (d < 40 if name not in KEEP_MAGENTA else np.zeros_like(bgm))
        alpha = np.where(bgm, 0.0, 1.0).astype(np.float32)
        near = ndimage.binary_dilation(bgm, iterations=2) & ~bgm
        soft = np.clip((d - 70) / 110, 0, 1)
        alpha[near] = np.minimum(alpha[near], soft[near])
        spill = ndimage.binary_dilation(bgm, iterations=5) & ~bgm
        lim = g0 + 18
        im[..., 0] = np.where(spill, np.minimum(r0, np.maximum(lim, r0 * 0.8)), r0)
        im[..., 2] = np.where(spill, np.minimum(b0, np.maximum(lim, b0 * 0.7)), b0)
        if name not in KEEP_MAGENTA:
            r1, g1, b1 = im[..., 0], im[..., 1], im[..., 2]
            pt = (np.minimum(r1, b1) - g1 > 10) & (np.abs(r1 - b1) < 60)
            im[..., 0] = np.where(pt, np.minimum(r1, g1 + 10), r1)
            im[..., 2] = np.where(pt, np.minimum(b1, g1 + 10), b1)
        a8 = Image.fromarray((alpha * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.6))
        out = Image.fromarray(im.clip(0, 255).astype(np.uint8), 'RGB'); out.putalpha(a8)
        bb = out.getchannel('A').point(lambda v: 255 if v > 20 else 0).getbbox()
        out = out.crop(bb)
        hh = round(out.height * width / out.width)
        out = out.resize((width, hh), Image.LANCZOS)
        p = os.path.join(out_dir, name + '.webp')
        out.save(p, 'WEBP', quality=80, method=6)
        sz = os.path.getsize(p); total += sz
        print(f'{subdir}/{name:16s} {out.size[0]:3d}x{out.size[1]:3d}  {sz/1024:5.1f} KB')
    print(f'--- {subdir}: {len(spec)} sprites, {total/1024:.1f} KB ---')

if 'only_shared' not in sys.argv:
    cut_set(DOCK, 'docklands')
    t = Image.open(src('b6a82d0b')).convert('L').resize((384, 216), Image.LANCZOS)
    t.save(os.path.join(ROOT, 'docklands', 'container-tex.webp'), 'WEBP', quality=72, method=6)
cut_set(SHARED, 'shared')
