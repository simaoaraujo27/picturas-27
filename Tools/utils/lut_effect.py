"""3D colour LUTs shared by the image microservice and the video worker.

Presets are standard .cube files bundled in Tools/utils/luts. The parser only
accepts 3D LUTs on the required 17/33/65 grids with normalised RGB data;
interpolation is trilinear with an optional blend intensity between the
original and full LUT.
"""
import math
import os
import re
from functools import lru_cache

import numpy as np
from PIL import Image, ImageFilter

PRESETS = ("sepia", "high_contrast", "black_white", "cinematic")
ALLOWED_LUT_SIZES = (17, 33, 65)
MAX_LUT_BYTES = 16 * 1024 * 1024
LUT_DIR = os.path.join(os.path.dirname(__file__), "luts")
PRESET_PATHS = {name: os.path.join(LUT_DIR, f"{name}.cube") for name in PRESETS}
_SIZE_RE = re.compile(r"^[0-9]+$")


class InvalidLut(ValueError):
    """LUT parameters or cubes are missing or outside the allowed limits."""


def validate_lut_params(params):
    if not isinstance(params, dict):
        raise InvalidLut("LUT params are required")
    for key in ("preset", "intensity"):
        if key not in params:
            raise InvalidLut(f"LUT params are missing '{key}'")
    preset = params["preset"]
    if not isinstance(preset, str) or preset not in PRESETS:
        raise InvalidLut(f"LUT preset must be one of: {', '.join(PRESETS)}")
    intensity = params["intensity"]
    if isinstance(intensity, bool) or not isinstance(intensity, (int, float)) or not math.isfinite(intensity):
        raise InvalidLut("LUT intensity must be a number")
    if not 0.0 <= intensity <= 1.0:
        raise InvalidLut("LUT intensity must be between 0 and 1")


def parse_cube(content):
    """Parses a 3D .cube file into a float table indexed as table[r, g, b]."""
    if not isinstance(content, str):
        raise InvalidLut("LUT cube content must be text")
    if len(content.encode("utf-8")) > MAX_LUT_BYTES:
        raise InvalidLut("LUT cube exceeds the maximum file size")
    content = content.lstrip("\ufeff")

    size = None
    rows = []
    for line in content.splitlines():
        stripped = line.strip()
        if not stripped or stripped.startswith("#"):
            continue
        parts = stripped.split()
        if size is None:
            if parts[0] == "TITLE":
                continue
            if parts[0] == "LUT_1D_SIZE":
                raise InvalidLut("Only 3D LUTs (LUT_3D_SIZE) are supported")
            if parts[0] != "LUT_3D_SIZE":
                raise InvalidLut("LUT cube must start with LUT_3D_SIZE")
            if len(parts) != 2 or not _SIZE_RE.match(parts[1]):
                raise InvalidLut("LUT_3D_SIZE must be an integer")
            size = int(parts[1])
            if size not in ALLOWED_LUT_SIZES:
                allowed = ", ".join(str(value) for value in ALLOWED_LUT_SIZES)
                raise InvalidLut(f"LUT_3D_SIZE must be one of: {allowed}")
            continue

        if len(parts) != 3:
            raise InvalidLut("Each LUT data row must contain three RGB values")
        try:
            values = [float(token) for token in parts]
        except ValueError:
            raise InvalidLut("LUT data must be numeric RGB values") from None
        if any(not math.isfinite(v) or not 0.0 <= v <= 1.0 for v in values):
            raise InvalidLut("LUT data values must be between 0 and 1")
        if len(rows) >= size ** 3:
            raise InvalidLut("LUT cube has more rows than LUT_3D_SIZE^3")
        rows.append(values)

    if size is None:
        raise InvalidLut("LUT cube is missing LUT_3D_SIZE")
    if len(rows) != size ** 3:
        raise InvalidLut(
            f"LUT cube has {len(rows)} rows, expected {size ** 3} for size {size}"
        )
    # .cube rows vary red fastest, then green, then blue.
    return (
        np.asarray(rows, dtype=np.float32)
        .reshape(size, size, size, 3)
        .transpose(2, 1, 0, 3)
        .copy()
    )


def load_cube(path):
    try:
        if os.path.getsize(path) > MAX_LUT_BYTES:
            raise InvalidLut("LUT cube exceeds the maximum file size")
        with open(path, "rb") as handle:
            raw = handle.read()
    except OSError as error:
        raise InvalidLut(f"LUT cube could not be read: {path}") from error
    if len(raw) > MAX_LUT_BYTES:
        raise InvalidLut("LUT cube exceeds the maximum file size")
    try:
        content = raw.decode("utf-8-sig")
    except UnicodeDecodeError as error:
        raise InvalidLut("LUT cube is not valid UTF-8 text") from error
    return parse_cube(content)


@lru_cache(maxsize=None)
def load_preset(preset):
    if preset not in PRESET_PATHS:
        raise InvalidLut("Unknown LUT preset")
    path = PRESET_PATHS[preset]
    if not os.path.isfile(path):
        raise InvalidLut(f"Bundled LUT preset '{preset}' is missing")
    return load_cube(path)


def apply_lut_table(img: Image.Image, table, intensity: float = 1.0) -> Image.Image:
    """Applies a parsed 3D LUT table with trilinear interpolation and intensity."""
    rgb = img.convert("RGB")
    if intensity <= 0:
        return rgb
    # Color3DLUT expects table[b, g, r, channels] order (red varies fastest).
    lut = ImageFilter.Color3DLUT(table.shape[0], np.ascontiguousarray(table.transpose(2, 1, 0, 3)))
    graded = rgb.filter(lut)
    if intensity >= 1:
        return graded
    return Image.blend(rgb, graded, float(intensity))


def apply_lut(img: Image.Image, params: dict) -> Image.Image:
    """Applies a bundled LUT preset blended by `intensity` (0-1)."""
    validate_lut_params(params)
    if params["intensity"] == 0:
        return img.convert("RGB")
    return apply_lut_table(img, load_preset(params["preset"]), float(params["intensity"]))
