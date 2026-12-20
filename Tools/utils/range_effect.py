"""Validation for the video-only composite effect applied to a time range."""
import math

from utils.lut_effect import InvalidLut, validate_lut_params
from utils.text_effect import InvalidTextOverlay, validate_text_overlay_params

INNER_TOOLS = (
    "brightness", "contrast", "saturation", "binarization", "text_overlay", "lut",
)
_FACTOR_KEYS = {
    "brightness": "brightness",
    "contrast": "contrastFactor",
    "saturation": "saturationFactor",
}


class InvalidRangeEffect(ValueError):
    """Range effect parameters or interval are missing or outside the allowed limits."""


def _validate_inner_params(tool, params):
    if not isinstance(params, dict):
        raise InvalidRangeEffect("Range effect tool params are required")
    if tool in _FACTOR_KEYS:
        key = _FACTOR_KEYS[tool]
        value = params.get(key)
        if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
            raise InvalidRangeEffect(f"Range {tool} must be a number")
        if not 0.0 <= value <= 2.0:
            raise InvalidRangeEffect(f"Range {tool} must be between 0 and 2")
    elif tool == "binarization":
        threshold = params.get("threshold")
        if isinstance(threshold, bool) or not isinstance(threshold, int):
            raise InvalidRangeEffect("Range binarization threshold must be an integer")
        if not 0 <= threshold <= 255:
            raise InvalidRangeEffect("Range binarization threshold must be between 0 and 255")
    elif tool == "text_overlay":
        try:
            validate_text_overlay_params(params)
        except InvalidTextOverlay as error:
            raise InvalidRangeEffect(str(error)) from error
    elif tool == "lut":
        try:
            validate_lut_params(params)
        except InvalidLut as error:
            raise InvalidRangeEffect(str(error)) from error


def validate_apply_range_params(params):
    if not isinstance(params, dict):
        raise InvalidRangeEffect("Range effect params are required")
    for key in ("tool", "toolParams", "start", "end"):
        if key not in params:
            raise InvalidRangeEffect(f"Range effect params are missing '{key}'")

    tool = params["tool"]
    if not isinstance(tool, str) or tool not in INNER_TOOLS:
        raise InvalidRangeEffect(
            f"Range effect tool must be one of: {', '.join(INNER_TOOLS)}"
        )
    _validate_inner_params(tool, params["toolParams"])

    start = params["start"]
    end = params["end"]
    if isinstance(start, bool) or not isinstance(start, (int, float)) or not math.isfinite(start):
        raise InvalidRangeEffect("Range effect start must be a number")
    if start < 0:
        raise InvalidRangeEffect("Range effect start cannot be negative")
    if isinstance(end, bool) or not isinstance(end, (int, float)) or not math.isfinite(end):
        raise InvalidRangeEffect("Range effect end must be a number")
    if end <= start:
        raise InvalidRangeEffect("Range effect end must be after start")
