import { EnvironmentId, type EditorId } from "@t3tools/contracts";
import { describe, expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import { render } from "../../../test/render";
import type { RemoteOpenState } from "../../remoteOpen";

const environmentId = EnvironmentId.make("primary");

const state = vi.hoisted(() => ({
  availableEditors: ["cursor", "vscode"] as readonly EditorId[],
  serverOs: "darwin",
  remote: { mode: "local-exec" } as RemoteOpenState,
  remoteEditors: ["vscode"] as readonly EditorId[],
}));

vi.mock(import("../../state/environments"), async (original) => ({
  ...(await original()),
  usePrimaryEnvironmentId: () => environmentId,
  useEnvironment: () =>
    ({
      environmentId,
      label: "Local",
      serverConfig: {
        availableEditors: state.availableEditors,
        environment: { platform: { os: state.serverOs } },
      },
    }) as never,
}));

vi.mock(import("../../remoteOpen"), async (original) => ({
  ...(await original()),
  useRemoteOpenState: () => state.remote,
  useRemoteCapableEditors: () => state.remoteEditors,
}));

vi.mock(import("../../state/session"), async (original) => ({
  ...(await original()),
  useEnvironmentScope: () => true,
}));

import { DefaultEditorSettingsRow } from "./DefaultEditorSettingsRow";

async function setup(options?: {
  readonly desktopBridge?: typeof window.desktopBridge | undefined;
  readonly remote?: RemoteOpenState;
  readonly remoteEditors?: readonly EditorId[];
  readonly beforeRender?: () => void;
}) {
  const originalBridge = window.desktopBridge;
  window.localStorage.clear();
  state.availableEditors = ["cursor", "vscode"];
  state.serverOs = "darwin";
  state.remote = options?.remote ?? { mode: "local-exec" };
  state.remoteEditors = options?.remoteEditors ?? ["vscode"];
  if (options && "desktopBridge" in options) {
    if (options.desktopBridge) {
      window.desktopBridge = options.desktopBridge;
    } else {
      delete window.desktopBridge;
    }
  }
  options?.beforeRender?.();

  await using stack = new AsyncDisposableStack();
  stack.use({
    [Symbol.dispose]: () => {
      if (originalBridge) {
        window.desktopBridge = originalBridge;
      } else {
        delete window.desktopBridge;
      }
      window.localStorage.clear();
    },
  });
  const screen = stack.use(await render(<DefaultEditorSettingsRow />));
  const environment = stack.move();
  return {
    screen,
    [Symbol.asyncDispose]: () => environment.disposeAsync(),
  };
}

describe("DefaultEditorSettingsRow", () => {
  it("picks an application with the desktop picker and preserves selection when canceled", async () => {
    const pickApplication = vi
      .fn<NonNullable<NonNullable<typeof window.desktopBridge>["pickApplication"]>>()
      .mockResolvedValueOnce("/Applications/Windsurf.app")
      .mockResolvedValueOnce(null);
    await using fixture = await setup({
      desktopBridge: {
        ...(window.desktopBridge ?? ({} as NonNullable<typeof window.desktopBridge>)),
        pickApplication,
      },
    });
    const { screen } = fixture;

    const trigger = screen.getByRole("combobox", { name: "Default editor" });
    await expect.element(trigger).toHaveTextContent("Cursor");

    await userEvent.click(trigger.element());
    await userEvent.click(page.getByRole("option", { name: "Choose application…" }).element());

    await vi.waitFor(() => {
      expect(pickApplication).toHaveBeenCalledWith(undefined);
      expect(window.localStorage.getItem("t3code:custom-editor-path")).toBe(
        JSON.stringify("/Applications/Windsurf.app"),
      );
      expect(window.localStorage.getItem("t3code:last-editor")).toBe(JSON.stringify("custom"));
    });

    await expect.element(trigger).toHaveTextContent("Windsurf");
    const pathInput = screen.getByRole("textbox", { name: "Custom application path" });
    await expect.element(pathInput).toHaveValue("/Applications/Windsurf.app");

    // Canceling the dialog leaves the previous custom selection intact.
    await userEvent.click(trigger.element());
    await userEvent.click(page.getByRole("option", { name: "Choose application…" }).element());
    await vi.waitFor(() => {
      expect(pickApplication).toHaveBeenCalledTimes(2);
    });
    expect(window.localStorage.getItem("t3code:custom-editor-path")).toBe(
      JSON.stringify("/Applications/Windsurf.app"),
    );
    await expect.element(trigger).toHaveTextContent("Windsurf");
  });

  it("supports entering a manual application path in web mode and clearing it", async () => {
    await using fixture = await setup({ desktopBridge: undefined });
    const { screen } = fixture;
    const trigger = screen.getByRole("combobox", { name: "Default editor" });

    await userEvent.click(trigger.element());
    await userEvent.click(page.getByRole("option", { name: "Custom application…" }).element());

    const pathInput = screen.getByRole("textbox", { name: "Custom application path" });
    await expect.element(pathInput).toBeVisible();

    await userEvent.fill(pathInput.element(), "/usr/bin/subl");
    await userEvent.keyboard("{Enter}");

    await vi.waitFor(() => {
      expect(window.localStorage.getItem("t3code:custom-editor-path")).toBe(
        JSON.stringify("/usr/bin/subl"),
      );
      expect(window.localStorage.getItem("t3code:last-editor")).toBe(JSON.stringify("custom"));
    });
    await expect.element(trigger).toHaveTextContent("subl");

    const clearButton = screen.getByRole("button", { name: "Clear custom application" });
    await userEvent.click(clearButton.element());

    await vi.waitFor(() => {
      expect(window.localStorage.getItem("t3code:custom-editor-path")).toBe(JSON.stringify(""));
    });
    await expect.element(trigger).toHaveTextContent("Cursor");
    await expect
      .element(page.getByRole("textbox", { name: "Custom application path" }))
      .not.toBeInTheDocument();
  });

  it("hides custom applications in remote-links mode", async () => {
    await using fixture = await setup({
      remote: { mode: "remote-links", host: { kind: "ssh-alias", host: "sol" } },
      remoteEditors: ["vscode"],
      beforeRender: () => {
        window.localStorage.setItem(
          "t3code:custom-editor-path",
          JSON.stringify("/Applications/Windsurf.app"),
        );
        window.localStorage.setItem("t3code:last-editor", JSON.stringify("custom"));
      },
    });
    const { screen } = fixture;
    const trigger = screen.getByRole("combobox", { name: "Default editor" });
    await expect.element(trigger).toHaveTextContent("VS Code");
    await expect
      .element(page.getByRole("textbox", { name: "Custom application path" }))
      .not.toBeInTheDocument();

    await userEvent.click(trigger.element());
    await expect.element(page.getByRole("option", { name: "VS Code" })).toBeVisible();
    await expect.element(page.getByRole("option", { name: "Windsurf" })).not.toBeInTheDocument();
    await expect
      .element(page.getByRole("option", { name: "Choose application…" }))
      .not.toBeInTheDocument();
  });
});
