import { msg, T, useMessages } from "gt-react";
import { useId, type ComponentType, type CSSProperties, type ReactNode } from "react";
import type { WorkingIndicatorStyle } from "@t3tools/contracts/settings";
import { useClientSettings } from "~/hooks/useSettings";
import { observeVisibleAnimation } from "~/lib/visibleAnimation";
import "./workingIndicator.css";

export type WorkingLoaderStyle = Exclude<WorkingIndicatorStyle, "classic">;

const LOADER_CANVAS_SIZE = 96;
const WIND_TOY_BLADE_COUNT = 8;
const WIND_TOY_BLADE_PATH = "M0 0Q20-22 40 0A40 40 0 0 1 35.95 17.53Q27.62-11 0 0Z";
// DOM order of the 2x2 grid mapped to its clockwise beat.
const BLOCKS_CLOCKWISE_STEPS = [0, 1, 3, 2] as const;
const WIFI_SEGMENTS = [
  { core: true, d: "M50 74L40.81 64.81A13 13 0 0 1 59.19 64.81Z" },
  { core: false, d: "M30.2 54.2A28 28 0 0 1 69.8 54.2" },
  { core: false, d: "M19.59 43.59A43 43 0 0 1 80.41 43.59" },
] as const;

type CssVariables = Record<`--${string}`, string | number>;

// CSSProperties has no index signature for custom properties.
function cssVariables(variables: CssVariables): CSSProperties {
  return variables as CSSProperties;
}

function range(count: number) {
  return Array.from({ length: count }, (_, index) => index);
}

function IndexedSpans({ count }: { count: number }) {
  return range(count).map((index) => <span key={index} style={cssVariables({ "--i": index })} />);
}

function LoaderSvg({
  viewBox,
  part,
  children,
}: {
  viewBox: string;
  part: string;
  children: ReactNode;
}) {
  return (
    <svg data-wi={part} viewBox={viewBox} aria-hidden="true">
      {children}
    </svg>
  );
}

function GooeyFilter({ variant, children }: { variant: string; children: ReactNode }) {
  const filterId = useId();
  return (
    <>
      <svg data-wi="gooey-defs" aria-hidden="true" focusable="false">
        <defs>
          <filter id={filterId} x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur in="SourceGraphic" stdDeviation="5" result="blur" />
            <feColorMatrix
              in="blur"
              mode="matrix"
              values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 18 -7"
            />
          </filter>
        </defs>
      </svg>
      <span data-wi={`gooey gooey--${variant}`} style={{ filter: `url(#${filterId})` }}>
        {children}
      </span>
    </>
  );
}

function RingWithBg() {
  return (
    <LoaderSvg viewBox="0 0 100 100" part="ring-bg">
      <circle data-wi="ring-bg__track" cx="50" cy="50" r="36" pathLength="100" />
      <circle data-wi="ring-bg__arc" cx="50" cy="50" r="36" pathLength="100" />
    </LoaderSvg>
  );
}

function EclipseHalf() {
  return <span data-wi="eclipse" />;
}

function RingResize() {
  return (
    <LoaderSvg viewBox="0 0 100 100" part="ring-resize">
      <circle cx="50" cy="50" r="34" pathLength="100" />
    </LoaderSvg>
  );
}

function PulseRings() {
  return (
    <span data-wi="pulse-rings">
      <IndexedSpans count={3} />
    </span>
  );
}

function BarsFade() {
  return (
    <span data-wi="bars-fade">
      <IndexedSpans count={3} />
    </span>
  );
}

function BarsRotateFade() {
  return (
    <span data-wi="gauge">
      <IndexedSpans count={9} />
    </span>
  );
}

function WifiFade() {
  return (
    <LoaderSvg viewBox="0 0 100 100" part="wifi">
      {WIFI_SEGMENTS.map((segment, index) => (
        <path
          key={segment.d}
          data-wi={segment.core ? "wifi__core" : undefined}
          style={cssVariables({ "--i": index })}
          d={segment.d}
        />
      ))}
    </LoaderSvg>
  );
}

function WindToy() {
  return (
    <LoaderSvg viewBox="-50 -50 100 100" part="wind-toy">
      {range(WIND_TOY_BLADE_COUNT).map((index) => (
        <path
          key={index}
          d={WIND_TOY_BLADE_PATH}
          transform={`rotate(${index * (360 / WIND_TOY_BLADE_COUNT)})`}
        />
      ))}
    </LoaderSvg>
  );
}

