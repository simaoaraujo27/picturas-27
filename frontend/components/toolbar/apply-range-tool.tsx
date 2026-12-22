import { Timer } from "lucide-react";
import { useEffect, useState } from "react";
import { useProjectInfo, useUnsavedChanges } from "@/providers/project-provider";
import {
  ApplyRangeToolParams,
  RangeInnerTool,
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
];

const DEFAULT_INNER: Record<RangeInnerTool, InnerParams> = {
  brightness: { brightness: 1.2 },
  contrast: { contrastFactor: 1.2 },
  saturation: { saturationFactor: 1.2 },
  binarization: { threshold: 128 },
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

function validate(params: ApplyRangeToolParams): string | null {
  if (!Number.isFinite(params.start) || params.start < 0) {
    return "Start must be a non-negative number of seconds.";
  }
  if (!Number.isFinite(params.end) || params.end <= params.start) {
    return "End must be after start.";
  }
  if (![params.start, params.end].every((value) => Math.abs(value * 10 - Math.round(value * 10)) < 1e-9)) {
    return "Times must use 0.1 s resolution.";
  }
  if (params.end - params.start < 1 - 1e-9) {
    return "Range must be at least 1 second.";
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
      saveDisabled={error !== null}
      previewDisabled={error !== null}
    >
      <div className="flex flex-col gap-3 w-80">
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
          {error ?? "Times use 0.1 s resolution and at least 1 s; they are relative to the video at this point in the pipeline. Applies to every video in the project."}
        </span>
      </div>
    </ToolbarButton>
  );
}
