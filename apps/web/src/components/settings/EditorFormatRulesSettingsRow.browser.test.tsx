import { EnvironmentId, type EditorId } from "@t3tools/contracts";
import { describe, expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import { render } from "../../../test/render";
import type { RemoteOpenState } from "../../remoteOpen";

const environmentId = EnvironmentId.make("primary");

const state = vi.hoisted(() => ({
  availableEditors: ["cursor", "pycharm", "vscode", "file-manager"] as readonly EditorId[],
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

import { EditorFormatRulesSettingsRow } from "./EditorFormatRulesSettingsRow";

async function setup(options?: {
  readonly desktopBridge?: typeof window.desktopBridge | undefined;
  readonly remote?: RemoteOpenState;
  readonly remoteEditors?: readonly EditorId[];
  readonly beforeRender?: () => void;
}) {
  const originalBridge = window.desktopBridge;
  window.localStorage.clear();
  state.availableEditors = ["cursor", "pycharm", "vscode", "file-manager"];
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
  const screen = stack.use(await render(<EditorFormatRulesSettingsRow />));
  const environment = stack.move();
  return {
    screen,
    [Symbol.asyncDispose]: () => environment.disposeAsync(),
  };
}

function readStoredRules(): unknown[] {
  const raw = window.localStorage.getItem("t3code:editor-format-rules");
  return raw ? (JSON.parse(raw) as unknown[]) : [];
}

describe("EditorFormatRulesSettingsRow", () => {
  it("adds programming language and document presets, supports per-rule custom apps, and persists without clobbering global default", async () => {
    const pickApplication = vi
      .fn<NonNullable<NonNullable<typeof window.desktopBridge>["pickApplication"]>>()
      .mockResolvedValueOnce("/Applications/PDF Expert.app");

    await using fixture = await setup({
      desktopBridge: {
        ...(window.desktopBridge ?? ({} as NonNullable<typeof window.desktopBridge>)),
        pickApplication,
      },
      beforeRender: () => {
        window.localStorage.setItem(
          "t3code:custom-editor-path",
          JSON.stringify("/Applications/Zed.app"),
        );
        window.localStorage.setItem("t3code:last-editor", JSON.stringify("cursor"));
      },
    });
    const { screen } = fixture;

    await userEvent.click(screen.getByRole("button", { name: "Add format" }).element());
    await userEvent.click(screen.getByRole("button", { name: "Python" }).element());

    const pythonSelect = screen.getByRole("combobox", { name: "Default app for Python" });
    await expect.element(pythonSelect).toHaveTextContent("Cursor");
    await userEvent.click(pythonSelect.element());
    await userEvent.click(page.getByRole("option", { name: "PyCharm" }).element());

    await vi.waitFor(() => {
      expect(readStoredRules()).toEqual([
        {
          id: "preset:python",
          category: "code",
          presetId: "python",
          extensions: ["py", "pyi", "pyw", "ipynb"],
          editor: "pycharm",
        },
      ]);
    });

    await userEvent.click(screen.getByRole("button", { name: /Documents/ }).element());
    await userEvent.click(screen.getByRole("button", { name: "PDF" }).element());

    const pdfSelect = screen.getByRole("combobox", { name: "Default app for PDF" });
    await expect.element(pdfSelect).toHaveTextContent("System default");
    await userEvent.click(pdfSelect.element());
    await userEvent.click(page.getByRole("option", { name: "Choose application…" }).element());

    await vi.waitFor(() => {
      expect(pickApplication).toHaveBeenCalledWith(undefined);
      expect(readStoredRules()).toEqual([
        {
          id: "preset:python",
          category: "code",
          presetId: "python",
          extensions: ["py", "pyi", "pyw", "ipynb"],
          editor: "pycharm",
        },
        {
          id: "preset:pdf",
          category: "document",
          presetId: "pdf",
          extensions: ["pdf"],
          editor: "custom",
          customAppPath: "/Applications/PDF Expert.app",
        },
      ]);
    });
    await expect.element(pdfSelect).toHaveTextContent("PDF Expert");
    expect(window.localStorage.getItem("t3code:custom-editor-path")).toBe(
      JSON.stringify("/Applications/Zed.app"),
    );
    expect(window.localStorage.getItem("t3code:last-editor")).toBe(JSON.stringify("cursor"));
  });

  it("supports adding custom file extensions, validates duplicates, removes one rule, and clears all rules", async () => {
    await using fixture = await setup({ desktopBridge: undefined });
    const { screen } = fixture;

    await userEvent.click(screen.getByRole("button", { name: "Add format" }).element());

    const extInput = screen.getByRole("textbox", { name: "File extensions" });
    const nameInput = screen.getByRole("textbox", { name: "Format name (optional)" });
    await userEvent.fill(extInput.element(), ".vue, .svelte");
    await userEvent.fill(nameInput.element(), "Frontend SFC");
    await userEvent.click(screen.getByRole("button", { name: "Add", exact: true }).element());

    await vi.waitFor(() => {
      expect(readStoredRules()).toHaveLength(1);
    });
    await expect.element(page.getByText("Frontend SFC")).toBeVisible();
    await expect.element(page.getByText(".vue, .svelte")).toBeVisible();

    // Duplicate extension set should fail inline without adding a second rule.
    await userEvent.fill(extInput.element(), "svelte; .VUE");
    await userEvent.click(screen.getByRole("button", { name: "Add", exact: true }).element());
    await expect
      .element(page.getByText("A rule for these extensions already exists."))
      .toBeVisible();
    expect(readStoredRules()).toHaveLength(1);

    // Chinese delimiter support under Documents.
    await userEvent.click(screen.getByRole("button", { name: /Documents/ }).element());
    await userEvent.fill(extInput.element(), ".tex、.pages");
    await userEvent.keyboard("{Enter}");
    await vi.waitFor(() => {
      expect(readStoredRules()).toHaveLength(2);
    });
    await expect.element(page.getByText(".tex, .pages")).toBeVisible();

    // Remove the document rule, then clear remaining rules.
    await userEvent.click(
      screen.getByRole("button", { name: "Remove .tex, .pages rule" }).element(),
    );
    await vi.waitFor(() => {
      expect(readStoredRules()).toHaveLength(1);
    });

    await userEvent.click(screen.getByRole("button", { name: "Clear all format rules" }).element());
    await vi.waitFor(() => {
      expect(readStoredRules()).toEqual([]);
    });
  });

  it("shows an unavailable fallback note for local-only rules in remote-links mode without deleting them", async () => {
    const stored = [
      {
        id: "preset:python",
        category: "code",
        presetId: "python",
        extensions: ["py"],
        editor: "custom",
        customAppPath: "/Applications/PyCharm CE.app",
      },
    ];
    await using fixture = await setup({
      desktopBridge: undefined,
      remote: { mode: "remote-links", host: { kind: "ssh-alias", host: "sol" } },
      remoteEditors: ["vscode"],
      beforeRender: () => {
        window.localStorage.setItem("t3code:editor-format-rules", JSON.stringify(stored));
      },
    });
    const { screen } = fixture;

    await expect.element(screen.getByText("Python")).toBeVisible();
    await expect
      .element(screen.getByRole("combobox", { name: "Default app for Python" }))
      .toHaveTextContent("PyCharm CE");
    await expect
      .element(screen.getByText("Unavailable on this connection. Falls back to default editor."))
      .toBeVisible();
    expect(readStoredRules()).toEqual(stored);
  });
});