function Clock() {
  return (
    <LoaderSvg viewBox="0 0 100 100" part="clock">
      <circle cx="50" cy="50" r="38" />
      <line data-wi="svg-pivot clock__hour" x1="50" y1="50" x2="41" y2="34.4" />
      <line data-wi="svg-pivot clock__minute" x1="50" y1="50" x2="70.8" y2="62" />
    </LoaderSvg>
  );
}

function Tadpole() {
  return (
    <LoaderSvg viewBox="0 0 100 100" part="tadpole">
      <path d="M14.29 63A38 38 0 0 0 85.71 63A50 50 0 0 1 14.29 63Z" />
    </LoaderSvg>
  );
}

function DotRevolve() {
  return (
    <LoaderSvg viewBox="0 0 100 100" part="dot-revolve">
      <circle data-wi="dot-revolve__track" cx="50" cy="50" r="35" />
      <g data-wi="svg-pivot dot-revolve__orbit">
        <circle data-wi="dot-revolve__dot" cx="50" cy="15" r="5.5" />
      </g>
    </LoaderSvg>
  );
}

function DotsScaleRotate() {
  return (
    <span data-wi="radial dots-ring">
      <IndexedSpans count={12} />
    </span>
  );
}

function DotsScaleMiddle() {
  return (
    <span data-wi="radial dots-wave">
      <IndexedSpans count={12} />
    </span>
  );
}

function DotsMove() {
  return (
    <span data-wi="dots-move">
      <IndexedSpans count={4} />
    </span>
  );
}

function BouncingBall() {
  return (
    <span data-wi="bouncing-ball">
      <span />
    </span>
  );
}

function GooeyHorizontal() {
  return (
    <GooeyFilter variant="horizontal">
      <span data-wi="gooey__major" />
      <span data-wi="gooey__minor" />
    </GooeyFilter>
  );
}

function GooeyOrbit() {
  return (
    <GooeyFilter variant="orbit">
      <span />
      <span />
    </GooeyFilter>
  );
}

function BlocksScale() {
  return (
    <span data-wi="blocks-scale">
      {BLOCKS_CLOCKWISE_STEPS.map((step) => (
        <span key={step} style={cssVariables({ "--step": step })} />
      ))}
    </span>
  );
}

function BlocksShuffleTwo() {
  return (
    <span data-wi="blocks-shuffle blocks-shuffle--two">
      <IndexedSpans count={2} />
    </span>
  );
}

function BlocksShuffleThree() {
  return (
    <span data-wi="blocks-shuffle blocks-shuffle--three">
      <IndexedSpans count={3} />
    </span>
  );
}

interface WorkingLoaderDefinition {
  /** A `msg()` string; render it through `useMessages()`. */
  readonly label: string;
  readonly color: string;
  readonly Glyph: ComponentType;
}

