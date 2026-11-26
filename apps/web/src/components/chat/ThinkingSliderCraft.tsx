import type { ThinkingSliderStyle } from "@t3tools/contracts/settings";
import { type RefObject, useId } from "react";

import { CRAFT_COLORS } from "./thinkingSliderThemes";

export function ThinkingSliderCraft({
  style,
  svgRef,
}: {
  style: ThinkingSliderStyle;
  svgRef: RefObject<SVGSVGElement | null>;
}) {
  const uid = useId();

  switch (style) {
    case "starship": {
      const c = CRAFT_COLORS.starship;
      const hullId = `${uid}-hullA`;
      const finId = `${uid}-finA`;
      const nozId = `${uid}-nozA`;
      return (
        <svg
          ref={svgRef}
          data-thinking-slider-craft
          viewBox="0 0 64 64"
          fill="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient
              id={hullId}
              x1="12"
              y1="24"
              x2="54"
              y2="38"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor={c.hull0} />
              <stop offset="45%" stopColor={c.hull1} />
              <stop offset="100%" stopColor={c.hull2} />
            </linearGradient>
            <linearGradient
              id={finId}
              x1="10"
              y1="20"
              x2="36"
              y2="44"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor={c.fin0} stopOpacity="0.95" />
              <stop offset="100%" stopColor={c.fin1} stopOpacity="0.7" />
            </linearGradient>
            <linearGradient
              id={nozId}
              x1="2"
              y1="32"
              x2="22"
              y2="32"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor={c.noz0} stopOpacity="0" />
              <stop offset="65%" stopColor={c.noz1} stopOpacity="0.85" />
              <stop offset="100%" stopColor={c.noz2} stopOpacity="1" />
            </linearGradient>
          </defs>
          <path d="M 4 28.5 L 22 25.5 L 22 38.5 L 4 35.5 Z" fill={`url(#${nozId})`} />
          <ellipse cx="30.5" cy="18.5" rx="9" ry="3.2" fill={c.canopy} />
          <path d="M 22 25 L 14 17.5 L 28 22.5 Z" fill={`url(#${finId})`} />
          <path d="M 22 39 L 14 46.5 L 28 41.5 Z" fill={`url(#${finId})`} />
          <path
            d="M 16 25.5 C 24 23.8, 39 24.4, 52.5 32 C 39 39.6, 24 40.2, 16 38.5 C 18.8 34.5, 18.8 29.5, 16 25.5 Z"
            fill={`url(#${hullId})`}
          />
          <path
            d="M 33 26.8 C 39 27.3, 44 29, 47.5 31.2 C 43 30.2, 37.5 29.6, 33 29.5 Z"
            fill={c.cockpit}
          />
          <rect x="27" y="34.2" width="12.5" height="3.2" rx="1.2" fill={c.stripe} />
          <circle cx="43.5" cy="31.5" r="2.1" fill={c.beacon} opacity="0.88" />
          <path
            data-thinking-slider-craft-part="glint"
            d="M 54 22 L 55.5 30.2 L 62.5 32 L 55.5 33.8 L 54 42 L 52.5 33.8 L 45.5 32 L 52.5 30.2 Z"
            fill={c.glint}
          />
        </svg>
      );
    }

    case "aurora": {
      const c = CRAFT_COLORS.aurora;
      const coreId = `${uid}-coreB`;
      return (
        <svg
          ref={svgRef}
          data-thinking-slider-craft
          viewBox="0 0 64 64"
          fill="none"
          aria-hidden="true"
        >
          <defs>
            <radialGradient id={coreId} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={c.core0} />
              <stop offset="45%" stopColor={c.core1} />
              <stop offset="100%" stopColor={c.core2} stopOpacity="0" />
            </radialGradient>
          </defs>
          <g data-thinking-slider-craft-part="rotor">
            <ellipse
              cx="32"
              cy="32"
              rx="19"
              ry="7.5"
              transform="rotate(-28 32 32)"
              stroke={c.ring0}
              strokeWidth="1.6"
              strokeOpacity="0.9"
            />
            <ellipse
              cx="32"
              cy="32"
              rx="19"
              ry="7.5"
              transform="rotate(28 32 32)"
              stroke={c.ring1}
              strokeWidth="1.6"
              strokeOpacity="0.85"
            />
            <ellipse
              cx="32"
              cy="32"
              rx="19"
              ry="7.5"
              transform="rotate(90 32 32)"
              stroke={c.ring2}
              strokeWidth="1.2"
              strokeOpacity="0.6"
            />
          </g>
          <circle cx="32" cy="32" r="9" fill={`url(#${coreId})`} />
          <circle cx="32" cy="32" r="4.2" fill={c.center} />
          <path
            d="M 32 22 L 33.4 30.6 L 42 32 L 33.4 33.4 L 32 42 L 30.6 33.4 L 22 32 L 30.6 30.6 Z"
            fill={c.star}
            opacity="0.92"
          />
        </svg>
      );
    }

    case "solar": {
      const c = CRAFT_COLORS.solar;
      const wingId = `${uid}-wingC`;
      return (
        <svg
          ref={svgRef}
          data-thinking-slider-craft
          viewBox="0 0 64 64"
          fill="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient
              id={wingId}
              x1="12"
              y1="18"
              x2="52"
              y2="46"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor={c.wing0} />
              <stop offset="50%" stopColor={c.wing1} />
              <stop offset="100%" stopColor={c.wing2} />
            </linearGradient>
          </defs>
          <path
            d="M 10 32 L 24 26 L 20 15 L 34 25 L 54 32 L 34 39 L 20 49 L 24 38 Z"
            fill={`url(#${wingId})`}
          />
          <path d="M 24 28.5 C 33 27.5, 42 29, 51 32 C 42 35, 33 36.5, 24 35.5 Z" fill={c.body} />
          <circle cx="34" cy="32" r="3.4" fill={c.coreOuter} />
          <circle cx="34" cy="32" r="1.7" fill={c.coreInner} />
          <path
            data-thinking-slider-craft-part="glint"
            d="M 53 23 L 54.4 30.4 L 61 32 L 54.4 33.6 L 53 41 L 51.6 33.6 L 45 32 L 51.6 30.4 Z"
            fill={c.glint}
          />
        </svg>
      );
    }

    case "cyber": {
      const c = CRAFT_COLORS.cyber;
      const prismId = `${uid}-prismD`;
      return (
        <svg
          ref={svgRef}
          data-thinking-slider-craft
          viewBox="0 0 64 64"
          fill="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient
              id={prismId}
              x1="16"
              y1="16"
              x2="48"
              y2="48"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor={c.prism0} />
              <stop offset="50%" stopColor={c.prism1} />
              <stop offset="100%" stopColor={c.prism2} />
            </linearGradient>
          </defs>
          <g data-thinking-slider-craft-part="hex">
            <polygon
              points="32,14 48,23 48,41 32,50 16,41 16,23"
              stroke={c.hexStroke}
              strokeWidth="1.4"
              fill={c.hexFill}
            />
          </g>
          <polygon points="32,19 45,32 32,45 19,32" fill={`url(#${prismId})`} />
          <polygon points="32,24 40,32 32,40 24,32" fill={c.inner} opacity="0.55" />
          <circle cx="32" cy="32" r="3.4" fill={c.center} />
          <path
            d="M 32 10 L 32 18 M 32 46 L 32 54 M 10 32 L 18 32 M 46 32 L 54 32"
            stroke={c.cross}
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
      );
    }

    case "cryo": {
      const c = CRAFT_COLORS.cryo;
      const iceId = `${uid}-iceE`;
      return (
        <svg
          ref={svgRef}
          data-thinking-slider-craft
          viewBox="0 0 64 64"
          fill="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient
              id={iceId}
              x1="16"
              y1="14"
              x2="48"
              y2="50"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor={c.ice0} />
              <stop offset="50%" stopColor={c.ice1} />
              <stop offset="100%" stopColor={c.ice2} />
            </linearGradient>
          </defs>
          <g data-thinking-slider-craft-part="crystal">
            <polygon
              points="32,12 37,25 50,22 41,32 50,42 37,39 32,52 27,39 14,42 23,32 14,22 27,25"
              fill={`url(#${iceId})`}
              opacity="0.92"
            />
            <polygon
              points="32,20 42,32 32,44 22,32"
              fill={c.innerFill}
              stroke={c.innerStroke}
              strokeWidth="1.2"
            />
          </g>
          <circle cx="32" cy="32" r="3.4" fill={c.center} />
        </svg>
      );
    }

    case "horology": {
      const c = CRAFT_COLORS.horology;
      const goldId = `${uid}-goldF`;
      return (
        <svg
          ref={svgRef}
          data-thinking-slider-craft
          viewBox="0 0 64 64"
          fill="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient
              id={goldId}
              x1="14"
              y1="14"
              x2="50"
              y2="50"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor={c.gold0} />
              <stop offset="50%" stopColor={c.gold1} />
              <stop offset="100%" stopColor={c.gold2} />
            </linearGradient>
          </defs>
          <g data-thinking-slider-craft-part="gear">
            <circle
              cx="32"
              cy="32"
              r="18"
              stroke={`url(#${goldId})`}
              strokeWidth="1.6"
              strokeDasharray="3.2 2.4"
            />
            <circle cx="32" cy="32" r="12.5" stroke={c.ring} strokeWidth="1.5" />
            <path
              d="M 32 14 L 32 50 M 14 32 L 50 32 M 19.3 19.3 L 44.7 44.7 M 44.7 19.3 L 19.3 44.7"
              stroke={c.spokes}
              strokeWidth="1.2"
            />
          </g>
          <circle cx="32" cy="32" r="5.4" fill={c.hubFill} stroke={c.hubStroke} strokeWidth="1.4" />
          <polygon points="32,27.6 35.4,32 32,36.4 28.6,32" fill={c.diamond} />
        </svg>
      );
    }

    case "sonar": {
      const c = CRAFT_COLORS.sonar;
      const mantaId = `${uid}-mantaG`;
      return (
        <svg
          ref={svgRef}
          data-thinking-slider-craft
          viewBox="0 0 64 64"
          fill="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient
              id={mantaId}
              x1="12"
              y1="22"
              x2="54"
              y2="42"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor={c.manta0} />
              <stop offset="55%" stopColor={c.manta1} />
              <stop offset="100%" stopColor={c.manta2} />
            </linearGradient>
          </defs>
          <path
            d="M 14 32 C 20 26, 28 14, 38 19 C 34 26, 42 29, 51 32 C 42 35, 34 38, 38 45 C 28 50, 20 38, 14 32 Z"
            fill={`url(#${mantaId})`}
            opacity="0.95"
          />
          <path d="M 22 32 C 29 29, 39 29.5, 48 32 C 39 34.5, 29 35, 22 32 Z" fill={c.spine} />
          <circle cx="43" cy="32" r="2.2" fill={c.eye} />
          <circle cx="51" cy="32" r="2.1" fill={c.nose} />
        </svg>
      );
    }

    case "sakura": {
      const c = CRAFT_COLORS.sakura;
      const petalId = `${uid}-petalH`;
      return (
        <svg
          ref={svgRef}
          data-thinking-slider-craft
          viewBox="0 0 64 64"
          fill="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient
              id={petalId}
              x1="16"
              y1="16"
              x2="48"
              y2="48"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor={c.petal0} />
              <stop offset="55%" stopColor={c.petal1} />
              <stop offset="100%" stopColor={c.petal2} />
            </linearGradient>
          </defs>
          <g data-thinking-slider-craft-part="blossom">
            <path
              d="M32 13 C36 19, 37 25, 32 30 C27 25, 28 19, 32 13 Z"
              fill={`url(#${petalId})`}
            />
            <path
              d="M50 26 C44 29, 38 32, 34 31 C36 25, 43 23, 50 26 Z"
              fill={`url(#${petalId})`}
            />
            <path
              d="M43 47 C38 43, 34 38, 33 33 C39 34, 44 40, 43 47 Z"
              fill={`url(#${petalId})`}
            />
            <path
              d="M21 47 C20 40, 25 34, 31 33 C30 38, 26 43, 21 47 Z"
              fill={`url(#${petalId})`}
            />
            <path
              d="M14 26 C21 23, 28 25, 30 31 C26 32, 20 29, 14 26 Z"
              fill={`url(#${petalId})`}
            />
          </g>
          <circle
            cx="32"
            cy="32"
            r="4.2"
            fill={c.centerFill}
            stroke={c.centerStroke}
            strokeWidth="1.2"
          />
        </svg>
      );
    }
  }
}
