# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy", "opencv-python-headless", "pillow"]
# ///
"""The Motes finish: one painting pass over every painting, so each place reads as painted rather than
generated, and the four places read as one set. The brush, inks, glow and paper are the same for
every painting; beneath them a painting may carry a colour key of its own (below).

    uv run scripts/finish.py [name ...]    the masters in art/scenes -> finished PNGs in .cache/scenes/finished,
                                           <name> (base, 1672) and <name>@3840 (full)
    uv run scripts/finish.py --base-only [name ...]    the base tier alone, for a look test: no upscaler needed

Then `node scripts/encode-scenes.mjs` encodes the served tiers from the finished PNGs.

Kyle chose the look on 9 October 2026 from the test in spike/look/look.py: "gouache, light". Image
models give themselves away by surface: detail everywhere at the same sharpness, colour pushed to the
limit, pure blacks, and no medium. Gouache-light answers each of those and nothing more:

1. brush: a generalised Kuwahara filter, radius 3.2 px at 1672 wide, scaled with the tier so the
   strokes are the same size on every screen. Flat areas become soft dabs of paint; edges stay crisp.
   The test used radius 4; seeing it at full size, Kyle asked for the effect 20% lighter ("a smidge
   too blurry"), so the brush is 20% smaller.
2. inks: one set for every place. Chroma eased off the top, the darkest tone indigo and the lightest
   warm paper, shadows a little cool and lights a little warm.
3. glow: the soft halo round every lamp, window and sign that lofi backgrounds share (strength 0.15).
4. paper: a faint cold-press grain, strongest in the light washes (strength 0.03), seeded by position
   so every state of a place lies on one sheet.

Tried and declined in the same test: print (the inks and paper alone; still read as generated), heavier
gouache (a radius-6 brush; lost the small lights and faces of things), watercolour (blooms and pigment
edges; moved too far from the paintings) and ink and wash (indigo lines where tone turns; busy at
1672). A first grade lifted the ink to 0.13 and every place went milky violet, like a faded print.

Each painting's own colour (KEYS, 12 December 2026; Kyle was shown the look tests and left the
strengths as proposed). One set of inks for every place cost two things. It took the electricity out
of Neon rain's arrival: the sky behind the towers and the pink edge of the wet roof lost about a
third of their chroma. And the four evenings converged on indigo and amber, because the indigo ink pulls every
dark towards violet, so timber went plum and grey stone mauve. A key answers that for one painting,
by place and state, and a place's seasonal paintings take the keys of its ordinary ones:

- washes: thin glazes on the master, under the brush, each falling on a range of tones and, where
  tone alone cannot tell two things apart, inside a hand-placed region. Station evening: the cold
  loses most of its colour and the timber returns to tobacco, while the scarf's wine wool keeps
  most of what the violet's wash would take and turns towards red. Golden hour evening: bottle green in
  the near woods and the pond under an apricot horizon, with the valley's blue-violet air left as
  the inks make it. The last chapter evening: local colour only, petrol water that eases back to
  blue at the horizon and a brighter silver path, with the sky and its violet slit out of every
  wash's reach.
- spared hues: colours the inks ease less. Neon rain's arrival gets cyan round through cobalt to hot
  pink half way back to the master, measured on what the inks actually took (the ease and, on top
  of it, the ink and paper endpoints), and nothing else moves.

A painting with no key is finished exactly as before, byte for byte. Tried and declined: the app's
water outline as the coast's mask (too tight; it left ultramarine water round the edge), choosing
the meadow's blues by hue angle (purple blotches where the angle wraps), one green wash over the
whole meadow (grey stones went a sickly mint, and sky and mountains merged), green through every
distance of the meadow under a teal sky (too green beside the other three evenings: the valley lost
its air), the coast's water one petrol from shore to horizon (the review wanted it bluer towards
the horizon), apricot by height and lightness alone (the upper sky and the mountain faces went
mustard), the station's reds spared by tone alone (the window frames went back to plum: dark wool
and lamp-lit timber are one colour), its scarf kept out of every wash (the wool stayed the
master's plum, a colour nothing else in the keyed evening has, and a blind review preferred it
browned), and the wool kept wholly out of the violet's wash with a smaller turn (a pink cast on
the half-lit cream).

Everything works in place: the brush moves nothing more than a few pixels and the keys change colour
only, so masks, matched evening states, the water and the lights still line up.

Tiers: base is the master's own 1672 width. Full is 3840: the master upscaled four times with
Real-ESRGAN (realesrgan-ncnn-vulkan v0.2.5.0, BSD-3-Clause, run locally on the GPU; fetched into
.cache/tools/ on first use), cached in .cache/scenes/upscaled/, downsampled with Lanczos to 3840 and
finished at that width. The brush smooths over the upscaler's invented micro-detail. The upscaler's
own tiling leaves faint seams, so the master is cut into overlapping tiles here and feathered back
together, and no tile edge reaches the picture.
"""
import argparse
import hashlib
import io
import platform
import shutil
import subprocess
import urllib.request
import zipfile
from pathlib import Path
from typing import NamedTuple

