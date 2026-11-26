import {
  ProviderDriverKind,
  ProviderInstanceId,
  type ProviderOptionSelection,
  type ServerProviderModel,
} from "@t3tools/contracts";
import { ThinkingSliderStyle } from "@t3tools/contracts/settings";
import { createModelCapabilities } from "@t3tools/shared/model";
import { useState } from "react";
import { expect, it } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import { render } from "../../../test/render";
import {
  ComposerModelOptions,
  ComposerPickerFooter,
  describeComposerEffort,
} from "./ComposerModelEffort";
import { ThinkingSlider, ThinkingSliderPreview } from "./ThinkingSlider";
import type { TraitsSelectionInput } from "./TraitsPicker";

// Shaped like Devin over ACP: its session mode comes first, and its reasoning id is its own.
const models: ReadonlyArray<ServerProviderModel> = [
  {
    slug: "fusion",
    name: "Fusion (Claude Opus 5.5 Medium + SWE-2 High)",
    isCustom: false,
    capabilities: createModelCapabilities({
      optionDescriptors: [
        {
          id: "mode",
          label: "Session Mode",
          type: "select",
          currentValue: "bypass",
          options: [
            { id: "code", label: "Code" },
            { id: "plan", label: "Plan" },
            { id: "bypass", label: "Bypass Permissions" },
          ],
        },
        {
          id: "thought_level",
          label: "Thinking",
          type: "select",
          role: "reasoning",
          currentValue: "medium",
          options: [
            { id: "low", label: "Low" },
            { id: "medium", label: "Medium" },
            { id: "high", label: "High" },
          ],
        },
        {
          id: "speed",
          label: "Speed",
          type: "select",
          currentValue: "standard",
          options: [
            { id: "standard", label: "Standard" },
            { id: "fast", label: "Fast" },
          ],
        },
        { id: "auto_approve", label: "Auto-approve tools", type: "boolean", currentValue: false },
      ],
    }),
  },
  {
    slug: "hydrogen",
    name: "Gemini 4 Hydrogen",
    isCustom: false,
    capabilities: createModelCapabilities({
      optionDescriptors: [
        {
          id: "thought_level",
          label: "Thinking",
          type: "select",
          role: "reasoning",
          currentValue: "extra",
          options: [
            { id: "low", label: "Low" },
            { id: "medium", label: "Medium" },
            { id: "high", label: "High" },
            { id: "extra", label: "Extra" },
          ],
        },
      ],
    }),
  },
];

function traitsInput(
  model: string,
  modelOptions: ReadonlyArray<ProviderOptionSelection>,
  onModelOptionsChange: (next: ReadonlyArray<ProviderOptionSelection> | undefined) => void,
): TraitsSelectionInput {
  return {
    provider: ProviderDriverKind.make("acpRegistry"),
    instanceId: ProviderInstanceId.make("devin"),
    models,
    model,
    modelOptions,
    onModelOptionsChange,
  };
}

function ModelControls() {
  const [model, setModel] = useState("fusion");
  const [options, setOptions] = useState<ReadonlyArray<ProviderOptionSelection>>([]);
  const traits = traitsInput(model, options, (next) => setOptions(next ?? []));
  return (
    <>
      <ComposerPickerFooter
        traits={traits}
        thinkingSliderStyle="starship"
        runtimeMode="full-access"
        runtimeModeOptions={[]}
        onRuntimeModeChange={() => {}}
      />
      <ComposerModelOptions traits={traits} />
      <p role="status">{describeComposerEffort(traits, "sm").suffix}</p>
      <button
        type="button"
        onClick={() => {
          setModel("hydrogen");
          setOptions([]);
        }}
      >
        Select Hydrogen
      </button>
    </>
  );
}

