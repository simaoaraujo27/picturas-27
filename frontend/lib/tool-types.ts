export interface BinarizationToolParams {
  threshold: number; // 0-255
}

export interface BorderToolParams {
  borderWidth: number;
  r: number;
  g: number;
  b: number;
}

export interface BrightnessToolParams {
  brightness: number; // 0.0 - 2.0 (1.0 normal image)
}

export interface ContrastToolParams {
  contrastFactor: number; // 0.0 - 2.0 (1.0 normal image)
}

export interface CropToolParams {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface ResizeToolParams {
  width: number;
  height: number;
}

export interface RotateToolParams {
  degrees: number; // 0 - 360
}

// Trim (time cut, video only), in seconds
export interface TrimToolParams {
  start: number;
  end: number;
  // the video this trim belongs to: trim times only make sense per video
  imgId: string;
}

// Playback speed (video only), from 0.25x to 5x
export interface SpeedToolParams {
  factor: number;
  // the video this speed change belongs to
  imgId: string;
}

export interface SaturationToolParams {
  saturationFactor: number; // 0.0 - 2.0 (1.0 normal image)
}

export type LutPreset = "warm" | "cool" | "mono";

export interface LutToolParams {
  preset: LutPreset;
  intensity: number; // 0.0 - 1.0
}

export type TextOverlayPosition =
  | "top-left"
  | "top-center"
  | "top-right"
  | "middle-left"
  | "middle-center"
  | "middle-right"
  | "bottom-left"
  | "bottom-center"
  | "bottom-right";

export interface TextOverlayToolParams {
  text: string; // up to 200 characters, newlines allowed
  position: TextOverlayPosition;
  fontSize: number; // 8 - 512 px
  color: string; // #RRGGBB
  opacity: number; // 0.0 - 1.0
}

export type ExpandMode = "reflect" | "edge" | "solid" | "generative";

export type ExpandAiParams = {
  // UI atual
  percent?: number; // 1..200

  top: number;
  right: number;
  bottom: number;
  left: number;

  // modos
  mode?: ExpandMode;

  // solid only
  color?: string;

  // RF40 generative
  prompt?: string;
  negativePrompt?: string;
  seed?: number;
  steps?: number;
  guidance?: number;
};

export interface ExtractFramesParams {
  mode: "count" | "interval";
  count: number;
  interval: number;
  format: "png" | "jpeg";
}

export type RangeInnerTool =
  | "brightness"
  | "contrast"
  | "saturation"
  | "binarization"
  | "text_overlay"
  | "lut";

export interface ApplyRangeToolParams {
  tool: RangeInnerTool;
  toolParams:
    | BrightnessToolParams
    | ContrastToolParams
    | SaturationToolParams
    | BinarizationToolParams
    | TextOverlayToolParams
    | LutToolParams;
  start: number;
  end: number;
}

export type ToolParams =
  | BinarizationToolParams
  | BorderToolParams
  | BrightnessToolParams
  | ContrastToolParams
  | CropToolParams
  | ResizeToolParams
  | RotateToolParams
  | SaturationToolParams
  | TextOverlayToolParams
  | LutToolParams
  | TrimToolParams
  | SpeedToolParams
  | ExpandAiParams
  | ExtractFramesParams
  | ApplyRangeToolParams
  | object;

export type ToolNames =
  | "border"
  | "brightness"
  | "contrast"
  | "cut"
  | "scale"
  | "saturation"
  | "lut"
  | "binarization"
  | "rotate"
  | "resize"
  | "watermark"
  | "cut_ai"
  | "upgrade_ai"
  | "bg_remove_ai"
  | "text_ai"
  | "obj_ai"
  | "people_ai"
  | "expand_ai"
  | "trim"
  | "speed"
  | "text_overlay"
  | "subtitles"
  | "extract_frames"
  | "apply_range"
  | "project";