export const WORKING_LOADERS = {
  "ring-with-bg": { label: msg("270 Ring With BG"), color: "#f58ccb", Glyph: RingWithBg },
  "eclipse-half": { label: msg("Eclipse Half"), color: "#f2a457", Glyph: EclipseHalf },
  "ring-resize": { label: msg("Ring Resize"), color: "#f7c846", Glyph: RingResize },
  "pulse-rings": { label: msg("Pulse Rings Multiple"), color: "#7cc46c", Glyph: PulseRings },
  "bars-fade": { label: msg("Bars Fade"), color: "#e3826f", Glyph: BarsFade },
  "bars-rotate-fade": {
    label: msg("Bars Rotate Fade"),
    color: "#f0a33a",
    Glyph: BarsRotateFade,
  },
  "wifi-fade": { label: msg("Wi-Fi Fade"), color: "#ccb33c", Glyph: WifiFade },
  "wind-toy": { label: msg("Wind Toy"), color: "#5fe0a7", Glyph: WindToy },
  clock: { label: msg("Clock"), color: "#f7a265", Glyph: Clock },
  tadpole: { label: msg("Tadpole"), color: "#f7cc4b", Glyph: Tadpole },
  "dot-revolve": { label: msg("Dot Revolve"), color: "#b5d64c", Glyph: DotRevolve },
  "dots-scale-rotate": {
    label: msg("12 Dots Scale Rotate"),
    color: "#3fd5dd",
    Glyph: DotsScaleRotate,
  },
  "dots-scale-middle": {
    label: msg("6 Dots Scale Middle"),
    color: "#f7b047",
    Glyph: DotsScaleMiddle,
  },
  "dots-move": { label: msg("3 Dots Move"), color: "#f8db55", Glyph: DotsMove },
  "bouncing-ball": { label: msg("Bouncing Ball"), color: "#7fd88e", Glyph: BouncingBall },
  "gooey-horizontal": { label: msg("Gooey Balls 1"), color: "#72c9f4", Glyph: GooeyHorizontal },
  "gooey-orbit": { label: msg("Gooey Balls 2"), color: "#f6b843", Glyph: GooeyOrbit },
  "blocks-scale": { label: msg("Blocks Scale"), color: "#d6df6a", Glyph: BlocksScale },
  "blocks-shuffle-two": {
    label: msg("Blocks Shuffle 2"),
    color: "#4fd6c4",
    Glyph: BlocksShuffleTwo,
  },
  "blocks-shuffle-three": {
    label: msg("Blocks Shuffle 3"),
    color: "#5ab6f8",
    Glyph: BlocksShuffleThree,
  },
} as const satisfies Record<WorkingLoaderStyle, WorkingLoaderDefinition>;

const CLASSIC_LABEL = msg("Classic (default)");

export function WorkingIndicator({
  style,
  size,
  className,
  motion = "live",
}: {
  style: WorkingLoaderStyle;
  size: number;
  className?: string | undefined;
  motion?: "live" | "preview" | "still";
}) {
  const { color, Glyph } = WORKING_LOADERS[style];
  const animates =
    motion === "preview" ||
    (motion === "live" && style !== "gooey-horizontal" && style !== "gooey-orbit");
  return (
    <span
      ref={animates ? observeVisibleAnimation : undefined}
      aria-hidden="true"
      data-working-indicator={style}
      data-working-motion={motion}
      className={className}
      style={cssVariables({ "--wi-color": color, "--wi-scale": size / LOADER_CANVAS_SIZE })}
    >
      <span data-wi-canvas="">
        <Glyph />
      </span>
    </span>
  );
}

/** Renders the user's chosen loader, or nothing for "classic". */
export function ConfiguredWorkingIndicator({
  size,
  className,
}: {
  size: number;
  className?: string | undefined;
}) {
  const style = useClientSettings((settings) => settings.workingIndicatorStyle);
  if (style === "classic") return null;
  return <WorkingIndicator style={style} size={size} className={className} />;
}

function WorkingIndicatorGlyph({
  style,
  size,
  motion,
}: {
  style: WorkingIndicatorStyle;
  size: number;
  motion: "preview" | "still";
}) {
  if (style !== "classic") {
    return <WorkingIndicator style={style} size={size} motion={motion} />;
  }
  return (
    <span
      aria-hidden="true"
      className="inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
    >
      <span
        className={`size-2 rounded-full bg-info ${motion === "preview" ? "motion-safe:animate-status-pulse" : ""}`}
      />
    </span>
  );
}

const OPTION_GLYPH_SIZE = 16;
const PREVIEW_GLYPH_SIZE = 28;

export function WorkingIndicatorOption({ style }: { style: WorkingIndicatorStyle }) {
  const m = useMessages();
  return (
    <span className="flex min-w-0 items-center gap-2">
      <WorkingIndicatorGlyph style={style} size={OPTION_GLYPH_SIZE} motion="still" />
      <span className="truncate">
        {m(style === "classic" ? CLASSIC_LABEL : WORKING_LOADERS[style].label)}
      </span>
    </span>
  );
}

/** The setting's live preview: the chosen indicator beside the running label. */
export function WorkingIndicatorPreview({ style }: { style: WorkingIndicatorStyle }) {
  return (
    <div className="flex h-12 items-center gap-3 rounded-lg border border-border bg-background px-4 text-sm text-muted-foreground">
      <WorkingIndicatorGlyph style={style} size={PREVIEW_GLYPH_SIZE} motion="preview" />
      <T>Working...</T>
    </div>
  );
}
