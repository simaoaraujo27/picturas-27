"""Tests for the colour LUT effect (shared by the image tool and video worker)."""
import os
import subprocess

import numpy as np
import pytest
from PIL import Image, ImageStat

from effects import SUPPORTED, apply_frame_effects
from utils.lut_effect import (
    MAX_LUT_BYTES,
    PRESETS,
    InvalidLut,
    apply_lut,
    apply_lut_table,
    load_cube,
    load_preset,
    parse_cube,
    validate_lut_params,
)
from video_processor import process_video


def params(**overrides):
    base = {"preset": "sepia", "intensity": 1.0}
    base.update(overrides)
    return base


def cube_text(n=17, order="rgb", size_line=None, title=True):
    """Builds a small analytic .cube file whose values depend on the input corner."""
    lines = []
    if title:
        lines += ['TITLE "Test"', f"LUT_3D_SIZE {n if size_line is None else size_line}"]
    values = {"r": 0, "g": 0, "b": 0}
    # In .cube files red varies fastest, then green, then blue.
    for bi in range(n):
        for gi in range(n):
            for ri in range(n):
                values["r"], values["g"], values["b"] = ri / (n - 1), gi / (n - 1), bi / (n - 1)
                lines.append(" ".join(f"{values[ch]:.6f}" for ch in order))
    return "\n".join(lines) + "\n"


def test_bundled_presets_parse_with_expected_shape_and_range():
    assert PRESETS == ("sepia", "high_contrast", "black_white", "cinematic")
    for preset in PRESETS:
        table = load_preset(preset)
        assert table.shape == (17, 17, 17, 3)
        assert table.min() >= 0.0 and table.max() <= 1.0


@pytest.mark.parametrize("size", (17, 33, 65))
def test_cube_parser_accepts_only_the_required_grid_sizes(size):
    table = parse_cube(cube_text(size))
    assert table.shape == (size, size, size, 3)


def test_trilinear_interpolation_uses_correct_axes_and_identity():
    identity = parse_cube(cube_text(order="rgb"))
    img = Image.new("RGB", (1, 3))
    img.putdata([(0, 0, 0), (64, 128, 192), (255, 255, 255)])
    out = np.asarray(apply_lut_table(img, identity), dtype=np.int16)
    expected = np.asarray(img, dtype=np.int16)
    assert np.abs(out - expected).max() <= 1

    swapped = parse_cube(cube_text(order="brg"))
    out = apply_lut_table(Image.new("RGB", (1, 1), (64, 128, 192)), swapped)
    r, g, b = out.getpixel((0, 0))
    # output = (blue, red, green) of the input
    assert abs(r - 192) <= 1 and abs(g - 64) <= 1 and abs(b - 128) <= 1


def test_presets_transform_known_colours_and_limits():
    grey = Image.new("RGB", (4, 4), (128, 128, 128))
    sepia = apply_lut(grey, params(preset="sepia"))
    high_contrast = apply_lut(grey, params(preset="high_contrast"))
    black_white = apply_lut(grey, params(preset="black_white"))
    cinematic = apply_lut(grey, params(preset="cinematic"))

    sr, sg, sb = sepia.getpixel((0, 0))
    hr, hg, hb = high_contrast.getpixel((0, 0))
    br, bg, bb = black_white.getpixel((0, 0))
    assert sr > sg > sb
    assert abs(hr - 128) <= 1 and abs(hg - 128) <= 1 and abs(hb - 128) <= 1
    assert br == bg == bb and abs(br - 128) <= 1
    assert cinematic.getpixel((0, 0)) != (128, 128, 128)

    dark = apply_lut(Image.new("RGB", (1, 1), (64, 64, 64)), params(preset="high_contrast"))
    light = apply_lut(Image.new("RGB", (1, 1), (192, 192, 192)), params(preset="high_contrast"))
    assert dark.getpixel((0, 0))[0] < 64
    assert light.getpixel((0, 0))[0] > 192

    red_bw = apply_lut(Image.new("RGB", (1, 1), (255, 0, 0)), params(preset="black_white"))
    rr, rg, rb = red_bw.getpixel((0, 0))
    assert rr == rg == rb and abs(rr - 54) <= 2

    for preset in PRESETS:
        black = apply_lut(Image.new("RGB", (1, 1), (0, 0, 0)), params(preset=preset))
        white = apply_lut(Image.new("RGB", (1, 1), (255, 255, 255)), params(preset=preset))
        assert max(black.getpixel((0, 0))) <= 1
        assert min(white.getpixel((0, 0))) >= 230