import cv2
import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
ROOT = Path(__file__).resolve().parents[1]
MASTERS = ROOT / 'art' / 'scenes'
CACHE = ROOT / '.cache'
FINISHED = CACHE / 'scenes' / 'finished'
UPSCALED = CACHE / 'scenes' / 'upscaled'

BASE = 1672             # the masters' width, and the width the look was chosen at
FULL = 3840
BRUSH = 3.2             # Kuwahara radius at BASE
GLOW = 0.15
PAPER = 0.03
INK = np.array([0.035, 0.03, 0.075], np.float32)      # the darkest a Motes painting goes: indigo, not black
LIGHT = np.array([0.985, 0.965, 0.93], np.float32)    # and the lightest: warm paper, not white

MODEL = 'realesrgan-x4plus'
TILE, OVERLAP = 448, 48     # master px per upscaler tile, and how far each reaches into its neighbours
RELEASE = 'https://github.com/xinntao/Real-ESRGAN/releases/download/v0.2.5.0/realesrgan-ncnn-vulkan-20220424-{}.zip'
BUILDS = {  # platform -> (release asset, sha256)
    'Windows': ('windows', 'abc02804e17982a3be33675e4d471e91ea374e65b70167abc09e31acb412802d'),
    'Darwin': ('macos', 'e0ad05580abfeb25f8d8fb55aaf7bedf552c375b5b4d9bd3c8d59764d2cc333a'),
    'Linux': ('ubuntu', 'e5aa6eb131234b87c0c51f82b89390f5e3e642b7b70f2b9bbe95b6a285a40c96'),
}
TOOL = CACHE / 'tools' / 'realesrgan'


def load(path):
    return np.asarray(Image.open(path).convert('RGB'), np.float32) / 255.0


def save(img, path):
    Image.fromarray(np.clip(img * 255 + 0.5, 0, 255).astype(np.uint8)).save(path)


def lum(img):
    return img @ np.array([0.2126, 0.7152, 0.0722], np.float32)


# ---- the shared paper ---------------------------------------------------------------------

def fbm(h, w, cell, seed, octaves=4):
    """Unit-variance fractal noise with features about `cell` px, the same for every image this size."""
    rng = np.random.default_rng(seed)
    out, amp, c = np.zeros((h, w), np.float32), 1.0, float(cell)
    for _ in range(octaves):
        g = rng.standard_normal((max(2, int(h / c) + 2), max(2, int(w / c) + 2))).astype(np.float32)
        out += amp * cv2.resize(g, (w, h), interpolation=cv2.INTER_CUBIC)
        amp, c = amp * 0.5, c / 2
    return (out - out.mean()) / (out.std() + 1e-6)


def paper(h, w, s):
    """Cold-press paper: a slow mottle, fine tooth, and fibres running mostly one way; `s` scales its features with the tier."""
    mottle = fbm(h, w, 160 * s, 1, 3)
    grain = fbm(h, w, 3 * s, 2, 2)
    fibre = cv2.GaussianBlur(np.random.default_rng(3).standard_normal((h, w)).astype(np.float32), (0, 0), sigmaX=6 * s, sigmaY=0.6 * s)
    fibre = fibre / (fibre.std() + 1e-6)
    return 0.35 * mottle + 0.5 * grain + 0.3 * fibre