it("uses the selected model's levels and keeps its other options separate", async () => {
  await using screen = await render(<ModelControls />, { router: false }); // no routes involved
  const status = screen.getByRole("status");
  expect(status.element().querySelector("[data-composer-effort-glyph]")).toBeNull();
  await expect.element(status).toHaveTextContent("Medium");

  const slider = screen.getByRole("slider", { name: "Thinking" });
  await expect.element(slider).toHaveAttribute("aria-valuemax", "2");
  await expect.element(slider).toHaveAttribute("aria-valuetext", "Medium");

  await userEvent.tab();
  await expect.element(slider).toHaveFocus();
  await userEvent.keyboard("{ArrowRight}");
  await expect.element(slider).toHaveAttribute("aria-valuetext", "High");
  await screen.getByRole("button", { name: "Low", exact: true }).click();
  await expect.element(slider).toHaveAttribute("aria-valuetext", "Low");

  await screen.getByRole("button", { name: "Session Mode: Bypass Permissions" }).click();
  await userEvent.keyboard("{Escape}");
  await userEvent.keyboard("{ArrowDown}");
  const speed = screen.getByRole("button", { name: "Speed: Standard" });
  await expect.element(speed).toHaveFocus();
  await expect.element(page.getByRole("menuitemradio")).not.toBeInTheDocument();
  await userEvent.keyboard("{ArrowRight}");
  await expect.element(page.getByRole("menuitemradio", { name: "Standard" })).toHaveFocus();
  await userEvent.keyboard("{ArrowLeft}");
  await expect.element(page.getByRole("menuitemradio")).not.toBeInTheDocument();
  await expect.element(speed).toHaveFocus();

  await userEvent.click(screen.getByText("Auto-approve tools"));
  await expect
    .element(screen.getByRole("switch", { name: "Auto-approve tools" }))
    .toHaveAttribute("aria-checked", "true");

  await userEvent.click(screen.getByRole("button", { name: "Session Mode: Bypass Permissions" }));
  await userEvent.click(page.getByRole("menuitemradio", { name: "Plan" }));
  await expect
    .element(screen.getByRole("button", { name: "Session Mode: Plan" }))
    .toBeInTheDocument();
  await expect.element(page.getByRole("menuitemradio")).not.toBeInTheDocument();
  await screen.getByRole("button", { name: "Select Hydrogen" }).click();
  await expect.element(slider).toHaveAttribute("aria-valuemax", "3");
  await expect.element(slider).toHaveAttribute("aria-valuetext", "Extra");
  await expect.element(screen.getByRole("button", { name: "Max" })).not.toBeInTheDocument();
  await slider.click({ position: { x: 2, y: 10 } });
  await expect.element(slider).toHaveAttribute("aria-valuetext", "Low");
});

function StyledSliderHarness() {
  const [styleIndex, setStyleIndex] = useState(0);
  const [selectedIndex, setSelectedIndex] = useState(2);
  const style = ThinkingSliderStyle.literals[styleIndex]!;
  const choices = [
    { id: "low", label: "Low" },
    { id: "medium", label: "Medium" },
    { id: "high", label: "High" },
    { id: "xhigh", label: "Extra High" },
    { id: "max", label: "Max" },
  ];
  return (
    <div style={{ width: 428 }}>
      <ThinkingSlider
        style={style}
        size="compact"
        label="Thinking"
        choices={choices}
        selectedIndex={selectedIndex}
        valueLabel={choices[selectedIndex]!.label}
        disabled={false}
        onSelect={setSelectedIndex}
      />
      <button
        type="button"
        onClick={() =>
          setStyleIndex((current) => (current + 1) % ThinkingSliderStyle.literals.length)
        }
      >
        Next Style
      </button>
      <ThinkingSliderPreview key={style} style={style} />
    </div>
  );
}

