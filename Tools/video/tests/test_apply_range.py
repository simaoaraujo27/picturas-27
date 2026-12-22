"""Tests for the video-only composite effect applied to a time range."""
import os
import subprocess

import numpy as np
import pytest
from PIL import Image, ImageEnhance

from effects import SUPPORTED, apply_frame_effects
from utils.range_effect import INNER_TOOLS, InvalidRangeEffect, validate_apply_range_params
from video_processor import PREVIEW_SECONDS, process_video


def inner_params(tool):
    return {
        "brightness": {"brightness": 1.5},
        "contrast": {"contrastFactor": 1.5},
        "saturation": {"saturationFactor": 1.5},
        "binarization": {"threshold": 128},
    }[tool]


def range_tool(tool="brightness", tool_params=None, start=1, end=2):
    return {
        "procedure": "apply_range",
        "params": {
            "tool": tool,
            "toolParams": inner_params(tool) if tool_params is None else tool_params,
            "start": start,
            "end": end,
        },
    }


def test_range_validation_accepts_allowed_inner_tools_and_boundaries():
    assert INNER_TOOLS == ("brightness", "contrast", "saturation", "binarization")
    for tool in INNER_TOOLS:
        validate_apply_range_params(range_tool(tool)["params"])
    validate_apply_range_params(range_tool(start=0, end=1)["params"])
    validate_apply_range_params(range_tool(start=2.5, end=7.2)["params"])


def test_range_validation_rejects_bad_outer_and_inner_parameters():
    invalids = [
        None, [], {},
        {"tool": "brightness", "toolParams": {"brightness": 1.2}, "start": 0},
        {"tool": "brightness", "toolParams": {"brightness": 1.2}, "end": 1},
        {"tool": "rotate", "toolParams": {"degrees": 90}, "start": 0, "end": 1},
        {"tool": "border", "toolParams": {"borderWidth": 2, "r": 0, "g": 0, "b": 0}, "start": 0, "end": 1},
        {"tool": "resize", "toolParams": {"width": 10, "height": 10}, "start": 0, "end": 1},
        {"tool": "apply_range", "toolParams": {}, "start": 0, "end": 1},
        {"tool": "trim", "toolParams": {}, "start": 0, "end": 1},
        {"tool": "text_overlay", "toolParams": {"text": "ok", "position": "top-left", "fontSize": 20, "color": "#ffffff", "opacity": 1}, "start": 0, "end": 1},
        {"tool": "lut", "toolParams": {"preset": "sepia", "intensity": 1}, "start": 0, "end": 1},
        {"tool": None, "toolParams": {}, "start": 0, "end": 1},
        {"tool": "brightness", "toolParams": None, "start": 0, "end": 1},
        {"tool": "brightness", "toolParams": [], "start": 0, "end": 1},
        range_tool(start=-0.01, end=1)["params"],
        range_tool(start=1, end=1)["params"],
        range_tool(start=1, end=0.5)["params"],
        range_tool(start=0, end=0.5)["params"],
        range_tool(start=0.05, end=1.05)["params"],
        range_tool(start="0", end=1)["params"],
        range_tool(start=True, end=1)["params"],
        range_tool(start=float("nan"), end=1)["params"],
        range_tool(start=0, end="1")["params"],
        range_tool(start=0, end=True)["params"],
        range_tool(start=0, end=float("inf"))["params"],
    ]
    inner_invalids = [
        ("brightness", {}),
        ("brightness", {"brightness": -0.1}),
        ("brightness", {"brightness": 2.1}),
        ("brightness", {"brightness": "1"}),
        ("brightness", {"brightness": True}),
        ("contrast", {"contrastFactor": 3}),
        ("contrast", {"contrastFactor": None}),
        ("saturation", {"saturationFactor": -1}),
        ("binarization", {"threshold": 128.5}),
        ("binarization", {"threshold": 256}),
        ("binarization", {"threshold": -1}),
        ("binarization", {"threshold": "128"}),
    ]
    for tool, params in inner_invalids:
        invalids.append(range_tool(tool, params)["params"])

    for invalid in invalids:
        with pytest.raises(InvalidRangeEffect):
            validate_apply_range_params(invalid)