def on_paper(img, s):
    """Lays the image on the paper: the tooth shows most in the light washes, as on real paper."""
    h, w = img.shape[:2]
    light = 0.35 + 0.65 * lum(img)
    return np.clip(img * (1 + PAPER * paper(h, w, s) * light)[..., None], 0, 1)


# ---- the shared inks ----------------------------------------------------------------------

def grade(img):
    """One set of inks for every place: chroma eased off the top, blacks lifted to indigo and whites
    warmed to paper, shadows a little cool and lights a little warm."""
    lab = cv2.cvtColor(img, cv2.COLOR_RGB2Lab)
    L, a, b = lab[..., 0], lab[..., 1], lab[..., 2]
    c = np.hypot(a, b) + 1e-6
    k = 75.0 * np.tanh(c / 75.0) / c
    a, b = a * k, b * k
    t = L / 100.0
    a = a + 1.5 * (1 - t) ** 3
    b = b - 4.0 * (1 - t) ** 3 + 3.0 * t ** 4
    out = cv2.cvtColor(np.dstack([L, a, b]).astype(np.float32), cv2.COLOR_Lab2RGB)
    return INK + (LIGHT - INK) * np.clip(out, 0, 1)


def halation(img, s):
    """The soft glow round every light, warmer than the light itself."""
    bright = np.clip((lum(img) - 0.62) / 0.3, 0, 1)[..., None] * img
    glow = cv2.GaussianBlur(bright, (0, 0), 7 * s) * 0.6 + cv2.GaussianBlur(bright, (0, 0), 24 * s) * 0.4
    glow *= np.array([1.0, 0.82, 0.7], np.float32)
    return 1 - (1 - img) * (1 - GLOW * glow)


# ---- the brush ----------------------------------------------------------------------------

def kuwahara(img, r, sectors=8):
    """Generalised Kuwahara: eight overlapping sectors, and each pixel takes the mean of its quietest
    ones, weighted by 1/(1+(255Σσ²)^4)."""
    R = int(np.ceil(r))
    yy, xx = np.mgrid[-R:R + 1, -R:R + 1].astype(np.float32)
    dist = np.hypot(xx, yy)
    ang = np.arctan2(yy, xx)
    radial = np.exp(-(dist ** 2) / (2 * (r / 2) ** 2)) * (dist <= r)
    sq = img * img
    num, den = np.zeros_like(img), np.zeros(img.shape[:2], np.float32)
    for n in range(sectors):
        lobe = np.maximum(0.0, np.cos(ang - 2 * np.pi * n / sectors)) ** 3
        lobe[R, R] = 1.0
        k = (radial * lobe).astype(np.float32)
        k /= k.sum()
        m = cv2.filter2D(img, -1, k, borderType=cv2.BORDER_REFLECT)
        v = (cv2.filter2D(sq, -1, k, borderType=cv2.BORDER_REFLECT) - m * m).clip(0).sum(axis=2)
        wgt = 1.0 / (1.0 + (255.0 * v) ** 4)
        num += m * wgt[..., None]
        den += wgt
    return num / (den[..., None] + 1e-12)


# ---- each painting's own colour -----------------------------------------------------------

class Region(NamedTuple):
    """A hand-placed polygon in picture coordinates (0-1 across and down), so it holds at every tier
    and for every state of a place. `feather` softens its edge, as a fraction of the width."""
    points: tuple
    feather: float = 0.02


class Skip(NamedTuple):
    """Where a wash holds back: inside `region`, where every ramp in `tones` agrees (ramps as in
    Wash), by `amount` of its strength."""
    region: Region
    tones: dict
    amount: float = 1.0


class Wash(NamedTuple):
    """One thin glaze laid on the master, under the brush.

    It falls where every ramp in `tones` agrees, inside `region` if it has one, and holds back where
    it `skips`. A ramp names a channel of the master (L, a, b in Lab, chroma C, or y down the picture,
    0-1) and the values at which the wash is absent and at full strength. Where it falls, the wash
    scales the colour (a, b) by `chroma`, shifts it by `tint` and lifts the lightness by `light`."""
    tones: dict
    region: Region | None = None
    chroma: tuple = (1.0, 1.0)
    tint: tuple = (0.0, 0.0)
    light: float = 0.0
    skips: Skip | None = None