it("renders all 8 themes with canvas, craft svg, pill, and supports drag and keyboard", async () => {
  await using screen = await render(<StyledSliderHarness />, { router: false });

  for (const expectedStyle of ThinkingSliderStyle.literals) {
    const card = screen.container.querySelector<HTMLElement>(
      `[data-thinking-slider-card][data-thinking-slider-size="compact"]`,
    );
    expect(card?.dataset.thinkingSliderStyle).toBe(expectedStyle);
    expect(card?.querySelector("canvas[data-thinking-slider-canvas]")).not.toBeNull();
    expect(card?.querySelector("svg[data-thinking-slider-craft]")).not.toBeNull();
    expect(card?.querySelector("[data-thinking-slider-pill]")).not.toBeNull();
    expect(card?.querySelectorAll("[data-thinking-slider-stop]").length).toBe(5);
    expect(card?.querySelector("[data-thinking-slider-header]")).toBeNull();
    expect(card?.querySelector("[data-thinking-slider-sub]")).toBeNull();
    expect(card?.querySelector("[data-thinking-slider-badge]")).toBeNull();
    expect(card?.querySelector("[data-thinking-slider-mission]")).toBeNull();
    expect(card?.querySelector("[data-thinking-slider-gear]")).toBeNull();
    await screen.getByRole("button", { name: "Next Style" }).click();
  }

  const compactSlider = screen.getByRole("slider", { name: "Thinking" });
  const trackEl = compactSlider.element();
  const rect = trackEl.getBoundingClientRect();

  // Keyboard Home / End / number shortcut
  trackEl.focus();
  await userEvent.keyboard("{End}");
  await expect.element(compactSlider).toHaveAttribute("aria-valuetext", "Max");
  await userEvent.keyboard("{Home}");
  await expect.element(compactSlider).toHaveAttribute("aria-valuetext", "Low");
  await userEvent.keyboard("4");
  await expect.element(compactSlider).toHaveAttribute("aria-valuetext", "Extra High");

  // Pointer drag across the track commits the nearest stop on release
  trackEl.dispatchEvent(
    new PointerEvent("pointerdown", {
      bubbles: true,
      button: 0,
      pointerId: 1,
      pointerType: "mouse",
      clientX: rect.left + rect.width * 0.75,
      clientY: rect.top + rect.height / 2,
    }),
  );
  trackEl.dispatchEvent(
    new PointerEvent("pointermove", {
      bubbles: true,
      pointerId: 1,
      pointerType: "mouse",
      clientX: rect.left + rect.width * 0.25,
      clientY: rect.top + rect.height / 2,
    }),
  );
  trackEl.dispatchEvent(
    new PointerEvent("pointerup", {
      bubbles: true,
      button: 0,
      pointerId: 1,
      pointerType: "mouse",
      clientX: rect.left + rect.width * 0.25,
      clientY: rect.top + rect.height / 2,
    }),
  );
  await expect.element(compactSlider).toHaveAttribute("aria-valuetext", "Medium");

  // Default-size preview in Settings also tracks selections interactively
  const previewSlider = screen.getByRole("slider", { name: "Thinking slider preview" });
  await expect.element(previewSlider).toHaveAttribute("aria-valuetext", "Max");
  previewSlider.element().focus();
  await userEvent.keyboard("2");
  await expect.element(previewSlider).toHaveAttribute("aria-valuetext", "Medium");

  const codexModels: ReadonlyArray<ServerProviderModel> = [
    {
      slug: "gpt-6",
      name: "GPT-6",
      isCustom: false,
      capabilities: createModelCapabilities({
        optionDescriptors: [
          {
            id: "cyberAccessProgram",
            label: "Cyber Access",
            type: "select",
            currentValue: "standard",
            options: [
              { id: "standard", label: "Standard", isDefault: true },
              { id: "daybreakBlue", label: "Daybreak Blue" },
            ],
          },
        ],
      }),
    },
  ];
  const hiddenOnlyTraits = {
    provider: ProviderDriverKind.make("codex"),
    instanceId: ProviderInstanceId.make("codex"),
    models: codexModels,
    model: "gpt-6",
    modelOptions: [],
    onModelOptionsChange: () => {},
  };
  expect(describeComposerEffort(hiddenOnlyTraits, "sm")).toEqual({ suffix: null, detail: null });
  await using hiddenScreen = await render(<ComposerModelOptions traits={hiddenOnlyTraits} />, {
    router: false, // unit harness without router
  });
  await expect.element(hiddenScreen.getByText("Cyber Access")).not.toBeInTheDocument();
  await expect.element(hiddenScreen.getByText("Options")).not.toBeInTheDocument();
});
