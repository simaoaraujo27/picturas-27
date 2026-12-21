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
    base = {"preset": "warm", "intensity": 1.0}
    base.update(overrides)
    return base


def cube_text(n=2, order="rgb", size_line=None, title=True):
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
    assert PRESETS == ("warm", "cool", "mono")
    for preset in PRESETS:
        table = load_preset(preset)
        assert table.shape == (17, 17, 17, 3)
        assert table.min() >= 0.0 and table.max() <= 1.0


def test_trilinear_interpolation_uses_correct_axes_and_identity():
    identity = parse_cube(cube_text(2, order="rgb"))
    img = Image.new("RGB", (1, 3))
    img.putdata([(0, 0, 0), (64, 128, 192), (255, 255, 255)])
    out = np.asarray(apply_lut_table(img, identity), dtype=np.int16)
    expected = np.asarray(img, dtype=np.int16)
    assert np.abs(out - expected).max() <= 1

    swapped = parse_cube(cube_text(2, order="brg"))
    out = apply_lut_table(Image.new("RGB", (1, 1), (64, 128, 192)), swapped)
    r, g, b = out.getpixel((0, 0))
    # output = (blue, red, green) of the input
    assert abs(r - 192) <= 1 and abs(g - 64) <= 1 and abs(b - 128) <= 1


def test_presets_transform_known_colours_and_limits():
    grey = Image.new("RGB", (4, 4), (128, 128, 128))
    warm = apply_lut(grey, params(preset="warm"))
    cool = apply_lut(grey, params(preset="cool"))
    mono = apply_lut(grey, params(preset="mono"))
    wr, wg, wb = warm.getpixel((0, 0))
    cr, cg, cb = cool.getpixel((0, 0))
    mr, mg, mb = mono.getpixel((0, 0))
    assert wr > wg > wb
    assert cb > cg > cr
    assert mr == mg == mb and abs(mr - 128) <= 1

    warm_green = apply_lut(Image.new("RGB", (1, 1), (0, 255, 0)), params(preset="warm"))
    cool_red = apply_lut(Image.new("RGB", (1, 1), (255, 0, 0)), params(preset="cool"))
    assert warm_green.getpixel((0, 0))[0] > 60
    assert cool_red.getpixel((0, 0))[2] > 60

    for preset in PRESETS:
        black = apply_lut(Image.new("RGB", (1, 1), (0, 0, 0)), params(preset=preset))
        white = apply_lut(Image.new("RGB", (1, 1), (255, 255, 255)), params(preset=preset))
        assert max(black.getpixel((0, 0))) <= 1
        assert min(white.getpixel((0, 0))) >= 254


def test_intensity_zero_is_noop_and_half_blends_linearly():
    img = Image.new("RGB", (3, 1))
    img.putdata([(10, 80, 200), (128, 128, 128), (250, 40, 5)])
    noop = apply_lut(img, params(preset="cool", intensity=0.0))
    assert noop.tobytes() == img.tobytes()

    full = apply_lut(img, params(preset="cool", intensity=1.0))
    half = apply_lut(img, params(preset="cool", intensity=0.5))
    orig_bytes, full_bytes, half_bytes = img.tobytes(), full.tobytes(), half.tobytes()
    for i in range(len(orig_bytes)):
        assert abs(half_bytes[i] - ((orig_bytes[i] + full_bytes[i]) / 2)) <= 1


def test_lut_params_validation_boundaries_and_errors():
    validate_lut_params(params(preset="warm", intensity=0.0))
    validate_lut_params(params(preset="cool", intensity=1.0))
    validate_lut_params(params(preset="mono", intensity=0.5))

    invalids = [
        params(preset=""),
        params(preset="sepia"),
        params(preset="../warm"),
        params(preset="warm\n"),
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
        {"preset": "warm"},
        {"intensity": 0.5},
    ]
    for invalid in invalids:
        with pytest.raises(InvalidLut):
            validate_lut_params(invalid)

    with pytest.raises(InvalidLut):
        apply_lut(Image.new("RGB", (4, 4), "white"), params(preset="missing"))


def test_cube_parser_rejects_malformed_files():
    cases = [
        "",
        "0 0 0\n",
        "LUT_1D_SIZE 2\n0 0 0\n",
        "LUT_3D_SIZE 1\n" + "0 0 0\n",
        "LUT_3D_SIZE 66\n" + "0 0 0\n",
        "LUT_3D_SIZE two\n0 0 0\n",
        "LUT_3D_SIZE 2.5\n0 0 0\n",
        "LUT_3D_SIZE 2\nLUT_3D_SIZE 2\n" + "0 0 0\n" * 8,
        "LUT_3D_SIZE 2\n0 0 0\n" * 2,
        "LUT_3D_SIZE 2\n" + "0 0 0\n" * 9,
        "LUT_3D_SIZE 2\nDOMAIN_MIN 0 0 0\n" + "0 0 0\n" * 8,
        "LUT_3D_SIZE 2\n0 0\n" + "0 0 0\n" * 7,
        "LUT_3D_SIZE 2\n0 0 0 0\n" + "0 0 0\n" * 7,
        "LUT_3D_SIZE 2\nnope 0 0\n" + "0 0 0\n" * 7,
        "LUT_3D_SIZE 2\n-0.1 0 0\n" + "0 0 0\n" * 7,
        "LUT_3D_SIZE 2\n1.1 0 0\n" + "0 0 0\n" * 7,
        "LUT_3D_SIZE 2\nnan 0 0\n" + "0 0 0\n" * 7,
        "LUT_3D_SIZE 2\ninf 0 0\n" + "0 0 0\n" * 7,
        "LUT_3D_SIZE 2\n0 0 0 extra\n" + "0 0 0\n" * 7,
    ]
    for case in cases:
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
        [{"procedure": "lut", "params": params(preset="mono", intensity=1.0)}],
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
    params(preset="sepia"),
    params(preset=""),
    params(preset="../warm"),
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
        {"procedure": "lut", "params": params(preset="warm", intensity=0.5)},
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