class Spared(NamedTuple):
    """Hues the shared inks ease less: `amount` of the way back to the brushed picture's chroma, between two
    Lab hue angles (counter-clockwise, in degrees), fading in over `soft` degrees inside each end."""
    amount: float
    hues: tuple
    soft: float = 20.0


class Key(NamedTuple):
    """A painting's own colour: its washes, the hues the inks spare, and a region no wash reaches."""
    washes: tuple = ()
    spared: Spared | None = None
    untouched: Region | None = None


def smoothstep(value, absent, full):
    t = np.clip((value - absent) / (full - absent), 0, 1)
    return t * t * (3 - 2 * t)


def cover(region, h, w):
    """How far each pixel lies inside a region, 0-1."""
    mask = np.zeros((h, w), np.float32)
    cv2.fillPoly(mask, [np.round(np.array(region.points) * (w, h)).astype(np.int32)], 1.0, cv2.LINE_AA)
    return cv2.GaussianBlur(mask, (0, 0), region.feather * w)


def toned(weight, tones, channels):
    """A weight narrowed to where every ramp in `tones` agrees."""
    for channel, (absent, full) in tones.items():
        weight = weight * smoothstep(channels[channel], absent, full)
    return weight


def washed(img, key):
    """The master in its own colour key. Each wash takes its reach from the master and is laid over the
    washes before it, so the order a key lists them in is part of the key."""
    if not key.washes:
        return img
    master = cv2.cvtColor(img, cv2.COLOR_RGB2Lab)
    h, w = master.shape[:2]
    channels = {'L': master[..., 0], 'a': master[..., 1], 'b': master[..., 2], 'C': np.hypot(master[..., 1], master[..., 2]),
                'y': np.broadcast_to(((np.arange(h, dtype=np.float32) + 0.5) / h)[:, None], (h, w))}
    reachable = 1 - cover(key.untouched, h, w) if key.untouched else np.ones((h, w), np.float32)
    out = master.copy()
    for wash in key.washes:
        weight = toned(reachable * cover(wash.region, h, w) if wash.region else reachable, wash.tones, channels)
        if wash.skips:
            weight = weight * (1 - toned(cover(wash.skips.region, h, w), wash.skips.tones, channels) * wash.skips.amount)
        out[..., 0] += weight * wash.light
        out[..., 1:] *= 1 + weight[..., None] * (np.array(wash.chroma, np.float32) - 1)
        out[..., 1:] += weight[..., None] * np.array(wash.tint, np.float32)
    return np.clip(cv2.cvtColor(out, cv2.COLOR_Lab2RGB), 0, 1)


def spare(inked, brushed, spared):
    """Hands the spared hues part of their chroma back after the inks, at the inked lightness and hue.
    Chroma only ever returns: where the inks added colour, as in the indigo darks, nothing changes."""
    if spared is None:
        return inked
    was, now = cv2.cvtColor(brushed, cv2.COLOR_RGB2Lab), cv2.cvtColor(inked, cv2.COLOR_RGB2Lab)
    chroma = np.hypot(now[..., 1], now[..., 2]) + 1e-6
    lost = np.maximum(np.hypot(was[..., 1], was[..., 2]) - chroma, 0)
    start, end = spared.hues
    past = (np.degrees(np.arctan2(was[..., 2], was[..., 1])) - start) % 360
    span = (end - start) % 360
    within = smoothstep(past, 0, spared.soft) * smoothstep(past, span, span - spared.soft)
    now[..., 1:] *= (1 + spared.amount * within * lost / chroma)[..., None]
    return np.clip(cv2.cvtColor(now, cv2.COLOR_Lab2RGB), INK, LIGHT)


# Last light station: the knitted scarf on the bench, where it lies in every evening of the place.
# The outline takes in boards and snow between the tassels and the scarf's navy and lit cream; the
# tones keep to its dark wine wool, which tone alone cannot tell from timber in lamplight.
SCARF = Region(((.0347, .6674), (.0490, .6493), (.0813, .6376), (.1083, .6334), (.1196, .6429), (.1298, .6801), (.1358, .7184),
                (.1447, .7630), (.1531, .7800), (.1633, .7875), (.1842, .7981), (.1986, .8130), (.2069, .8448), (.2087, .8735),
                (.2063, .9352), (.2022, .9522), (.1842, .9649), (.1615, .9756), (.1507, .9724), (.1388, .9596), (.1328, .9458),
                (.1340, .9086), (.1346, .8565), (.1256, .8459), (.1023, .8427), (.0843, .8342), (.0789, .8140), (.0700, .7736),
                (.0616, .7322), (.0574, .6939), (.0544, .6823)), feather=0.002)
