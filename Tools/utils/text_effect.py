"""Text overlay shared by the image microservice and the video worker.

Both use the bundled DejaVu Sans font and the same PIL math so identical
parameters produce the same overlay on an image and on every video frame.
"""
import math
import os
import re
from functools import lru_cache

from PIL import Image, ImageDraw, ImageFont

POSITIONS = (
    "top-left", "top-center", "top-right",
    "middle-left", "middle-center", "middle-right",
    "bottom-left", "bottom-center", "bottom-right",
)
MAX_TEXT_LENGTH = 200
MIN_FONT_SIZE = 8
MAX_FONT_SIZE = 512
CONTROL_RE = re.compile(r"[\x00-\x09\x0b-\x1f\x7f]")
COLOR_RE = re.compile(r"^#[0-9a-fA-F]{6}$")
FONT_PATH = os.path.join(os.path.dirname(__file__), "fonts", "DejaVuSans.ttf")


class InvalidTextOverlay(ValueError):
    """Text overlay parameters are missing or outside the allowed limits."""


def _number(value, name):
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
        raise InvalidTextOverlay(f"{name} must be a number")
    return float(value)


def validate_text_overlay_params(params):
    if not isinstance(params, dict):
        raise InvalidTextOverlay("Text overlay params are required")
    for key in ("text", "position", "fontSize", "color", "opacity"):
        if key not in params:
            raise InvalidTextOverlay(f"Text overlay params are missing '{key}'")

    text = params["text"]
    if not isinstance(text, str) or not text.strip():
        raise InvalidTextOverlay("Text overlay text is required")
    if len(text) > MAX_TEXT_LENGTH:
        raise InvalidTextOverlay(
            f"Text overlay text must be at most {MAX_TEXT_LENGTH} characters"
        )
    if CONTROL_RE.search(text):
        raise InvalidTextOverlay("Text overlay text contains unsupported control characters")

    if params["position"] not in POSITIONS:
        raise InvalidTextOverlay(f"Text overlay position must be one of: {', '.join(POSITIONS)}")

    size = _number(params["fontSize"], "Text overlay font size")
    if not size.is_integer() or not MIN_FONT_SIZE <= size <= MAX_FONT_SIZE:
        raise InvalidTextOverlay(
            f"Text overlay font size must be an integer between "
            f"{MIN_FONT_SIZE} and {MAX_FONT_SIZE}"
        )

    color = params["color"]
    if not isinstance(color, str) or not COLOR_RE.fullmatch(color):
        raise InvalidTextOverlay("Text overlay color must be a hex color (#RRGGBB)")

    opacity = _number(params["opacity"], "Text overlay opacity")
    if not 0.0 <= opacity <= 1.0:
        raise InvalidTextOverlay("Text overlay opacity must be between 0 and 1")


@lru_cache(maxsize=16)
def _font(size):
    if not os.path.isfile(FONT_PATH):
        raise InvalidTextOverlay("Bundled text font is missing")
    return ImageFont.truetype(FONT_PATH, size)


@lru_cache(maxsize=64)
def _layout(text, size):
    font = _font(size)
    spacing = max(4, round(size * 0.2))
    bbox = ImageDraw.Draw(Image.new("RGBA", (1, 1))).multiline_textbbox(
        (0, 0), text, font=font, spacing=spacing, align="left"
    )
    return bbox, spacing


def apply_text_overlay(img: Image.Image, params: dict) -> Image.Image:
    """Draws `params` text over a copy of `img` and returns an RGB image."""
    validate_text_overlay_params(params)
    text = params["text"]
    size = int(params["fontSize"])
    position = params["position"]
    r = int(params["color"][1:3], 16)
    g = int(params["color"][3:5], 16)
    b = int(params["color"][5:7], 16)
    alpha = int(round(float(params["opacity"]) * 255))
    font = _font(size)
    (x0, y0, x1, y1), spacing = _layout(text, size)

    width, height = x1 - x0, y1 - y0
    img_w, img_h = img.size
    margin = max(4, round(min(img_w, img_h) * 0.03))
    vertical, horizontal = position.split("-")

    if horizontal == "left":
        x = margin
    elif horizontal == "center":
        x = (img_w - width) // 2
    else:
        x = img_w - margin - width
    if vertical == "top":
        y = margin
    elif vertical == "middle":
        y = (img_h - height) // 2
    else:
        y = img_h - margin - height

    overlay = Image.new("RGBA", img.size, (0, 0, 0, 0))
    ImageDraw.Draw(overlay).multiline_text(
        (x - x0, y - y0), text, font=font, fill=(r, g, b, alpha),
        spacing=spacing, align="left",
    )
    return Image.alpha_composite(img.convert("RGBA"), overlay).convert("RGB")