def test_intensity_zero_is_noop_and_half_blends_linearly():
    img = Image.new("RGB", (3, 1))
    img.putdata([(10, 80, 200), (128, 128, 128), (250, 40, 5)])
    noop = apply_lut(img, params(preset="sepia", intensity=0.0))
    assert noop.tobytes() == img.tobytes()

    full = apply_lut(img, params(preset="sepia", intensity=1.0))
    half = apply_lut(img, params(preset="sepia", intensity=0.5))
    orig_bytes, full_bytes, half_bytes = img.tobytes(), full.tobytes(), half.tobytes()
    for i in range(len(orig_bytes)):
        assert abs(half_bytes[i] - ((orig_bytes[i] + full_bytes[i]) / 2)) <= 1


def test_lut_params_validation_boundaries_and_errors():
    validate_lut_params(params(preset="sepia", intensity=0.0))
    validate_lut_params(params(preset="high_contrast", intensity=1.0))
    validate_lut_params(params(preset="black_white", intensity=0.5))
    validate_lut_params(params(preset="cinematic", intensity=0.5))

    invalids = [
        params(preset=""),
        params(preset="warm"),
        params(preset="cool"),
        params(preset="mono"),
        params(preset="../sepia"),
        params(preset="sepia\n"),
        params(preset=None),
        params(preset=123),
        params(intensity=-0.01),
        params(intensity=1.01),
        params(intensity="0.5"),
        params(intensity=None),
        params(intensity=True),
        params(intensity=float("nan")),
        params(intensity=float("inf")),
        None,
        [],
        {"preset": "sepia"},
        {"intensity": 0.5},
    ]
    for invalid in invalids:
        with pytest.raises(InvalidLut):
            validate_lut_params(invalid)

    with pytest.raises(InvalidLut):
        apply_lut(Image.new("RGB", (4, 4), "white"), params(preset="missing"))


def test_cube_parser_rejects_malformed_files():
    invalid_sizes = [
        "LUT_3D_SIZE 1\n" + "0 0 0\n",
        "LUT_3D_SIZE 2\n" + "0 0 0\n" * 8,
        "LUT_3D_SIZE 16\n" + "0 0 0\n" * (16 ** 3),
        "LUT_3D_SIZE 18\n" + "0 0 0\n" * (18 ** 3),
        "LUT_3D_SIZE 66\n" + "0 0 0\n",
    ]
    malformed = [
        "",
        "0 0 0\n",
        "LUT_1D_SIZE 17\n0 0 0\n",
        "LUT_3D_SIZE two\n0 0 0\n",
        "LUT_3D_SIZE 17.5\n0 0 0\n",
        "LUT_3D_SIZE 17\nLUT_3D_SIZE 17\n" + "0 0 0\n" * (17 ** 3),
        "LUT_3D_SIZE 17\n" + "0 0 0\n" * 2,
        "LUT_3D_SIZE 17\n" + "0 0 0\n" * (17 ** 3 + 1),
        "LUT_3D_SIZE 17\nDOMAIN_MIN 0 0 0\n" + "0 0 0\n" * 2,
        "LUT_3D_SIZE 17\n0 0\n" + "0 0 0\n" * 10,
        "LUT_3D_SIZE 17\n0 0 0 0\n" + "0 0 0\n" * 10,
        "LUT_3D_SIZE 17\nnope 0 0\n" + "0 0 0\n" * 10,
        "LUT_3D_SIZE 17\n-0.1 0 0\n" + "0 0 0\n" * 10,
        "LUT_3D_SIZE 17\n1.1 0 0\n" + "0 0 0\n" * 10,
        "LUT_3D_SIZE 17\nnan 0 0\n" + "0 0 0\n" * 10,
        "LUT_3D_SIZE 17\ninf 0 0\n" + "0 0 0\n" * 10,
        "LUT_3D_SIZE 17\n0 0 0 extra\n" + "0 0 0\n" * 10,
    ]
    for case in invalid_sizes + malformed:
        with pytest.raises(InvalidLut):
            parse_cube(case)