WINE_WOOL = {'b': (-8, -2), 'L': (48, 34)}

# Golden hour: where the pond mirrors the gap in the mountains.
POND_SKY = Region(((.55, .83), (.60, .80), (.65, .83), (.66, .90), (.60, .94), (.54, .90)))

# The last chapter. The sky ends crisply on the horizon, which the violet slit touches. The bay is
# drawn generously, into the terrace, cliff, quay and flowers, because its wash only takes the blues;
# the app's own water outline (src/scenes/edition.ts) is tighter and left blue water round its edge.
COAST_SKY = Region(((.36, 0), (.76, 0), (.76, .3422), (.60, .3422), (.36, .3365)), feather=0.0012)
BAY = Region(((.34, .32), (.752, .32), (.745, .343), (.70, .405), (.695, .428), (.752, .447), (.776, .482), (.886, .537),
              (.95, .555), (1, .555), (1, .87), (.66, .87), (.64, .75), (.60, .70), (.47, .60), (.34, .56)), feather=0.006)
SILVER_PATH = Region(((.588, .33), (.628, .33), (.652, .42), (.65, .54), (.625, .64), (.565, .64), (.548, .54), (.56, .42)), feather=0.015)
CURTAIN = Region(((.265, 0), (.356, 0), (.352, .30), (.335, .47), (.345, .60), (.345, .75), (.262, .75), (.262, .50), (.27, .30)), feather=0.005)

# A painting's own colour, by place and state, laid beneath the shared brush, inks, glow and paper.
# A painting with no entry is finished by the shared steps alone.
KEYS = {
    # The owner's reference for this place was a saturated cobalt-and-fuchsia rainy city, and the
    # shared ease took the electricity out of it: cyan round through cobalt to hot pink come half
    # way back. The shelter's peach, skin tones and the lantern sit outside those hues.
    ('neon-rain', 'arrival'): Key(spared=Spared(0.5, hues=(180, 350))),

    # Cold, almost uncoloured blue-white snow and mountains against tobacco-brown timber and the
    # café's warmth, with the scarf's wool the one red on the platform.
    ('last-light-station', 'evening'): Key(washes=(
        # the violet leaves everything the lamps do not reach, but little of it leaves the scarf's wool,
        Wash({'b': (12, -4), 'a': (34, 22)}, chroma=(0.35, 1.0), skips=Skip(SCARF, WINE_WOOL, 0.7)),
        # and most of the blue leaves the cold
        Wash({'b': (-2, -18)}, chroma=(0.3, 0.42), tint=(-2, 0)),
        # the lit snow goes blue-white
        Wash({'b': (-4, -22), 'L': (25, 60)}, light=6),
        # timber the indigo ink turned plum goes back to tobacco
        Wash({'b': (-6, 8), 'L': (60, 35)}, tint=(-2, 10)),
        # and the wool turns from plum towards red, as the lamps would have it
        Wash(WINE_WOOL, region=SCARF, tint=(0, 9)),
    )),

    # Bottle green in the near woods and the pond, under a narrow apricot horizon. The valley keeps
    # its evening air: the mist, the mountains and the sky stay the smoky blue-violet of the shared
    # inks. The stone lantern keeps its warmth, because no wash takes a warm colour.
    ('golden-hour', 'evening'): Key(washes=(
        # the dark blues of the near woods and the pond become bottle green; distance is lighter,
        # so the green falls away with it, and it stops short of the peaks
        Wash({'b': (-8, -22), 'L': (30, 20), 'a': (18, 12), 'y': (0.16, 0.34)}, chroma=(0.5, 0.55), tint=(-20, 28)),
        # stone, bark and wood lean green rather than the ink's violet
        Wash({'b': (10, -6), 'L': (58, 40), 'a': (22, 12), 'C': (18, 8)}, tint=(-6, 8)),
        # the lit sky above the gap goes apricot, unless it is already as warm as the Halloween moon,
        Wash({'b': (-36, -22), 'L': (38, 50), 'C': (45, 30), 'y': (0.34, 0.26)}, tint=(3, 26)),
        # and so does its reflection
        Wash({'b': (-36, -22), 'L': (26, 38), 'C': (45, 30)}, POND_SKY, tint=(3, 26)),
    )),

    # Local colour, not a grade: the violet slit between the islands and the clouds is the last of
    # the sunset and stays as it is, over petrol-blue water with a brighter silver path.
    ('the-last-chapter', 'evening'): Key(untouched=COAST_SKY, washes=(
        # the water cools to petrol blue, deepest near the shore and easing back to blue at the
        # horizon: the ramp starts above the water, so the horizon keeps about two fifths of the wash
        Wash({'b': (-10, -26), 'a': (20, 15), 'L': (58, 42), 'y': (0.06, 0.70)}, BAY, chroma=(0.4, 0.5), tint=(-14, 3)),
        # the path brightens to silver, except where it is gold under the Halloween moon
        Wash({'L': (28, 50), 'b': (6, -6), 'a': (22, 12)}, SILVER_PATH, chroma=(0.5, 0.6), light=9),
        # the curtain's cool folds take a little of that silver
        Wash({'C': (22, 12), 'L': (22, 34)}, CURTAIN, chroma=(0.55, 1.0), tint=(0, -3), light=5),
    )),
}


