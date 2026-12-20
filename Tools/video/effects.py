"""Per-frame effects used by the video worker.

Each function mirrors exactly the PIL operation of the matching image
microservice (Tools/<tool>/<tool>.py), so that the same effect produces the
same result on an image and on every frame of a video. Parameter names are
the same ones the frontend already sends to the image tools.
"""
from PIL import Image, ImageEnhance, ImageOps

from utils.lut_effect import apply_lut
from utils.range_effect import InvalidRangeEffect, validate_apply_range_params
from utils.text_effect import apply_text_overlay


def brightness(img: Image.Image, brightness: float) -> Image.Image:
    return ImageEnhance.Brightness(img).enhance(float(brightness))


def contrast(img: Image.Image, contrastFactor: float) -> Image.Image:
    return ImageEnhance.Contrast(img).enhance(float(contrastFactor))


def saturation(img: Image.Image, saturationFactor: float) -> Image.Image:
    return ImageEnhance.Color(img).enhance(float(saturationFactor))


def rotate(img: Image.Image, degrees: float) -> Image.Image:
    return img.rotate(float(degrees), expand=True)


def resize(img: Image.Image, width: int, height: int) -> Image.Image:
    return img.resize((int(width), int(height)))


def binarization(img: Image.Image, threshold: int) -> Image.Image:
    t = int(threshold)
    gray = ImageOps.grayscale(img).point(lambda x: 0 if x < t else 255)
    return gray.convert("RGB")


def cut(img: Image.Image, left: int, top: int, right: int, bottom: int) -> Image.Image:
    return img.crop((int(left), int(top), int(right), int(bottom)))


def border(img: Image.Image, borderWidth: int, r: int, g: int, b: int) -> Image.Image:
    return ImageOps.expand(img, border=int(borderWidth), fill=(int(r), int(g), int(b)))


def text_overlay(img: Image.Image, **params) -> Image.Image:
    return apply_text_overlay(img, params)


def lut(img: Image.Image, **params) -> Image.Image:
    return apply_lut(img, params)


# Effects applied frame by frame
FRAME_EFFECTS = {
    "brightness": brightness,
    "contrast": contrast,
    "saturation": saturation,
    "rotate": rotate,
    "resize": resize,
    "binarization": binarization,
    "cut": cut,
    "border": border,
    "text_overlay": text_overlay,
    "lut": lut,
}

# Effects that act on time (only meaningful for video)
TIME_EFFECTS = {"trim", "speed"}

SUPPORTED = set(FRAME_EFFECTS) | TIME_EFFECTS | {"apply_range"}


class UnsupportedEffect(Exception):
    pass


def apply_frame_effects(img: Image.Image, tools: list, range_times: dict = None) -> Image.Image:
    """Applies the frame effects in `tools`, in the given order.

    `range_times` maps each `apply_range` tool's pipeline index to the current
    frame time in the video timeline at that point of the pipeline.
    """
    for index, tool in enumerate(tools):
        name = tool["procedure"]
        if name in TIME_EFFECTS:
            continue
        if name == "apply_range":
            params = tool.get("params") or {}
            validate_apply_range_params(params)
            if range_times is None or index not in range_times:
                raise InvalidRangeEffect("Range effect requires a frame timeline time")
            at_time = range_times[index]
            if params["start"] <= at_time < params["end"]:
                inner = params["tool"]
                img = FRAME_EFFECTS[inner](img, **(params["toolParams"] or {}))
                if img.mode != "RGB":
                    img = img.convert("RGB")
            continue
        fn = FRAME_EFFECTS.get(name)
        if fn is None:
            raise UnsupportedEffect(f"Effect '{name}' is not available for video")
        img = fn(img, **(tool.get("params") or {}))
        if img.mode != "RGB":
            img = img.convert("RGB")
    return img