@pytest.mark.parametrize("tool", INNER_TOOLS)
def test_every_inner_tool_applies_only_inside_the_interval(tool):
    frame = Image.new("RGB", (40, 30), (60, 120, 200))
    tool_data = range_tool(tool, start=1, end=2)
    before = apply_frame_effects(frame, [tool_data], range_times={0: 0.99})
    at_start = apply_frame_effects(frame, [tool_data], range_times={0: 1.0})
    inside = apply_frame_effects(frame, [tool_data], range_times={0: 1.5})
    at_end = apply_frame_effects(frame, [tool_data], range_times={0: 2.0})

    assert before.tobytes() == frame.tobytes()
    assert at_start.tobytes() != frame.tobytes()
    assert inside.tobytes() == at_start.tobytes()
    assert at_end.tobytes() == frame.tobytes()


def test_range_brightness_matches_direct_effect():
    frame = Image.new("RGB", (10, 10), (100, 100, 100))
    tool_data = range_tool("brightness", {"brightness": 1.5}, 0, 1)
    out = apply_frame_effects(frame, [tool_data], range_times={0: 0.5})
    expected = ImageEnhance.Brightness(frame).enhance(1.5)
    assert out.tobytes() == expected.tobytes()


def test_range_frame_application_requires_a_time_context_and_valid_params():
    frame = Image.new("RGB", (10, 10), "white")
    with pytest.raises(InvalidRangeEffect):
        apply_frame_effects(frame, [range_tool("brightness", {"brightness": -1})], range_times={0: 1.5})
    with pytest.raises(InvalidRangeEffect):
        apply_frame_effects(frame, [range_tool()])


def mean_luma(image):
    arr = np.asarray(image.convert("RGB"), dtype=np.float32)
    return float(arr.mean())


def frame_at(path, t, tmp_path):
    out = str(tmp_path / f"frame_{t}_{os.path.basename(path)}.png")
    subprocess.run(
        ["ffmpeg", "-y", "-v", "error", "-ss", str(t), "-i", path, "-frames:v", "1", out],
        check=True,
    )
    with Image.open(out) as img:
        return img.convert("RGB")


def test_range_effect_applies_only_inside_interval_in_processed_video(sample_video, tmp_path):
    assert "apply_range" in SUPPORTED
    base = str(tmp_path / "base.mp4")
    edited = str(tmp_path / "edited.mp4")
    process_video(sample_video, base, [])
    process_video(
        sample_video, edited,
        [range_tool("brightness", {"brightness": 0.5}, start=1, end=2)],
    )

    inside = np.abs(
        np.asarray(frame_at(edited, 1.5, tmp_path), dtype=np.int16)
        - np.asarray(frame_at(base, 1.5, tmp_path), dtype=np.int16)
    )
    outside_before = np.abs(
        np.asarray(frame_at(edited, 0.5, tmp_path), dtype=np.int16)
        - np.asarray(frame_at(base, 0.5, tmp_path), dtype=np.int16)
    )
    outside_after = np.abs(
        np.asarray(frame_at(edited, 2.5, tmp_path), dtype=np.int16)
        - np.asarray(frame_at(base, 2.5, tmp_path), dtype=np.int16)
    )
    assert inside.mean() > 10
    assert outside_before.mean() < 2
    assert outside_after.mean() < 2


def test_range_times_are_relative_to_trim_before_it(sample_video, tmp_path):
    tools = [
        {"procedure": "trim", "params": {"start": 1, "end": 4}},
        range_tool("brightness", {"brightness": 0.5}, start=0.5, end=1.5),
    ]
    base = str(tmp_path / "base.mp4")
    edited = str(tmp_path / "edited.mp4")
    process_video(sample_video, base, [tools[0]])
    info = process_video(sample_video, edited, tools)
    assert info["duration"] == pytest.approx(3, abs=0.2)

    def diff(t):
        return np.abs(
            np.asarray(frame_at(edited, t, tmp_path), dtype=np.int16)
            - np.asarray(frame_at(base, t, tmp_path), dtype=np.int16)
        ).mean()

    # trim removes the first second: the range 0.5-1.5 is output 0.5-1.5 of the clipped video
    assert diff(1.0) > 10
    assert diff(0.1) < 2
    assert diff(2.2) < 2