def test_cube_loader_enforces_file_size_encoding_and_missing_file(tmp_path):
    oversized = tmp_path / "oversized.cube"
    oversized.write_bytes(b"#" + b"x" * MAX_LUT_BYTES)
    with pytest.raises(InvalidLut):
        load_cube(str(oversized))

    bad_encoding = tmp_path / "bad.cube"
    bad_encoding.write_bytes(b"LUT_3D_SIZE 2\n\xff\n")
    with pytest.raises(InvalidLut):
        load_cube(str(bad_encoding))

    with pytest.raises(InvalidLut):
        load_cube(str(tmp_path / "missing.cube"))


def mean_diff(a, b):
    return sum(ImageStat.Stat(Image.fromarray(np.abs(a.astype(np.int16) - b.astype(np.int16)).astype(np.uint8))).mean) / 3


def test_lut_is_supported_for_video_and_processes_frames(sample_video, tmp_path):
    assert "lut" in SUPPORTED
    baseline = str(tmp_path / "base.mp4")
    graded = str(tmp_path / "graded.mp4")
    process_video(sample_video, baseline, [])
    info = process_video(
        sample_video, graded,
        [{"procedure": "lut", "params": params(preset="black_white", intensity=1.0)}],
    )
    assert info["has_audio"]

    def frame(path):
        out = str(tmp_path / (os.path.basename(path) + ".png"))
        subprocess.run(
            ["ffmpeg", "-y", "-v", "error", "-ss", "1", "-i", path, "-frames:v", "1", out],
            check=True,
        )
        with Image.open(out) as img:
            return np.asarray(img.convert("RGB"), dtype=np.int16)

    base_frame, graded_frame = frame(baseline), frame(graded)
    assert mean_diff(base_frame, graded_frame) > 4
    # A monochrome LUT removes chroma (within H.264 rounding).
    chroma = np.abs(graded_frame[..., 0] - graded_frame[..., 1]).mean()
    assert chroma < 4


@pytest.mark.parametrize("bad", [
    params(preset="warm"),
    params(preset=""),
    params(preset="../sepia"),
    params(intensity=-0.1),
    params(intensity=1.1),
    params(intensity="1"),
])
def test_invalid_lut_rejected_without_output(sample_video, tmp_path, bad):
    out = str(tmp_path / "bad.mp4")
    with pytest.raises(InvalidLut):
        process_video(sample_video, out, [{"procedure": "lut", "params": bad}])
    assert not os.path.exists(out)


def test_lut_composes_with_other_effects_trim_speed_and_preview(sample_video, tmp_path):
    tools = [
        {"procedure": "trim", "params": {"start": 1, "end": 4}},
        {"procedure": "speed", "params": {"factor": 2}},
        {"procedure": "lut", "params": params(preset="sepia", intensity=0.5)},
        {"procedure": "text_overlay", "params": {
            "text": "EDIT", "position": "top-left", "fontSize": 28,
            "color": "#ffffff", "opacity": 1.0,
        }},
    ]
    full = str(tmp_path / "full.mp4")
    info = process_video(sample_video, full, tools)
    assert info["duration"] == pytest.approx(1.5, abs=0.2)

    preview = str(tmp_path / "pv.mp4")
    pinfo = process_video(sample_video, preview, tools, preview=True)
    assert pinfo["duration"] <= 1.6
    assert os.path.exists(preview)


def test_apply_frame_effects_reports_bad_lut():
    with pytest.raises(InvalidLut):
        apply_frame_effects(
            Image.new("RGB", (8, 8), "white"),
            [{"procedure": "lut", "params": params(preset="unknown")}],
        )
