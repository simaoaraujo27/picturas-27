import { Palette } from "lucide-react";
import { useEffect, useState } from "react";
import { useProjectInfo, useUnsavedChanges } from "@/providers/project-provider";
import { LutPreset, LutToolParams } from "@/lib/tool-types";
import { Label } from "../ui/label";
import { Slider } from "../ui/slider";
import { ToolbarButton } from "./toolbar-button";

const DEFAULT_PRESET: LutPreset = "warm";
const DEFAULT_INTENSITY = 0.5;

const PRESETS: { value: LutPreset; label: string }[] = [
  { value: "warm", label: "Warm" },
  { value: "cool", label: "Cool" },
  { value: "mono", label: "Monochrome" },
];

export default function LutTool({ disabled }: { disabled: boolean }) {
  const project = useProjectInfo();
  const { setHasUnsavedChanges } = useUnsavedChanges();
  const [preset, setPreset] = useState<LutPreset>(DEFAULT_PRESET);
  const [intensity, setIntensity] = useState<number>(DEFAULT_INTENSITY);
  const [open, setOpen] = useState<boolean>(false);

  useEffect(() => {
    const tool = project.tools.find((t) => t.procedure === "lut");
    if (tool) {
      const params = tool.params as LutToolParams;
      setPreset(params.preset);
      setIntensity(params.intensity);
    }
  }, [project.tools, open]);

  return (
    <ToolbarButton
      open={open}
      setOpen={setOpen}
      tool={{
        procedure: "lut",
        params: {
          preset,
          intensity,
        },
      }}
      onDefault={() => {
        setPreset(DEFAULT_PRESET);
        setIntensity(DEFAULT_INTENSITY);
        setHasUnsavedChanges(false);
      }}
      isDefault={
        preset === DEFAULT_PRESET && intensity === DEFAULT_INTENSITY
      }
      disabled={disabled}
      icon={Palette}
      label="Color LUT"
    >
      <div className="flex flex-col gap-3 w-56">
        <div className="flex flex-col gap-1">
          <Label htmlFor="lut-preset" className="text-xs text-gray-500">
            LUT preset
          </Label>
          <select
            id="lut-preset"
            value={preset}
            onChange={(e) => {
              setPreset(e.target.value as LutPreset);
              setHasUnsavedChanges(true);
            }}
            className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            {PRESETS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <div className="flex justify-between text-xs text-gray-500">
            <Label htmlFor="lut-intensity">Intensity</Label>
            <span>{Math.round(intensity * 100)}%</span>
          </div>
          <Slider
            id="lut-intensity"
            min={0}
            max={1}
            step={0.05}
            value={[intensity]}
            onValueChange={(v) => {
              setIntensity(v[0]);
              setHasUnsavedChanges(true);
            }}
            className="w-full"
          />
        </div>
        <span className="text-xs text-gray-500">
          Applies to every image and video in the project.
        </span>
      </div>
    </ToolbarButton>
  );
}