PLACES = ('neon-rain', 'golden-hour', 'last-light-station', 'the-last-chapter')
SEASONS = ('halloween', 'midwinter')
EVENINGS = ('-night', '-dusk', *(f'-{season}-evening' for season in SEASONS))


def placed(painting):
    """A painting's place and state, read from its name: an arrival is <place> or <place>-<season>, an
    evening <place>-night, <place>-dusk or <place>-<season>-evening. A name that fits none of those
    stops the run: finished without a place, it would silently miss its place's colour key."""
    evening = next((suffix for suffix in EVENINGS if painting.endswith(suffix)), None)
    place = painting.removesuffix(evening) if evening else painting
    if not evening:
        for season in SEASONS:
            place = place.removesuffix(f'-{season}')
    if place not in PLACES:
        raise SystemExit(f'{painting}.png is not a painting of a place the finish knows ({", ".join(PLACES)}). '
                         'Add a new place to PLACES or a new season to SEASONS in scripts/finish.py.')
    return place, 'evening' if evening else 'arrival'


def key_for(painting):
    """A place's seasonal paintings take the keys of its ordinary ones: an arrival its arrival's, an
    evening its evening's."""
    return KEYS.get(placed(painting), Key())


def finish(img, key=Key()):
    """The gouache-light look at this image's width, over the painting's own colour key."""
    s = img.shape[1] / BASE
    brushed = kuwahara(washed(img, key), BRUSH * s)
    return on_paper(halation(spare(grade(brushed), brushed, key.spared), s), s)


# ---- upscaling ----------------------------------------------------------------------------

def realesrgan():
    """The portable Real-ESRGAN build, fetched from its official release and checked on first use."""
    exe = TOOL / ('realesrgan-ncnn-vulkan.exe' if platform.system() == 'Windows' else 'realesrgan-ncnn-vulkan')
    if exe.exists():
        return exe
    asset, digest = BUILDS[platform.system()]
    print('fetching Real-ESRGAN', RELEASE.format(asset))
    data = urllib.request.urlopen(RELEASE.format(asset)).read()
    if hashlib.sha256(data).hexdigest() != digest:
        raise SystemExit('Real-ESRGAN download did not match its checksum')
    TOOL.mkdir(parents=True, exist_ok=True)
    zipfile.ZipFile(io.BytesIO(data)).extractall(TOOL)
    exe.chmod(0o755)
    return exe


