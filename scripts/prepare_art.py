"""Crops and recolors the free source art into src/art. Only needed to change which art is used.

Usage: python3 -I scripts/prepare_art.py <space-kit "Isometric" folder> <moon_03 texture .jpg> src/art
Needs Pillow.
"""
import colorsys, os, sys
from PIL import Image

kit, moon, out = sys.argv[1:4]
CRIMSON, VIOLET, TEAL, SLATE = 345 / 360, 282 / 360, 187 / 360, 226 / 360
DIRS = ["NE", "NW", "SE", "SW"]
# game name: (kit name, new hue for the orange parts or None, directions, output width)
PIECES = {
    "bolt": ("turret_single", None, DIRS, 120),
    "cannon": ("turret_double", None, DIRS, 140),
    "harvester": ("craft_miner", None, ["SE"], 200),
    "mist": ("machine_barrelLarge", TEAL, ["SE"], 100),
    "skiff": ("craft_racer", CRIMSON, DIRS, 130),
    "crawler": ("craft_cargoB", CRIMSON, DIRS, 170),
    "glider": ("craft_speederD", CRIMSON, DIRS, 150),
    "breaker": ("craft_miner", CRIMSON, DIRS, 200),
    "jammer": ("craft_speederB", VIOLET, DIRS, 150),
    "boss": ("craft_cargoA", CRIMSON, DIRS, 260),
    "refinery": ("hangar_largeB", None, ["SE"], 330),
    "tank": ("rocket_fuelB", None, ["SE"], 100),
    "dish": ("satelliteDish_large", None, ["SE"], 90),
    "rockA": ("rock_largeA", SLATE, ["SE"], 100),
    "rockB": ("rock_largeB", SLATE, ["SE"], 100),
    "crystal": ("rock_crystalsLargeB", SLATE, ["SE"], 90),
}


def recolor(im, hue):
    px = im.load()
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = px[x, y]
            h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
            if a and s > 0.3 and h < 0.17:
                if hue == SLATE:
                    s, v = s * 0.6, v * 0.85
                elif hue == CRIMSON:
                    s, v = min(1, s * 1.05), v * 0.88
                px[x, y] = (*[round(c * 255) for c in colorsys.hsv_to_rgb(hue, s, v)], a)
    return im


for name, (src, hue, dirs, width) in PIECES.items():
    ims = [Image.open(os.path.join(kit, f"{src}_{d}.png")).convert("RGBA") for d in dirs]
    boxes = [i.getbbox() for i in ims]
    box = (min(b[0] for b in boxes), min(b[1] for b in boxes), max(b[2] for b in boxes), max(b[3] for b in boxes))
    for d, im in zip(dirs, ims):
        im = im.crop(box)
        im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
        if hue is not None:
            im = recolor(im, hue)
        im.save(os.path.join(out, f"{name}_{d}.png" if len(dirs) > 1 else f"{name}.png"), optimize=True)

Image.open(moon).convert("L").resize((512, 512), Image.LANCZOS).save(os.path.join(out, "ground.jpg"), quality=82)
