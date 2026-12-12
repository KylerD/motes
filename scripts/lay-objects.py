# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy", "opencv-python-headless<5", "pillow"]
# ///
"""Lays painted objects over the masters, so a seasonal painting differs from the everyday one by its
objects and by nothing else.

    uv run scripts/lay-objects.py <spec.json> <attempts-dir>

The image tool repaints a whole picture to add one thing, and each repaint drifts a little everywhere
else: a print on a wall changes, a small lamp goes missing. This takes only the objects from the
tool's attempts and leaves every other pixel as the master, so masks, crops and the matched evening
state still line up, and an ordinary day's painting is still under the season's.

The spec (kept beside the masters) names the objects once and, for each painting, the attempt each
object comes from and the prompt that painted it. An attempt must sit on its master pixel for pixel;
the image tool sometimes returns one a pixel or two narrower, and that is stretched back to fit.
Two kinds of object:

- thin: something drawn in thin strokes along a path, such as a paper chain. Its mask is the thin
  painted detail within `reach` pixels of the path that the master does not have, so the wall shows
  through the gaps between links. It is found again for each painting, because a relight redraws it,
  and joined with the first painting's, because a relight can leave a link the colour of the wall
  behind it and the link's inside would be lost.
- solid: one filled thing in a box, such as a parcel. Its mask is the largest patch that changed in
  the box, filled. It is found on the first painting it appears in and kept for the rest, because a
  relight changes everything a little and only a direct edit of the master gives a clean outline.

A thin object can be laid lower than its attempt painted it: `"drop": [[x0, d0], [x1, d1]]` beside
the attempt's name lowers it by d0 pixels at x0 and d1 at x1, on one straight lean through both, for
a chain that hung across a lamp it should hang below while its far end stays pinned where it was.
The object's paths say where it ends up.

A painting relit from another one names it as `relitFrom`, and its record then gives that as the
source and the master as the lighting reference, as the other relit masters do.

When there is no relight to take a solid object from, it can borrow another painting's attempt:
`"lightFrom": "<the master that attempt was painted over>"` scales the object's colours by how the
ground round it differs between that master and this one.

Masks are feathered by about a pixel. Each painting is written to art/scenes with its prompt and
provenance embedded and in a JSON sidecar, like every other master; a master this did not lay is
never written over. `<output>.laid.jpg` in the attempts folder shows the masks' outlines over the
result for a close look.
"""
import json
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image
from PIL.PngImagePlugin import PngInfo

ROOT = Path(__file__).resolve().parents[1]
MASTERS = ROOT / 'art' / 'scenes'


def load(path, size=None):
    image = Image.open(path).convert('RGB')
    if size and image.size != size:
        if abs(image.size[0] - size[0]) > 2 or image.size[1] != size[1]:
            raise SystemExit(f'{path.name} is {image.size[0]}x{image.size[1]}; its master is {size[0]}x{size[1]}')
        image = image.resize(size, Image.LANCZOS)
    return np.asarray(image, np.float32)


def feathered(mask, grow, sigma):
    brush = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * grow + 1, 2 * grow + 1))
    return cv2.GaussianBlur(cv2.dilate(mask.astype(np.uint8), brush).astype(np.float32), (0, 0), sigma)


