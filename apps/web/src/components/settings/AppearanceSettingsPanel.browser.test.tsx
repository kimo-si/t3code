import {
  DEFAULT_UNIFIED_SETTINGS,
  WorkingIndicatorStyle,
  type UnifiedSettings,
} from "@t3tools/contracts/settings";
import { describe, expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import { render } from "../../../test/render";
import { WORKING_LOADERS, WorkingIndicator } from "../WorkingIndicator";

const state = vi.hoisted(() => ({
  settings: null as UnifiedSettings | null,
  updateSettings: vi.fn<(patch: Partial<UnifiedSettings>) => void>(),
}));

vi.mock(import("../../env"), async (original) => ({
  ...(await original()),
  isElectron: true,
}));

vi.mock(import("./SettingsFontPreviews"), () => ({
  CodeFontPreview: () => <div />,
  PromptFontPreview: () => <div />,
  TerminalFontPreview: () => <div />,
}));

vi.mock(import("./useScopedSettings"), async (original) => ({
  ...(await original()),
  useScopedSettings: (() => state.settings ?? DEFAULT_UNIFIED_SETTINGS) as never,
  useUpdateScopedSettings: (() => state.updateSettings) as never,
}));

import { AppearanceSettingsPanel } from "./AppearanceSettingsPanel";

function setup(
  overrides: {
    readonly platform?: string;
    readonly macDockIconStyle?: UnifiedSettings["macDockIconStyle"];
    readonly workingIndicatorStyle?: UnifiedSettings["workingIndicatorStyle"];
  } = {},
) {
  const platformSpy = vi
    .spyOn(window.navigator, "platform", "get")
    .mockReturnValue(overrides.platform ?? "MacIntel");
  state.settings = {
    ...DEFAULT_UNIFIED_SETTINGS,
    macDockIconStyle: overrides.macDockIconStyle ?? DEFAULT_UNIFIED_SETTINGS.macDockIconStyle,
    workingIndicatorStyle:
      overrides.workingIndicatorStyle ?? DEFAULT_UNIFIED_SETTINGS.workingIndicatorStyle,
  };
  state.updateSettings.mockReset();
  return {
    [Symbol.dispose]: () => platformSpy.mockRestore(),
  };
}

describe("AppearanceSettingsPanel", () => {
  it("shows the Dock logo selector on macOS Electron and updates and resets macDockIconStyle", async () => {
    using _env = setup({ platform: "MacIntel", macDockIconStyle: "dark" });
    await using screen = await render(<AppearanceSettingsPanel />);

    const trigger = screen.getByRole("combobox", { name: "Dock logo" });
    await expect.element(trigger).toHaveTextContent("Black (default)");

    await userEvent.click(trigger.element());
    await userEvent.click(page.getByRole("option", { name: "Light" }).element());
    expect(state.updateSettings).toHaveBeenCalledWith({ macDockIconStyle: "light" });

    await userEvent.click(trigger.element());
    await userEvent.click(page.getByRole("option", { name: "Follow appearance" }).element());
    expect(state.updateSettings).toHaveBeenCalledWith({ macDockIconStyle: "system" });
  });

  it("renders a reset action when Dock logo differs from default", async () => {
    using _env = setup({ platform: "MacIntel", macDockIconStyle: "light" });
    await using screen = await render(<AppearanceSettingsPanel />);

    const resetButton = screen.getByRole("button", { name: "Reset Dock logo style to default" });
    await expect.element(resetButton).toBeVisible();
    await userEvent.click(resetButton.element());
    expect(state.updateSettings).toHaveBeenCalledWith({ macDockIconStyle: "dark" });
  });

  it("hides the Dock logo selector on non-macOS hosts", async () => {
    using _env = setup({ platform: "Linux x86_64" });
    await using linuxScreen = await render(<AppearanceSettingsPanel />);
    await expect
      .element(linuxScreen.getByRole("combobox", { name: "Dock logo" }))
      .not.toBeInTheDocument();
  });

  it("lets the user pick, preview, and reset the working indicator style", async () => {
    using _env = setup({ workingIndicatorStyle: "classic" });
    await using screen = await render(<AppearanceSettingsPanel />);

    const trigger = screen.getByRole("combobox", { name: "Working indicator" });
    await expect.element(trigger).toHaveTextContent("Classic (default)");
    expect(screen.container.querySelector("[data-working-indicator]")).toBeNull();

    await userEvent.click(trigger.element());
    const windToyOption = page.getByRole("option", { name: "Wind Toy" });
    await expect.element(windToyOption).toBeVisible();
    expect(
      windToyOption
        .element()
        .getAnimations({ subtree: true })
        .map((animation) => animation.playState),
    ).toEqual(["paused"]);
    await userEvent.click(windToyOption.element());
    expect(state.updateSettings).toHaveBeenCalledWith({ workingIndicatorStyle: "wind-toy" });

    state.settings = { ...state.settings!, workingIndicatorStyle: "wind-toy" };
    await screen.rerender(<AppearanceSettingsPanel />);
    const preview = screen.container.querySelector<HTMLElement>('[data-working-motion="preview"]')!;
    preview.scrollIntoView();
    await expect
      .poll(() => preview.querySelector("[data-wi-canvas]")?.getAnimations()[0]?.playState)
      .toBe("running");
    expect(preview.querySelector("svg")?.getAnimations()).toEqual([]);

    const resetButton = screen.getByRole("button", {
      name: "Reset working indicator to default",
    });
    await expect.element(resetButton).toBeVisible();
    await userEvent.click(resetButton.element());
    expect(state.updateSettings).toHaveBeenCalledWith({ workingIndicatorStyle: "classic" });
  });

  it("renders all 20 spectrum working indicator loaders at the requested size", async () => {
    const loaderStyles = WorkingIndicatorStyle.literals.filter((style) => style !== "classic");
    expect(loaderStyles).toHaveLength(20);
    await using screen = await render(
      <div>
        {loaderStyles.map((style) => (
          <WorkingIndicator key={style} style={style} size={24} />
        ))}
      </div>,
      { router: false },
    );

    for (const style of loaderStyles) {
      const node = screen.container.querySelector<HTMLElement>(
        `[data-working-indicator="${style}"]`,
      );
      expect(node).not.toBeNull();
      expect(node?.style.getPropertyValue("--wi-color")).toBe(WORKING_LOADERS[style].color);
      expect(node?.style.getPropertyValue("--wi-scale")).toBe("0.25");
      expect(node?.querySelector("[data-wi-canvas]")).not.toBeNull();
    }
  });
});