def test_range_times_follow_speed_position_in_pipeline(sample_video, tmp_path):
    # Speed before the range: range times are in the sped-up timeline.
    before = [
        {"procedure": "speed", "params": {"factor": 2}},
        range_tool("brightness", {"brightness": 0.5}, start=1, end=2),
    ]
    base = str(tmp_path / "base_before.mp4")
    edited = str(tmp_path / "edited_before.mp4")
    process_video(sample_video, base, [before[0]])
    info = process_video(sample_video, edited, before)
    assert info["duration"] == pytest.approx(2, abs=0.2)

    def diff(base_path, edited_path, t):
        return np.abs(
            np.asarray(frame_at(edited_path, t, tmp_path), dtype=np.int16)
            - np.asarray(frame_at(base_path, t, tmp_path), dtype=np.int16)
        ).mean()

    assert diff(base, edited, 1.5) > 10
    assert diff(base, edited, 0.4) < 2

    # Speed after the range: the range still uses the source timeline at that point.
    after = [
        range_tool("brightness", {"brightness": 0.5}, start=1, end=2),
        {"procedure": "speed", "params": {"factor": 2}},
    ]
    base_after = str(tmp_path / "base_after.mp4")
    edited_after = str(tmp_path / "edited_after.mp4")
    process_video(sample_video, base_after, [after[1]])
    process_video(sample_video, edited_after, after)
    # source 1.5 s is output 0.75 s; source 0.5 s and 2.5 s are outside
    assert diff(base_after, edited_after, 0.75) > 10
    assert diff(base_after, edited_after, 0.2) < 2
    assert diff(base_after, edited_after, 1.3) < 2


def test_range_validation_against_duration_at_that_pipeline_point(sample_video, tmp_path):
    bad_cases = [
        [range_tool(start=2, end=4.5)],  # original duration 4 s
        [{"procedure": "trim", "params": {"start": 1, "end": 3}}, range_tool(start=1, end=2.5)],
        [{"procedure": "speed", "params": {"factor": 2}}, range_tool(start=1.5, end=2.5)],
    ]
    for tools in bad_cases:
        out = str(tmp_path / "bad.mp4")
        with pytest.raises(InvalidRangeEffect):
            process_video(sample_video, out, tools)
        assert not os.path.exists(out)


def test_invalid_range_parameters_rejected_without_output(sample_video, tmp_path):
    bad = [
        range_tool("brightness", {"brightness": -1}),
        range_tool("rotate", {"degrees": 90}),
        range_tool(start=-1, end=1),
        range_tool(start=2, end=1),
        range_tool("text_overlay", {"text": "ok", "position": "top-left", "fontSize": 20, "color": "#ffffff", "opacity": 1}),
        range_tool("lut", {"preset": "sepia", "intensity": 1}),
    ]
    for tool in bad:
        out = str(tmp_path / "bad.mp4")
        with pytest.raises(InvalidRangeEffect):
            process_video(sample_video, out, [tool])
        assert not os.path.exists(out)


def test_range_effect_composes_with_other_effects_preview_and_extract_refusal(sample_video, tmp_path):
    tools = [
        {"procedure": "trim", "params": {"start": 0.5, "end": 4}},
        {"procedure": "speed", "params": {"factor": 1.5}},
        range_tool("binarization", {"threshold": 128}, start=0.2, end=1.5),
        {"procedure": "text_overlay", "params": {
            "text": "EDIT", "position": "top-left", "fontSize": 32,
            "color": "#ffffff", "opacity": 1.0,
        }},
    ]
    full = str(tmp_path / "full.mp4")
    info = process_video(sample_video, full, tools)
    assert info["duration"] == pytest.approx(3.5 / 1.5, abs=0.2)

    preview = str(tmp_path / "pv.mp4")
    pinfo = process_video(sample_video, preview, tools, preview=True)
    assert pinfo["duration"] <= PREVIEW_SECONDS + 0.1
    assert os.path.exists(preview)

    # An interval near the end is valid in the full render but preview only shows the first 3 s.
    late = [range_tool("brightness", {"brightness": 1.5}, start=2.9, end=3.9)]
    late_full = str(tmp_path / "late.mp4")
    process_video(sample_video, late_full, late)
    late_preview = str(tmp_path / "late_pv.mp4")
    process_video(sample_video, late_preview, late, preview=True)
    assert os.path.exists(late_preview)

    # Two ranges evaluate independently.
    double = str(tmp_path / "double.mp4")
    process_video(sample_video, double, [
        range_tool("binarization", {"threshold": 128}, start=0.5, end=1.5),
        range_tool("brightness", {"brightness": 1.5}, start=2.5, end=3.5),
    ])
    assert os.path.exists(double)