def thin_mask(master, attempt, paths, reach):
    near = np.zeros(master.shape[:2], np.uint8)
    for path in paths:
        cv2.polylines(near, [np.array(path, np.int32)], False, 1, 2 * reach)
    differs = cv2.GaussianBlur(np.abs(attempt - master).max(axis=2), (0, 0), 1) > 22
    backdrop = cv2.medianBlur(attempt.astype(np.uint8), 25).astype(np.float32)
    strokes = (near > 0) & differs & (np.abs(attempt - backdrop).max(axis=2) > 20)
    strokes = cv2.morphologyEx(strokes.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
    count, labels, stats, _ = cv2.connectedComponentsWithStats(strokes)
    return feathered(np.isin(labels, [i for i in range(1, count) if stats[i, 4] >= 12]), 1, 1.0)


def solid_mask(master, attempt, box):
    x0, y0, x1, y1 = box
    inside = np.zeros(master.shape[:2], bool)
    inside[y0:y1, x0:x1] = True
    changed = (cv2.GaussianBlur(np.abs(attempt - master).max(axis=2), (0, 0), 1.5) > 20) & inside
    changed = cv2.morphologyEx(changed.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
    count, labels, stats, _ = cv2.connectedComponentsWithStats(changed)
    if count < 2:
        raise SystemExit(f'nothing changed inside {box}')
    patch = (labels == 1 + int(np.argmax(stats[1:, 4]))).astype(np.uint8)
    contours, _ = cv2.findContours(patch, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    return feathered(cv2.drawContours(np.zeros_like(patch), contours, -1, 1, cv2.FILLED), 2, 1.5)


def save_master(pixels, painting, spec, prompt):
    master = f"art/scenes/{painting['master']}.png"
    source = {'sourceAsset': f"art/scenes/{painting['relitFrom']}.png", 'lightingReference': master} if 'relitFrom' in painting else {'sourceAsset': master}
    provenance = {
        'tool': spec['tool'], 'client': spec['client'], 'mode': painting['mode'],
        **source, 'sourceDimensions': {'width': pixels.shape[1], 'height': pixels.shape[0]},
        'generationDate': spec['generationDate'],
        'laidOverMaster': {name: {**{key: source[key] for key in ('attempt', 'drop', 'lightFrom') if key in source}, **spec['objects'][name]} for name, source in painting['take'].items()},
        'assessment': painting['assessment'],
    }
    out, record = MASTERS / f"{painting['output']}.png", MASTERS / f"{painting['output']}.png.json"
    if out.exists() and not (record.exists() and 'laidOverMaster' in json.loads(record.read_text(encoding='utf-8'))):
        raise SystemExit(f'{out.name} is a master this did not lay; it is left alone')
    text = PngInfo()
    text.add_itxt('prompt', prompt)
    text.add_itxt('provenance', json.dumps(provenance, ensure_ascii=False))
    Image.fromarray(pixels).save(out, pnginfo=text, optimize=True)
    sidecar = {'prompt': prompt, **provenance, 'outputFile': f'art/scenes/{out.name}', 'outputDimensions': provenance['sourceDimensions']}
    record.write_text(json.dumps(sidecar, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')


def main():
    spec_path, attempts = Path(sys.argv[1]), Path(sys.argv[2])
    spec = json.loads(spec_path.read_text(encoding='utf-8'))
    kept, thin_before = {}, {}
    for painting in spec['paintings']:
        master = load(MASTERS / f"{painting['master']}.png")
        size = (master.shape[1], master.shape[0])
        result, outline, report = master.copy(), np.zeros(master.shape[:2], bool), []
        for name, source in painting['take'].items():
            thing, attempt, under = spec['objects'][name], load(attempts / source['attempt'], size), master
            if 'drop' in source:
                if thing['kind'] != 'thin':
                    raise SystemExit(f'{name} keeps the outline it was first found with, so it cannot be laid lower')
                (x0, d0), (x1, d1) = source['drop']
                lean = (d1 - d0) / (x1 - x0)
                lowered = np.float32([[1, 0, 0], [lean, 1, d0 - lean * x0]])
                attempt, under = (cv2.warpAffine(image, lowered, size, flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
                                  for image in (attempt, master))
            if thing['kind'] == 'thin':
                mask = thin_mask(under, attempt, thing['paths'], thing['reach'])
                if not (mask > .5).any():
                    raise SystemExit(f"{name}: nothing painted along its paths in {source['attempt']}")
                if name in thin_before:
                    a, b = thin_before[name] > .5, mask > .5
                    report.append(f'{name} shares {(a & b).sum() / max(1, (a | b).sum()):.2f} of its pixels with the first painting')
                    mask = np.maximum(mask, thin_before[name])
                thin_before.setdefault(name, mask)
            else:
                if name not in kept:
                    kept[name] = solid_mask(under, attempt, thing['box'])
                mask = kept[name]
                if 'lightFrom' in source:
                    around = (feathered(mask > .5, 12, 1.0) > .5) & (feathered(mask > .5, 3, 1.0) < .5)
                    attempt = attempt * (master[around].mean(axis=0) / load(MASTERS / f"{source['lightFrom']}.png")[around].mean(axis=0))
            result += mask[..., None] * (attempt - result)
            outline |= cv2.Canny((mask > .5).astype(np.uint8) * 255, 50, 150) > 0
            report.append(f'{name} {int((mask > .5).sum())} px')
        pixels = np.clip(result + .5, 0, 255).astype(np.uint8)
        painted_by = {}
        for name, source in painting['take'].items():
            painted_by.setdefault(source['prompt'], []).append(name)
        save_master(pixels, painting, spec, '\n\n'.join(
            f"[{', '.join(names)}]\n{(attempts / file).read_text(encoding='utf-8').strip()}" for file, names in painted_by.items()))
        look = pixels.copy()
        look[outline] = (0, 255, 255)
        Image.fromarray(look).save(attempts / f"{painting['output']}.laid.jpg", quality=93)
        print(f"{painting['output']}: " + '; '.join(report))


if __name__ == '__main__':
    main()
