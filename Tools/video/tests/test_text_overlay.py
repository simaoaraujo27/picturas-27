"""Tests for the text overlay effect (shared by the image tool and video worker)."""
import os

import pytest
from PIL import Image

from effects import SUPPORTED, UnsupportedEffect, apply_frame_effects
from utils.text_effect import (
    InvalidTextOverlay,
    apply_text_overlay,
    validate_text_overlay_params,
)
from video_processor import process_video


def params(**overrides):
    base = {
        "text": "Hi",
        "position": "top-left",
        "fontSize": 20,
        "color": "#ff0000",
        "opacity": 1.0,
    }
    base.update(overrides)
    return base


def red_bbox(img):
    rgb = img.convert("RGB")
    xs, ys = [], []
    for y in range(rgb.height):
        for x in range(rgb.width):
            r, g, b = rgb.getpixel((x, y))
            if r > 180 and g < 120 and b < 120:
                xs.append(x)
                ys.append(y)
    assert xs, "expected red text pixels"
    return min(xs), min(ys), max(xs), max(ys)


def test_text_overlay_is_supported_for_video_and_renders_on_frames(sample_video, tmp_path):
    assert "text_overlay" in SUPPORTED
    out = str(tmp_path / "text.mp4")
    info = process_video(
        sample_video,
        out,
        [{"procedure": "text_overlay", "params": params(text="HELLO", fontSize=40)}],
    )
    assert os.path.exists(out)
    assert info["has_audio"]

    import subprocess

    frame = str(tmp_path / "frame.png")
    subprocess.run(
        ["ffmpeg", "-y", "-v", "error", "-ss", "1", "-i", out, "-frames:v", "1", frame],
        check=True,
    )
    with Image.open(frame) as img:
        red_bbox(img)


@pytest.mark.parametrize(
    "position,expected_corner",
    [
        ("top-left", "tl"),
        ("top-right", "tr"),
        ("bottom-left", "bl"),
        ("bottom-right", "br"),
    ],
)
def test_text_overlay_anchors_place_text_near_the_expected_corner(position, expected_corner):
    img = Image.new("RGB", (320, 240), "white")
    out = apply_text_overlay(img, params(text="X", position=position))
    x0, y0, x1, y1 = red_bbox(out)
    if "l" in expected_corner:
        assert x0 < 40 and x1 < 160
    if "r" in expected_corner:
        assert x1 > 280 and x0 > 160
    if "t" in expected_corner:
        assert y0 < 40 and y1 < 120
    if "b" in expected_corner:
        assert y1 > 200 and y0 > 120


def test_text_overlay_center_and_middle_positions():
    img = Image.new("RGB", (320, 240), "white")
    center = red_bbox(apply_text_overlay(img, params(text="X", position="middle-center")))
    assert 120 < (center[0] + center[2]) / 2 < 200
    assert 80 < (center[1] + center[3]) / 2 < 160

    left = red_bbox(apply_text_overlay(img, params(text="X", position="middle-left")))
    right = red_bbox(apply_text_overlay(img, params(text="X", position="middle-right")))
    assert left[0] < 40 and right[2] > 280


def darkest_pixel(img):
    data = img.convert("RGB").tobytes()
    return min(
        ((data[i], data[i + 1], data[i + 2]) for i in range(0, len(data), 3)),
        key=lambda p: p[1] + p[2],
    )


def test_text_overlay_color_opacity_and_multiline():
    img = Image.new("RGB", (200, 120), "white")
    solid = apply_text_overlay(img, params(text="MM", fontSize=40, opacity=1.0))
    darkest = darkest_pixel(solid)
    assert darkest[0] > 200 and darkest[1] < 40 and darkest[2] < 40

    half = apply_text_overlay(img, params(text="MM", fontSize=40, opacity=0.5))
    blended = darkest_pixel(half)
    assert blended[0] > 200 and 90 <= blended[1] <= 165 and 90 <= blended[2] <= 165

    clear = apply_text_overlay(img, params(text="MM", fontSize=40, opacity=0.0))
    assert clear.convert("RGB").tobytes() == img.tobytes()

    multiline = apply_text_overlay(img, params(text="A\nB", fontSize=20, opacity=1.0))
    assert red_bbox(multiline)[3] > red_bbox(apply_text_overlay(img, params(text="A", fontSize=20, opacity=1.0)))[3]


def test_text_overlay_validation_boundaries_and_errors():
    valid = params(text="ok", position="bottom-right", fontSize=8, opacity=0.0)
    validate_text_overlay_params(valid)
    validate_text_overlay_params(params(text="x" * 200, fontSize=512, opacity=1.0))

    invalids = [
        params(text=""),
        params(text="   "),
        params(text="\n\t "),
        params(text="x" * 201),
        params(text="bad\x00char"),
        params(position="top"),
        params(position=None),
        params(fontSize=7),
        params(fontSize=513),
        params(fontSize=20.5),
        params(fontSize="20"),
        params(fontSize=True),
        params(color="red"),
        params(color="#fff"),
        params(color="#gggggg"),
        params(color=None),
        params(color="#ffffff\n"),
        params(opacity=-0.01),
        params(opacity=1.01),
        params(opacity="0.5"),
        params(opacity=None),
        params(opacity=True),
        params(opacity=float("nan")),
    ]
    for invalid in invalids:
        with pytest.raises(InvalidTextOverlay):
            validate_text_overlay_params(invalid)

    with pytest.raises(InvalidTextOverlay):
        apply_text_overlay(Image.new("RGB", (20, 20), "white"), params(text=""))
    with pytest.raises(InvalidTextOverlay):
        validate_text_overlay_params({k: v for k, v in params().items() if k != "text"})


@pytest.mark.parametrize("bad", [
    params(text=""),
    params(text="x" * 201),
    params(position="middle"),
    params(fontSize=999),
    params(color="red"),
    params(opacity=2),
])
def test_invalid_text_overlay_rejected_without_output(sample_video, tmp_path, bad):
    out = str(tmp_path / "bad.mp4")
    with pytest.raises(InvalidTextOverlay):
        process_video(sample_video, out, [{"procedure": "text_overlay", "params": bad}])
    assert not os.path.exists(out)


def test_text_overlay_works_with_trim_speed_and_preview(sample_video, tmp_path):
    tools = [
        {"procedure": "trim", "params": {"start": 1, "end": 4}},
        {"procedure": "speed", "params": {"factor": 2}},
        {"procedure": "text_overlay", "params": params(text="EDIT", fontSize=32)},
    ]
    full = str(tmp_path / "full.mp4")
    info = process_video(sample_video, full, tools)
    assert info["duration"] == pytest.approx(1.5, abs=0.2)

    preview = str(tmp_path / "pv.mp4")
    pinfo = process_video(sample_video, preview, tools, preview=True)
    assert pinfo["duration"] <= 1.6
    assert os.path.exists(preview)


def test_apply_frame_effects_reports_bad_overlay(sample_video, tmp_path):
    with pytest.raises(InvalidTextOverlay):
        apply_frame_effects(Image.new("RGB", (20, 20), "white"),
                            [{"procedure": "text_overlay", "params": params(color="blue")}])
