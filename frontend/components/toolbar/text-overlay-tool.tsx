import { CaseSensitive } from "lucide-react";
import { useEffect, useState } from "react";
import { HexColorInput, HexColorPicker } from "react-colorful";
import { Label } from "../ui/label";
import { Input } from "../ui/input";
import { Slider } from "../ui/slider";
import { ToolbarButton } from "./toolbar-button";
import { useProjectInfo, useUnsavedChanges } from "@/providers/project-provider";
import { TextOverlayPosition, TextOverlayToolParams } from "@/lib/tool-types";

const DEFAULT_TEXT = "Text";
const DEFAULT_POSITION: TextOverlayPosition = "bottom-center";
const DEFAULT_FONT_SIZE = 32;
const DEFAULT_COLOR = "#ffffff";
const DEFAULT_OPACITY = 1;
const MAX_TEXT_LENGTH = 200;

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

export default function TextOverlayTool({ disabled }: { disabled: boolean }) {
  const project = useProjectInfo();
  const [text, setText] = useState<string>(DEFAULT_TEXT);
  const [position, setPosition] = useState<TextOverlayPosition>(DEFAULT_POSITION);
  const [fontSize, setFontSize] = useState<number>(DEFAULT_FONT_SIZE);
  const [color, setColor] = useState<string>(DEFAULT_COLOR);
  const [opacity, setOpacity] = useState<number>(DEFAULT_OPACITY);
  const [open, setOpen] = useState<boolean>(false);
  const { setHasUnsavedChanges } = useUnsavedChanges();

  useEffect(() => {
    const tool = project.tools.find((t) => t.procedure === "text_overlay");
    if (tool) {
      const params = tool.params as TextOverlayToolParams;
      setText(params.text);
      setPosition(params.position);
      setFontSize(params.fontSize);
      setColor(params.color);
      setOpacity(params.opacity);
    }
  }, [project.tools, open]);

  const error =
    text.trim().length === 0
      ? "Enter some text to overlay."
      : [...text].length > MAX_TEXT_LENGTH
        ? `Text must be at most ${MAX_TEXT_LENGTH} characters.`
        : /[\u0000-\u0009\u000B-\u001F\u007F]/.test(text)
          ? "Text contains unsupported control characters."
          : !Number.isInteger(fontSize) || fontSize < 8 || fontSize > 512
            ? "Font size must be between 8 and 512 px."
            : !/^#[0-9a-fA-F]{6}$/.test(color)
              ? "Use a 6-digit hex color (#RRGGBB)."
              : !Number.isFinite(opacity) || opacity < 0 || opacity > 1
                ? "Opacity must be between 0 and 1."
                : null;

  const isDefault =
    text === DEFAULT_TEXT &&
    position === DEFAULT_POSITION &&
    fontSize === DEFAULT_FONT_SIZE &&
    color === DEFAULT_COLOR &&
    opacity === DEFAULT_OPACITY;

  return (
    <ToolbarButton
      open={open}
      setOpen={setOpen}
      tool={{
        procedure: "text_overlay",
        params: {
          text,
          position,
          fontSize,
          color,
          opacity,
        },
      }}
      onDefault={() => {
        setText(DEFAULT_TEXT);
        setPosition(DEFAULT_POSITION);
        setFontSize(DEFAULT_FONT_SIZE);
        setColor(DEFAULT_COLOR);
        setOpacity(DEFAULT_OPACITY);
        setHasUnsavedChanges(false);
      }}
      isDefault={isDefault || error !== null}
      disabled={disabled}
      icon={CaseSensitive}
      label="Overlay Text"
    >
      <div className="flex flex-col gap-3 w-64">
        <div className="flex flex-col gap-1">
          <div className="flex justify-between text-xs text-gray-500">
            <Label htmlFor="overlay-text">Text</Label>
            <span>
              {[...text].length}/{MAX_TEXT_LENGTH}
            </span>
          </div>
          <textarea
            id="overlay-text"
            rows={2}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setHasUnsavedChanges(true);
            }}
            className="flex min-h-[3.5rem] w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
          />
        </div>

        <div className="flex items-center justify-between gap-2 text-xs text-gray-500">
          <Label htmlFor="overlay-position">Position</Label>
          <select
            id="overlay-position"
            value={position}
            onChange={(e) => {
              setPosition(e.target.value as TextOverlayPosition);
              setHasUnsavedChanges(true);
            }}
            className="h-8 w-40 rounded-md border border-input bg-transparent px-2 text-xs shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            {POSITIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center justify-between gap-2 text-xs text-gray-500">
          <Label htmlFor="overlay-size">Font size</Label>
          <div className="flex items-center gap-2 w-40">
            <Input
              id="overlay-size"
              type="number"
              min={8}
              max={512}
              step={1}
              value={fontSize}
              onChange={(e) => {
                setFontSize(Number(e.target.value));
                setHasUnsavedChanges(true);
              }}
              className="h-8 text-xs"
            />
            <span>px</span>
          </div>
        </div>

        <div className="flex flex-col items-center gap-2">
          <Label htmlFor="overlay-color" className="self-start text-xs text-gray-500">
            Color
          </Label>
          <HexColorPicker
            color={color}
            onChange={(c) => {
              setColor(c);
              setHasUnsavedChanges(true);
            }}
          />
          <HexColorInput
            id="overlay-color"
            color={color}
            onChange={(c) => {
              setColor(c);
              setHasUnsavedChanges(true);
            }}
            className="flex h-8 w-full rounded-md border border-input bg-transparent px-3 py-1 text-xs shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          />
        </div>

        <div className="flex flex-col gap-1">
          <div className="flex justify-between text-xs text-gray-500">
            <Label>Opacity</Label>
            <span>{Math.round(opacity * 100)}%</span>
          </div>
          <Slider
            min={0}
            max={1}
            step={0.05}
            value={[opacity]}
            onValueChange={(v) => {
              setOpacity(v[0]);
              setHasUnsavedChanges(true);
            }}
            className="w-full"
          />
        </div>

        <span className={`text-xs ${error ? "text-red-400" : "text-gray-500"}`}>
          {error ?? "Applies to every image and video in the project."}
        </span>
      </div>
    </ToolbarButton>
  );
}