def upscale(master, model):
    """Four times the master, cut into overlapping tiles so the upscaler never tiles it itself, and
    feathered back together. Cached by the master's bytes and the model."""
    digest = hashlib.sha256(master.read_bytes()).hexdigest()[:12]
    out = UPSCALED / f'{master.stem}.{model}.{digest}.png'
    if out.exists():
        return load(out)
    src = np.asarray(Image.open(master).convert('RGB'))
    h, w = src.shape[:2]
    work = UPSCALED / 'tiles' / master.stem
    shutil.rmtree(work, ignore_errors=True)
    (work / 'in').mkdir(parents=True)
    (work / 'out').mkdir()
    tiles = []
    for y in range(0, h, TILE):
        for x in range(0, w, TILE):
            box = (max(0, x - OVERLAP), max(0, y - OVERLAP), min(w, x + TILE + OVERLAP), min(h, y + TILE + OVERLAP))
            name = f'{len(tiles):03d}.png'
            Image.fromarray(src[box[1]:box[3], box[0]:box[2]]).save(work / 'in' / name)
            tiles.append((name, box))
    # -t larger than any tile, so each tile is upscaled whole
    subprocess.run([str(realesrgan()), '-i', str(work / 'in'), '-o', str(work / 'out'), '-n', model,
                    '-m', str(TOOL / 'models'), '-s', '4', '-t', str(TILE + 2 * OVERLAP + 32), '-f', 'png'],
                   check=True, capture_output=True)
    acc, weight = np.zeros((4 * h, 4 * w, 3), np.float32), np.zeros((4 * h, 4 * w), np.float32)
    for name, (x0, y0, x1, y1) in tiles:
        tile = np.asarray(Image.open(work / 'out' / name).convert('RGB'), np.float32)
        if tile.shape[:2] != (4 * (y1 - y0), 4 * (x1 - x0)):
            # the build exits 0 and writes a tiny image when the GPU runs out of memory
            raise SystemExit(f'Real-ESRGAN failed on tile {name} of {master.name}')
        ramp = lambda n, lo, hi: np.minimum(
            1.0 if lo == 0 else np.clip((np.arange(n) + 0.5) / (8 * OVERLAP), 0, 1),
            1.0 if hi == 0 else np.clip((n - np.arange(n) - 0.5) / (8 * OVERLAP), 0, 1))
        wy = ramp(tile.shape[0], y0, h - y1)
        wx = ramp(tile.shape[1], x0, w - x1)
        wgt = np.outer(np.broadcast_to(wy, tile.shape[:1]), np.broadcast_to(wx, tile.shape[1:2]))
        acc[4 * y0:4 * y1, 4 * x0:4 * x1] += tile * wgt[..., None]
        weight[4 * y0:4 * y1, 4 * x0:4 * x1] += wgt
    big = np.clip(acc / weight[..., None] + 0.5, 0, 255).astype(np.uint8)
    UPSCALED.mkdir(parents=True, exist_ok=True)
    for stale in UPSCALED.glob(f'{master.stem}.{model}.*.png'):
        stale.unlink()
    Image.fromarray(big).save(out)
    shutil.rmtree(work)
    return big.astype(np.float32) / 255.0


def full_tier(master, model):
    """The full tier before its finish: the upscale, Lanczos-downsampled to FULL wide."""
    big = upscale(master, model)
    h, w = big.shape[:2]
    size = (FULL, round(FULL * h / w))
    return np.asarray(Image.fromarray(np.clip(big * 255 + 0.5, 0, 255).astype(np.uint8)).resize(size, Image.LANCZOS), np.float32) / 255.0


def main():
    parser = argparse.ArgumentParser(description=__doc__.split('\n\n')[0])
    parser.add_argument('names', nargs='*', help='painting names (default: every master)')
    parser.add_argument('--masters', type=Path, default=MASTERS)
    parser.add_argument('--model', default=MODEL)
    parser.add_argument('--base-only', action='store_true', help='finish the base tier alone, which needs no upscaler (for look tests)')
    args = parser.parse_args()
    FINISHED.mkdir(parents=True, exist_ok=True)
    masters = [args.masters / f'{n}.png' for n in args.names] or sorted(args.masters.glob('*.png'))
    keys = {master: key_for(master.stem) for master in masters}
    for master, key in keys.items():
        src = load(master)
        if src.shape[1] != BASE:
            raise SystemExit(f'{master.name} is {src.shape[1]} px wide; masters are {BASE}')
        save(finish(src, key), FINISHED / f'{master.stem}.png')
        if not args.base_only:
            save(finish(full_tier(master, args.model), key), FINISHED / f'{master.stem}@{FULL}.png')
        print('finished', master.stem)


if __name__ == '__main__':
    main()
