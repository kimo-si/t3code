import type { ThinkingSliderStyle } from "@t3tools/contracts/settings";
import { useGT } from "gt-react";
import {
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import { observeResize } from "~/lib/observeResize";
import { Tooltip, TooltipPopup, TooltipTrigger } from "../ui/tooltip";
import { ThinkingSliderCraft } from "./ThinkingSliderCraft";
import {
  THINKING_SLIDER_LABELS,
  THINKING_SLIDER_THEMES,
  type ThinkingSliderAnimState,
  type ThinkingSliderMetrics,
  type ThemeCanvasData,
  clamp,
  lerp,
} from "./thinkingSliderThemes";
import "./thinkingSlider.css";

export { THINKING_SLIDER_LABELS };

export interface ThinkingSliderChoice {
  readonly id: string;
  readonly label: string;
  readonly description?: string | undefined;
}

interface LatestSliderProps {
  selectedIndex: number;
  choiceCount: number;
  valueLabel: string;
  disabled: boolean;
  onSelect: (index: number) => void;
}

interface SliderController {
  latest: LatestSliderProps;
  metrics: ThinkingSliderMetrics;
  state: ThinkingSliderAnimState;
  themeData: ThemeCanvasData;
  getThumbCenterX: (p: number) => number;
  measureLayout: () => void;
  updateDOM: (dt: number) => void;
  drawFrame: (dt: number) => void;
  syncFromProps: (next: LatestSliderProps, isInitialMount: boolean) => void;
  pointerClientXToProgress: (clientX: number) => number;
  commitLevel: (idx: number, triggerPulse: boolean) => void;
}

function resolveTargetProgress(
  selectedIndex: number,
  choiceCount: number,
  valueLabel: string,
): number {
  if (selectedIndex < 0) {
    return valueLabel.trim().length > 0 ? 1 : 0;
  }
  const lastIndex = Math.max(0, choiceCount - 1);
  return lastIndex === 0 ? 0.5 : selectedIndex / lastIndex;
}

export function ThinkingSlider(props: {
  style: ThinkingSliderStyle;
  label: string;
  choices: ReadonlyArray<ThinkingSliderChoice>;
  selectedIndex: number;
  valueLabel: string;
  disabled: boolean;
  size?: "compact" | "default";
  onSelect: (index: number) => void;
}) {
  const theme = THINKING_SLIDER_THEMES[props.style] ?? THINKING_SLIDER_THEMES.starship;
  const size = props.size ?? "compact";
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);

  const cardRef = useRef<HTMLDivElement>(null);
  const trackWrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const thumbRef = useRef<HTMLDivElement>(null);
  const orbRef = useRef<HTMLDivElement>(null);
  const craftSvgRef = useRef<SVGSVGElement>(null);
  const ticksRowRef = useRef<HTMLDivElement>(null);
  const activePillRef = useRef<HTMLDivElement>(null);
  const latestPropsRef = useRef<LatestSliderProps>({
    selectedIndex: -1,
    choiceCount: 0,
    valueLabel: "",
    disabled: true,
    onSelect: () => {},
  });
  const controllerRef = useRef<SliderController | null>(null);

  const lastIndex = Math.max(0, props.choices.length - 1);
  const disabled = props.disabled || lastIndex === 0;
  const displayIndex = previewIndex ?? props.selectedIndex;
  const hasSelection = displayIndex >= 0 && displayIndex < props.choices.length;
  const hasThumb = hasSelection || props.valueLabel.trim().length > 0;
  const currentChoice = hasSelection ? props.choices[displayIndex] : undefined;
  const ariaValueText = currentChoice?.label ?? props.valueLabel;

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- syncs latest React props to the imperative slider controller before paint
  useLayoutEffect(() => {
    const nextProps: LatestSliderProps = {
      selectedIndex: props.selectedIndex,
      choiceCount: props.choices.length,
      valueLabel: props.valueLabel,
      disabled,
      onSelect: props.onSelect,
    };
    latestPropsRef.current = nextProps;
    controllerRef.current?.syncFromProps(nextProps, false);
  }, [props.selectedIndex, props.choices.length, props.valueLabel, disabled, props.onSelect]);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- drives the imperative canvas animation loop, resize observer, and spring physics outside React renders
  useLayoutEffect(() => {
    const cardEl = cardRef.current;
    const trackWrap = trackWrapRef.current;
    const canvas = canvasRef.current;
    const thumbEl = thumbRef.current;
    const orbEl = orbRef.current;
    const craftSvg = craftSvgRef.current;
    const ticksRow = ticksRowRef.current;
    const activePill = activePillRef.current;
    if (
      !cardEl ||
      !trackWrap ||
      !canvas ||
      !thumbEl ||
      !orbEl ||
      !craftSvg ||
      !ticksRow ||
      !activePill
    ) {
      return;
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const defaultThumbSize = size === "compact" ? 28 : 38;
    const defaultHeight = size === "compact" ? 34 : 46;
    const defaultInset = size === "compact" ? 3 : 4;

    const metrics: ThinkingSliderMetrics = {
      width: 420,
      height: defaultHeight,
      thumbSize: defaultThumbSize,
      inset: defaultInset,
      minX: defaultInset + defaultThumbSize * 0.5,
      maxX: 420 - defaultInset - defaultThumbSize * 0.5,
      dpr: Math.min(window.devicePixelRatio || 1, 3),
      stopCount: 1,
      tickCenters: [],
      tickWidths: [],
    };

    const reducedMotionQuery =
      typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-reduced-motion: reduce)")
        : null;

    const state: ThinkingSliderAnimState = {
      activeIndex: 0,
      previewIndex: null,
      progress: 0,
      targetProgress: 0,
      velocity: 0,
      isDragging: false,
      dragPointerId: null,
      dragGrabOffsetPx: 0,
      dragStartX: 0,
      dragMoved: false,
      dragEnergy: 0,
      pulseStrength: 0,
      time: Math.random() * 10,
      craftAngle: 0,
      reducedMotion: reducedMotionQuery?.matches ?? false,
    };

    const themeData = theme.createData();
    const getThumbCenterX = (p: number) => lerp(metrics.minX, metrics.maxX, p);

    const measureLayout = () => {
      const rect = trackWrap.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const computed = getComputedStyle(cardEl);
      const thumbSize = parseFloat(computed.getPropertyValue("--thumb-size")) || defaultThumbSize;
      const inset = parseFloat(computed.getPropertyValue("--track-inset")) || defaultInset;

      metrics.width = rect.width;
      metrics.height = rect.height;
      metrics.thumbSize = thumbSize;
      metrics.inset = inset;
      metrics.minX = inset + thumbSize * 0.5;
      metrics.maxX = Math.max(metrics.minX, rect.width - inset - thumbSize * 0.5);
      metrics.dpr = Math.min(window.devicePixelRatio || 1, 3);
      metrics.stopCount = Math.max(1, controller.latest.choiceCount);

      const nextW = Math.round(metrics.width * metrics.dpr);
      const nextH = Math.round(metrics.height * metrics.dpr);
      if (canvas.width !== nextW) canvas.width = nextW;
      if (canvas.height !== nextH) canvas.height = nextH;

      const tickBtns = Array.from(
        ticksRow.querySelectorAll<HTMLButtonElement>("[data-thinking-slider-stop]"),
      );
      const stopCount = tickBtns.length;
      metrics.tickCenters = [];
      metrics.tickWidths = [];
      for (let i = 0; i < stopCount; i++) {
        const btn = tickBtns[i]!;
        const stopP = stopCount <= 1 ? 0.5 : i / (stopCount - 1);
        const btnWidth = Math.max(btn.offsetWidth, 26);
        const rawCenter = getThumbCenterX(stopP);
        const clampedCenter =
          metrics.width >= btnWidth
            ? clamp(rawCenter, btnWidth * 0.5, metrics.width - btnWidth * 0.5)
            : metrics.width * 0.5;
        btn.style.left = `${clampedCenter.toFixed(2)}px`;
        metrics.tickCenters[i] = clampedCenter;
        metrics.tickWidths[i] = btnWidth;
      }
    };

    const updateDOM = (dt: number) => {
      const p = state.progress;
      const thumbX = getThumbCenterX(p);
      const thumbLeft = thumbX - metrics.thumbSize * 0.5;

      thumbEl.style.transform = `translate3d(${thumbLeft.toFixed(2)}px, -50%, 0)`;
      orbEl.style.transform = `scale(${state.isDragging ? 1.07 : 1.0})`;
      theme.animateCraft(craftSvg, state, p, dt);

      const isLightSurface =
        size === "compact" && !cardEl.ownerDocument.documentElement.classList.contains("dark");
      const fromR = isLightSurface ? 100 : 125;
      const fromG = isLightSurface ? 116 : 133;
      const fromB = isLightSurface ? 139 : 150;
      const toR = isLightSurface ? 15 : 250;
      const toG = isLightSurface ? 23 : 252;
      const toB = isLightSurface ? 42 : 255;

      const tickBtns = Array.from(
        ticksRow.querySelectorAll<HTMLButtonElement>("[data-thinking-slider-stop]"),
      );
      const count = tickBtns.length;
      const activeSelected =
        state.isDragging ||
        (controller.latest.selectedIndex >= 0 && controller.latest.selectedIndex < count);

      if (count === 0 || !activeSelected) {
        activePill.style.opacity = "0";
        for (const btn of tickBtns) {
          btn.style.color = `rgb(${fromR}, ${fromG}, ${fromB})`;
        }
        return;
      }

      activePill.style.opacity = "1";
      const span = Math.max(1, count - 1);
      const continuousIdx = count === 1 ? 0 : p * span;
      const lowIdx = clamp(Math.floor(continuousIdx), 0, span);
      const highIdx = clamp(lowIdx + 1, 0, span);
      const frac = continuousIdx - lowIdx;

      const centerLow =
        metrics.tickCenters[lowIdx] ?? getThumbCenterX(count === 1 ? 0.5 : lowIdx / span);
      const centerHigh =
        metrics.tickCenters[highIdx] ?? getThumbCenterX(count === 1 ? 0.5 : highIdx / span);
      const widthLow = metrics.tickWidths[lowIdx] ?? 32;
      const widthHigh = metrics.tickWidths[highIdx] ?? 32;

      const pillCenterX = lerp(centerLow, centerHigh, frac);
      const pillWidth = lerp(widthLow, widthHigh, frac);
      const pillLeft = pillCenterX - pillWidth * 0.5;

      activePill.style.width = `${pillWidth.toFixed(2)}px`;
      activePill.style.transform = `translate3d(${pillLeft.toFixed(2)}px, 0, 0)`;

      const nearestIdx = clamp(Math.round(continuousIdx), 0, span);
      if (state.isDragging && nearestIdx !== state.previewIndex) {
        state.previewIndex = nearestIdx;
        setPreviewIndex(nearestIdx);
      }

      for (let i = 0; i < count; i++) {
        const proximity = clamp(1 - Math.abs(continuousIdx - i), 0, 1);
        const r = Math.round(lerp(fromR, toR, proximity));
        const g = Math.round(lerp(fromG, toG, proximity));
        const b = Math.round(lerp(fromB, toB, proximity));
        tickBtns[i]!.style.color = `rgb(${r}, ${g}, ${b})`;
      }
    };

    const drawFrame = (dt: number) => {
      state.time += dt;

      const stiffness = state.isDragging ? 520 : 260;
      const damping = state.isDragging ? 44 : 26;
      const displacement = state.targetProgress - state.progress;
      const accel = stiffness * displacement - damping * state.velocity;

      state.velocity += accel * dt;
      state.progress = clamp(state.progress + state.velocity * dt, 0, 1);

      if (
        !state.isDragging &&
        Math.abs(displacement) < 0.0002 &&
        Math.abs(state.velocity) < 0.0005
      ) {
        state.progress = state.targetProgress;
        state.velocity = 0;
      }

      const targetEnergy = clamp(
        Math.abs(state.velocity) * 0.55 + (state.isDragging ? 0.14 : 0),
        0,
        1,
      );
      state.dragEnergy += (targetEnergy - state.dragEnergy) * Math.min(1, dt * 12);

      if (state.pulseStrength > 0) {
        state.pulseStrength = Math.max(0, state.pulseStrength - dt * 2.6);
      }

      updateDOM(dt);

      if (metrics.width > 0 && metrics.height > 0) {
        ctx.setTransform(metrics.dpr, 0, 0, metrics.dpr, 0, 0);
        ctx.clearRect(0, 0, metrics.width, metrics.height);
        theme.render(ctx, themeData, state, metrics, dt, getThumbCenterX);
      }
    };

    const syncFromProps = (next: LatestSliderProps, isInitialMount: boolean) => {
      const prevSelected = controller.latest.selectedIndex;
      const prevCount = controller.latest.choiceCount;
      controller.latest = next;

      const countChanged = isInitialMount || prevCount !== next.choiceCount;
      if (countChanged) {
        measureLayout();
      }

      if (!state.isDragging) {
        const nextTarget = resolveTargetProgress(
          next.selectedIndex,
          next.choiceCount,
          next.valueLabel,
        );
        state.activeIndex = next.selectedIndex;
        state.targetProgress = nextTarget;
        if (countChanged) {
          state.progress = nextTarget;
          state.velocity = 0;
        } else if (prevSelected !== next.selectedIndex) {
          state.pulseStrength = 1;
        }
      }
      drawFrame(0);
    };

    const controller: SliderController = {
      latest: latestPropsRef.current,
      metrics,
      state,
      themeData,
      getThumbCenterX,
      measureLayout,
      updateDOM,
      drawFrame,
      syncFromProps,
      pointerClientXToProgress(clientX) {
        const rect = trackWrap.getBoundingClientRect();
        const span = Math.max(1, metrics.maxX - metrics.minX);
        const localCenter = clientX - rect.left - state.dragGrabOffsetPx;
        return clamp((localCenter - metrics.minX) / span, 0, 1);
      },
      commitLevel(idx, triggerPulse) {
        const count = controller.latest.choiceCount;
        if (count <= 0) return;
        const last = Math.max(0, count - 1);
        const clamped = clamp(Math.round(idx), 0, last);
        state.activeIndex = clamped;
        state.previewIndex = null;
        state.targetProgress = last === 0 ? 0.5 : clamped / last;
        if (triggerPulse) state.pulseStrength = 1;
        setPreviewIndex(null);
        if (clamped !== controller.latest.selectedIndex) {
          controller.latest.onSelect(clamped);
        }
      },
    };

    controllerRef.current = controller;
    syncFromProps(latestPropsRef.current, true);

    let mounted = true;
    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      if (!mounted) return;
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      if (!document.hidden) {
        drawFrame(dt);
      }
      rafId = window.requestAnimationFrame(tick);
    };

    const unobserve = observeResize(trackWrap, () => {
      if (!mounted) return;
      measureLayout();
      updateDOM(0);
    });

    const handleMotionChange = (event: MediaQueryListEvent) => {
      state.reducedMotion = event.matches;
    };
    reducedMotionQuery?.addEventListener?.("change", handleMotionChange);

    if (document.fonts && document.fonts.ready) {
      void document.fonts.ready.then(() => {
        if (!mounted) return;
        measureLayout();
        updateDOM(0);
      });
    }

    rafId = window.requestAnimationFrame(tick);

    return () => {
      mounted = false;
      window.cancelAnimationFrame(rafId);
      unobserve();
      reducedMotionQuery?.removeEventListener?.("change", handleMotionChange);
      if (controllerRef.current === controller) {
        controllerRef.current = null;
      }
    };
  }, [theme, size]);

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    const controller = controllerRef.current;
    const trackWrap = trackWrapRef.current;
    if (!controller || !trackWrap || disabled) return;
    if (event.button !== 0 && event.pointerType === "mouse") return;
    event.preventDefault();
    trackWrap.focus({ preventScroll: true });
    if (trackWrap.setPointerCapture) {
      try {
        trackWrap.setPointerCapture(event.pointerId);
      } catch {
        // Synthetic pointer events in tests may not map to an active pointer id.
      }
    }

    const rect = trackWrap.getBoundingClientRect();
    const pointerLocalX = event.clientX - rect.left;
    const currentThumbX = controller.getThumbCenterX(controller.state.progress);

    controller.state.dragGrabOffsetPx =
      Math.abs(pointerLocalX - currentThumbX) <= controller.metrics.thumbSize * 0.55
        ? pointerLocalX - currentThumbX
        : 0;

    controller.state.isDragging = true;
    controller.state.dragPointerId = event.pointerId;
    controller.state.dragStartX = event.clientX;
    controller.state.dragMoved = false;
    trackWrap.setAttribute("data-thinking-slider-dragging", "true");
    controller.state.targetProgress = controller.pointerClientXToProgress(event.clientX);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const controller = controllerRef.current;
    if (
      !controller ||
      !controller.state.isDragging ||
      event.pointerId !== controller.state.dragPointerId
    ) {
      return;
    }
    if (Math.abs(event.clientX - controller.state.dragStartX) > 4) {
      controller.state.dragMoved = true;
    }
    controller.state.targetProgress = controller.pointerClientXToProgress(event.clientX);
  };

  const finishDrag = (event: ReactPointerEvent<HTMLDivElement>, commit: boolean) => {
    const controller = controllerRef.current;
    const trackWrap = trackWrapRef.current;
    if (
      !controller ||
      !trackWrap ||
      !controller.state.isDragging ||
      event.pointerId !== controller.state.dragPointerId
    ) {
      return;
    }
    controller.state.isDragging = false;
    controller.state.dragPointerId = null;
    controller.state.dragGrabOffsetPx = 0;
    trackWrap.removeAttribute("data-thinking-slider-dragging");

    if (!commit) {
      controller.state.previewIndex = null;
      controller.state.targetProgress = resolveTargetProgress(
        controller.latest.selectedIndex,
        controller.latest.choiceCount,
        controller.latest.valueLabel,
      );
      setPreviewIndex(null);
      return;
    }

    const finalAnchor = controller.state.dragMoved
      ? clamp(controller.state.targetProgress + controller.state.velocity * 0.035, 0, 1)
      : controller.state.targetProgress;
    const span = Math.max(1, controller.latest.choiceCount - 1);
    controller.commitLevel(Math.round(finalAnchor * span), true);
  };

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const controller = controllerRef.current;
    if (!controller || disabled) return;
    const count = controller.latest.choiceCount;
    const current = controller.latest.selectedIndex >= 0 ? controller.latest.selectedIndex : 0;
    if (event.key === "ArrowRight" || event.key === "ArrowUp") {
      event.preventDefault();
      event.stopPropagation();
      controller.commitLevel(current + 1, true);
    } else if (event.key === "ArrowLeft" || event.key === "ArrowDown") {
      event.preventDefault();
      event.stopPropagation();
      controller.commitLevel(current - 1, true);
    } else if (event.key === "Home") {
      event.preventDefault();
      event.stopPropagation();
      controller.commitLevel(0, true);
    } else if (event.key === "End") {
      event.preventDefault();
      event.stopPropagation();
      controller.commitLevel(count - 1, true);
    } else if (event.key >= "1" && event.key <= "9") {
      const targetIdx = Number(event.key) - 1;
      if (targetIdx < count) {
        event.preventDefault();
        event.stopPropagation();
        controller.commitLevel(targetIdx, true);
      }
    }
  };

  return (
    <section
      ref={cardRef}
      className="w-full min-w-0"
      data-thinking-slider-card
      data-thinking-slider-style={theme.id}
      data-thinking-slider-size={size}
      data-thinking-slider-dense={props.choices.length >= 6 ? "true" : undefined}
      data-thinking-slider-selected={hasSelection}
      data-thinking-slider-has-thumb={hasThumb}
      data-thinking-slider-disabled={disabled ? "true" : undefined}
      aria-label={props.label}
    >
      <div dir="ltr">
        <div
          ref={trackWrapRef}
          data-thinking-slider-track
          role="slider"
          tabIndex={disabled ? -1 : 0}
          aria-label={props.label}
          aria-disabled={disabled || undefined}
          aria-valuemin={0}
          aria-valuemax={lastIndex}
          aria-valuenow={Math.max(0, displayIndex)}
          aria-valuetext={ariaValueText}
          data-effort-level={disabled ? undefined : true}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={(event) => finishDrag(event, true)}
          onPointerCancel={(event) => finishDrag(event, false)}
          onLostPointerCapture={(event) => finishDrag(event, false)}
          onKeyDown={handleKeyDown}
        >
          <canvas ref={canvasRef} data-thinking-slider-canvas aria-hidden="true" />
          <div data-thinking-slider-sheen aria-hidden="true" />
          <div ref={thumbRef} data-thinking-slider-thumb aria-hidden="true">
            <div ref={orbRef} data-thinking-slider-orb>
              <ThinkingSliderCraft style={theme.id} svgRef={craftSvgRef} />
            </div>
          </div>
        </div>

        <div ref={ticksRowRef} data-thinking-slider-ticks>
          <div ref={activePillRef} data-thinking-slider-pill aria-hidden="true" />
          {props.choices.map((choice, choiceIndex) => {
            const button = (
              <button
                key={choice.id}
                type="button"
                tabIndex={-1}
                aria-pressed={choiceIndex === displayIndex}
                disabled={disabled}
                data-thinking-slider-stop
                onClick={() => {
                  controllerRef.current?.commitLevel(choiceIndex, true);
                  trackWrapRef.current?.focus({ preventScroll: true });
                }}
              >
                {choice.label}
              </button>
            );
            return choice.description ? (
              <Tooltip key={choice.id}>
                <TooltipTrigger render={button} />
                <TooltipPopup side="top" className="max-w-56">
                  {choice.description}
                </TooltipPopup>
              </Tooltip>
            ) : (
              button
            );
          })}
        </div>
      </div>
    </section>
  );
}

export function ThinkingSliderPreview({ style }: { style: ThinkingSliderStyle }) {
  const gt = useGT();
  const theme = THINKING_SLIDER_THEMES[style] ?? THINKING_SLIDER_THEMES.starship;
  const [selectedIndex, setSelectedIndex] = useState(theme.initialIndex);
  const choices: ReadonlyArray<ThinkingSliderChoice> = [
    { id: "low", label: gt("Low") },
    { id: "medium", label: gt("Medium") },
    { id: "high", label: gt("High") },
    { id: "xhigh", label: gt("Extra High") },
    { id: "max", label: gt("Max") },
  ];
  const current = choices[selectedIndex] ?? choices[theme.initialIndex]!;

  return (
    <ThinkingSlider
      style={style}
      size="default"
      label={gt("Thinking slider preview")}
      choices={choices}
      selectedIndex={selectedIndex}
      valueLabel={current.label}
      disabled={false}
      onSelect={setSelectedIndex}
    />
  );
}
