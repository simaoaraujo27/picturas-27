import { Timer } from "lucide-react";
import { useEffect, useState } from "react";
import { useProjectInfo, useUnsavedChanges } from "@/providers/project-provider";
import {
  ApplyRangeToolParams,
  LutPreset,
  RangeInnerTool,
  TextOverlayPosition,
} from "@/lib/tool-types";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Slider } from "../ui/slider";
import { ToolbarButton } from "./toolbar-button";

type InnerParams = ApplyRangeToolParams["toolParams"];

const INNER_TOOLS: { value: RangeInnerTool; label: string }[] = [
  { value: "brightness", label: "Brightness" },
  { value: "contrast", label: "Contrast" },
  { value: "saturation", label: "Saturation" },
  { value: "binarization", label: "Binarization" },
  { value: "text_overlay", label: "Text overlay" },
  { value: "lut", label: "Color LUT" },
];

const DEFAULT_INNER: Record<RangeInnerTool, InnerParams> = {
  brightness: { brightness: 1.2 },
  contrast: { contrastFactor: 1.2 },
  saturation: { saturationFactor: 1.2 },
  binarization: { threshold: 128 },
  text_overlay: {
    text: "Text",
    position: "bottom-center",
    fontSize: 32,
    color: "#ffffff",
    opacity: 1,
  },
  lut: { preset: "warm", intensity: 0.5 },
};

const DEFAULT: ApplyRangeToolParams = {
  tool: "brightness",
  toolParams: DEFAULT_INNER.brightness,
  start: 0,
  end: 1,
};

const FACTOR_KEYS: Partial<Record<RangeInnerTool, string>> = {
  brightness: "brightness",
  contrast: "contrastFactor",
  saturation: "saturationFactor",
};

const POSITIONS: { value: TextOverlayPosition; label: string }[] = [
  { value: "top-left", label: "Top left" },
  { value: "top-center", label: "Top center" },
  { value: "top-right", label: "Top right" },
  { value: "middle-left", label: "Middle left" },
  { value: "middle-center", label: "Middle center" },
  { value: "middle-right", label: "Middle right" },
  { value: "bottom-left", label: "Bottom left" },
  { value: "bottom-center", label: "Bottom center" },
  { value: "bottom-right", label: "Bottom right" },
];

const LUT_PRESETS: { value: LutPreset; label: string }[] = [
  { value: "warm", label: "Warm" },
  { value: "cool", label: "Cool" },
  { value: "mono", label: "Monochrome" },
];

function validate(params: ApplyRangeToolParams): string | null {
  if (!Number.isFinite(params.start) || params.start < 0) {
    return "Start must be a non-negative number of seconds.";
  }
  if (!Number.isFinite(params.end) || params.end <= params.start) {
    return "End must be after start.";
  }
  const p = params.toolParams as unknown as Record<string, unknown>;
  const factorKey = FACTOR_KEYS[params.tool];
  if (factorKey) {
    const value = p[factorKey];
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 2) {
      return `${params.tool} must be between 0 and 2.`;
    }
    return null;
  }
  if (params.tool === "binarization") {
    const threshold = p.threshold;
    if (typeof threshold !== "number" || !Number.isInteger(threshold) || threshold < 0 || threshold > 255) {
      return "Threshold must be a whole number between 0 and 255.";
    }
    return null;
  }
  if (params.tool === "text_overlay") {
    const text = p.text;
    if (typeof text !== "string" || text.trim().length === 0) return "Enter some text to overlay.";
    if ([...text].length > 200) return "Text must be at most 200 characters.";
    if (/[\u0000-\u0009\u000B-\u001F\u007F]/.test(text)) return "Text contains unsupported control characters.";
    if (!POSITIONS.some((option) => option.value === p.position)) return "Choose a valid position.";
    if (typeof p.fontSize !== "number" || !Number.isInteger(p.fontSize) || p.fontSize < 8 || p.fontSize > 512) {
      return "Font size must be a whole number between 8 and 512 px.";
    }
    if (typeof p.color !== "string" || !/^#[0-9a-fA-F]{6}$/.test(p.color)) return "Use a 6-digit hex color (#RRGGBB).";
    if (typeof p.opacity !== "number" || !Number.isFinite(p.opacity) || p.opacity < 0 || p.opacity > 1) {
      return "Opacity must be between 0 and 1.";
    }
    return null;
  }
  if (params.tool === "lut") {
    if (!LUT_PRESETS.some((option) => option.value === p.preset)) return "Choose a valid LUT preset.";
    if (typeof p.intensity !== "number" || !Number.isFinite(p.intensity) || p.intensity < 0 || p.intensity > 1) {
      return "Intensity must be between 0 and 1.";
    }
  }
  return null;
}

export default function ApplyRangeTool({ disabled }: { disabled: boolean }) {
  const project = useProjectInfo();
  const { setHasUnsavedChanges } = useUnsavedChanges();
  const [params, setParams] = useState<ApplyRangeToolParams>(DEFAULT);
  const [open, setOpen] = useState<boolean>(false);

  useEffect(() => {
    const tool = project.tools.find((t) => t.procedure === "apply_range");
    if (tool) {
      setParams(tool.params as ApplyRangeToolParams);
    } else {
      setParams(DEFAULT);
    }
  }, [project.tools, open]);

  const inner = params.toolParams as unknown as Record<string, number | string>;
  const updateInner = (patch: Record<string, number | string>) => {
    setParams((current) => ({
      ...current,
      toolParams: { ...(current.toolParams as object), ...patch } as unknown as InnerParams,
    }));
    setHasUnsavedChanges(true);
  };
  const updateTiming = (patch: Partial<Pick<ApplyRangeToolParams, "start" | "end">>) => {
    setParams((current) => ({ ...current, ...patch }));
    setHasUnsavedChanges(true);
  };

  const error = validate(params);
  const isDefault = JSON.stringify(params) === JSON.stringify(DEFAULT);
  const factorKey = FACTOR_KEYS[params.tool];

  return (
    <ToolbarButton
      open={open}
      setOpen={setOpen}
      icon={Timer}
      label="Apply to range"
      disabled={disabled}
      tool={{ procedure: "apply_range", params }}
      onDefault={() => {
        setParams(DEFAULT);
        setHasUnsavedChanges(false);
      }}
      isDefault={isDefault || error !== null}
      saveDisabled={error !== null}
      previewDisabled={error !== null}
    >
      <div className="flex flex-col gap-3 w-64">
        <div className="flex flex-col gap-1">
          <Label htmlFor="range-tool" className="text-xs text-gray-500">Tool</Label>
          <select
            id="range-tool"
            value={params.tool}
            onChange={(e) => {
              const tool = e.target.value as RangeInnerTool;
              setParams((current) => ({
                ...current,
                tool,
                toolParams: DEFAULT_INNER[tool],
              }));
              setHasUnsavedChanges(true);
            }}
            className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            {INNER_TOOLS.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </div>

        {factorKey && (
          <div className="flex flex-col gap-1">
            <div className="flex justify-between text-xs text-gray-500">
              <Label htmlFor="range-factor">Factor</Label>
              <span>{Number(inner[factorKey] ?? 0).toFixed(2)}</span>
            </div>
            <Slider
              id="range-factor"
              min={0}
              max={2}
              step={0.05}
              value={[Number(inner[factorKey] ?? 0)]}
              onValueChange={(v) => updateInner({ [factorKey]: v[0] })}
              className="w-full"
            />
          </div>
        )}

        {params.tool === "binarization" && (
          <div className="flex flex-col gap-1">
            <Label htmlFor="range-threshold" className="text-xs text-gray-500">Threshold (0–255)</Label>
            <Input
              id="range-threshold"
              type="number"
              min={0}
              max={255}
              step={1}
              value={Number.isNaN(Number(inner.threshold)) ? "" : Number(inner.threshold)}
              onChange={(e) => updateInner({ threshold: e.target.valueAsNumber })}
              className="h-8 text-xs"
            />
          </div>
        )}

        {params.tool === "text_overlay" && (
          <>
            <div className="flex flex-col gap-1">
              <Label htmlFor="range-text" className="text-xs text-gray-500">Text</Label>
              <textarea
                id="range-text"
                rows={2}
                value={String(inner.text ?? "")}
                onChange={(e) => updateInner({ text: e.target.value })}
                className="flex min-h-[3.5rem] w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              />
            </div>
            <div className="flex items-center justify-between gap-2 text-xs text-gray-500">
              <Label htmlFor="range-position">Position</Label>
              <select
                id="range-position"
                value={String(inner.position ?? "")}
                onChange={(e) => updateInner({ position: e.target.value })}
                className="h-8 w-40 rounded-md border border-input bg-transparent px-2 text-xs shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                {POSITIONS.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </div>
            <div className="flex items-center justify-between gap-2 text-xs text-gray-500">
              <Label htmlFor="range-font-size">Font size (px)</Label>
              <div className="flex items-center gap-2 w-40">
                <Input
                  id="range-font-size"
                  type="number"
                  min={8}
                  max={512}
                  step={1}
                  value={Number.isNaN(Number(inner.fontSize)) ? "" : Number(inner.fontSize)}
                  onChange={(e) => updateInner({ fontSize: e.target.valueAsNumber })}
                  className="h-8 text-xs"
                />
              </div>
            </div>
            <div className="flex items-center justify-between gap-2 text-xs text-gray-500">
              <Label htmlFor="range-color">Color</Label>
              <input
                id="range-color"
                type="color"
                value={/^#[0-9a-fA-F]{6}$/.test(String(inner.color ?? "")) ? String(inner.color) : "#ffffff"}
                onChange={(e) => updateInner({ color: e.target.value })}
                className="h-8 w-40 cursor-pointer rounded-md border border-input bg-transparent p-1"
              />
            </div>
            <div className="flex flex-col gap-1">
              <div className="flex justify-between text-xs text-gray-500">
                <Label htmlFor="range-opacity">Opacity</Label>
                <span>{Math.round(Number(inner.opacity ?? 0) * 100)}%</span>
              </div>
              <Slider
                id="range-opacity"
                min={0}
                max={1}
                step={0.05}
                value={[Number(inner.opacity ?? 0)]}
                onValueChange={(v) => updateInner({ opacity: v[0] })}
                className="w-full"
              />
            </div>
          </>
        )}

        {params.tool === "lut" && (
          <>
            <div className="flex flex-col gap-1">
              <Label htmlFor="range-lut-preset" className="text-xs text-gray-500">LUT preset</Label>
              <select
                id="range-lut-preset"
                value={String(inner.preset ?? "warm")}
                onChange={(e) => updateInner({ preset: e.target.value })}
                className="h-8 w-full rounded-md border border-input bg-transparent px-2 text-xs shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                {LUT_PRESETS.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <div className="flex justify-between text-xs text-gray-500">
                <Label htmlFor="range-lut-intensity">Intensity</Label>
                <span>{Math.round(Number(inner.intensity ?? 0) * 100)}%</span>
              </div>
              <Slider
                id="range-lut-intensity"
                min={0}
                max={1}
                step={0.05}
                value={[Number(inner.intensity ?? 0)]}
                onValueChange={(v) => updateInner({ intensity: v[0] })}
                className="w-full"
              />
            </div>
          </>
        )}

        <div className="flex gap-2">
          <div className="flex flex-col gap-1 w-full">
            <Label htmlFor="range-start" className="text-xs text-gray-500">Start (s)</Label>
            <Input
              id="range-start"
              type="number"
              min={0}
              step={0.1}
              value={Number.isNaN(params.start) ? "" : params.start}
              onChange={(e) => updateTiming({ start: e.target.valueAsNumber })}
              className="h-8 text-xs"
            />
          </div>
          <div className="flex flex-col gap-1 w-full">
            <Label htmlFor="range-end" className="text-xs text-gray-500">End (s)</Label>
            <Input
              id="range-end"
              type="number"
              min={0}
              step={0.1}
              value={Number.isNaN(params.end) ? "" : params.end}
              onChange={(e) => updateTiming({ end: e.target.valueAsNumber })}
              className="h-8 text-xs"
            />
          </div>
        </div>

        <span className={`text-xs ${error ? "text-red-400" : "text-gray-500"}`}>
          {error ?? "Times are relative to the video at this point in the pipeline. Applies to every video in the project."}
        </span>
      </div>
    </ToolbarButton>
  );
}
