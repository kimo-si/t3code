import { EnvironmentId } from "@t3tools/contracts";
import { describe, expect, it, vi } from "vite-plus/test";

import type { FileFormatEditorRule } from "./editorFormatRules";
import { resolveFileContextMenuAbsolutePath, useFileContextMenu } from "./fileContextMenu";
import { m } from "./i18n/messages";
import type { RemoteOpenResolution } from "./remoteOpen";

const state = vi.hoisted(() => ({
  remoteOpen: { state: { mode: "local-exec" }, isResolved: true } as RemoteOpenResolution,
  customEditorPath: null as string | null,
  formatRules: [] as readonly FileFormatEditorRule[],
  openInEditor: vi.fn(async () => ({ _tag: "Success" })),
  openRemoteEditorUrl: vi.fn(async (_url: string) => true),
}));

vi.mock("@effect/atom-react", () => ({
  useAtomValue: () => ({
    availableEditors: ["cursor", "file-manager"],
    shellRevealInFileManager: true,
    shellRevealInFileManagerKind: "xdg-open",
    environment: { platform: { os: "linux" } },
  }),
}));
vi.mock("gt-react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("gt-react")>()),
  useMessages: () => m,
}));
vi.mock(import("./state/session"), async (original) => ({
  ...(await original()),
  useEnvironmentScope: () => true,
}));
vi.mock(import("./editorPreferences"), async (original) => ({
  ...(await original()),
  useCustomEditorPath: () => [state.customEditorPath, vi.fn()] as const,
  useFileFormatEditorRules: () => [state.formatRules, vi.fn()] as const,
}));
vi.mock("./editorMenuIcons", () => ({ useEditorMenuIcons: () => new Map() }));
vi.mock("./state/use-atom-command", () => ({ useAtomCommand: () => state.openInEditor }));
vi.mock(import("./remoteOpen"), async (original) => ({
  ...(await original()),
  useRemoteOpenResolution: () => state.remoteOpen,
  useRemoteCapableEditors: () => ["vscode"],
  openRemoteEditorUrl: state.openRemoteEditorUrl,
}));

const BASE_TARGET = {
  environmentId: EnvironmentId.make("environment-local"),
  filePath: "src/index.ts",
  workspaceRoot: "/workspace/project",
};

describe("resolveFileContextMenuAbsolutePath", () => {
  it("strips the repository prefix when the repo root is nested in the workspace", () => {
    expect(
      resolveFileContextMenuAbsolutePath({
        ...BASE_TARGET,
        workspaceRoot: "/workspace/project/packages/app",
        repositoryRoot: "/workspace/project",
        filePath: "packages/app/src/index.ts",
      }),
    ).toBe("/workspace/project/packages/app/src/index.ts");
  });

  it("returns null for paths outside the workspace when a repository root is set", () => {
    expect(
      resolveFileContextMenuAbsolutePath({
        ...BASE_TARGET,
        workspaceRoot: "/workspace/project/packages/app",
        repositoryRoot: "/workspace/project",
        filePath: "other/src/index.ts",
      }),
    ).toBeNull();
  });

  it("rejects absolute paths without a workspace root, matching diff path resolution", () => {
    expect(
      resolveFileContextMenuAbsolutePath({
        ...BASE_TARGET,
        workspaceRoot: undefined,
        filePath: "/absolute/src/index.ts",
      }),
    ).toBeNull();
  });
});

describe("useFileContextMenu", () => {
  it.each<[string, RemoteOpenResolution]>([
    ["remote-unavailable", { state: { mode: "remote-unavailable" }, isResolved: true }],
    ["unresolved", { state: { mode: "local-exec" }, isResolved: false }],
  ])("offers no open actions when remote open is %s", async (_mode, resolution) => {
    state.remoteOpen = resolution;
    state.openInEditor.mockClear();
    const menu = useFileContextMenu(BASE_TARGET.environmentId);

    expect(menu.buildItems(BASE_TARGET)).toEqual([]);
    await menu.activate("open", BASE_TARGET);
    await menu.activate("editor:vscode", BASE_TARGET);
    expect(state.openInEditor).not.toHaveBeenCalled();
  });

  it("opens files over SSH remote links instead of on the server host", async () => {
    state.remoteOpen = {
      state: { mode: "remote-links", host: { kind: "ssh-alias", host: "box", username: "me" } },
      isResolved: true,
    };
    state.openInEditor.mockClear();
    state.openRemoteEditorUrl.mockClear();
    const menu = useFileContextMenu(BASE_TARGET.environmentId);

    expect(menu.buildItems(BASE_TARGET)).toEqual([
      {
        id: "open-with",
        label: "Open with",
        children: [{ id: "editor:vscode", label: "VS Code" }],
      },
    ]);
    await menu.activate("open", BASE_TARGET);
    await menu.activate("editor:vscode", BASE_TARGET);
    await menu.activate("editor:vscode", { ...BASE_TARGET, filePath: "src", isDirectory: true });
    expect(state.openInEditor).not.toHaveBeenCalled();
    expect(state.openRemoteEditorUrl.mock.calls).toEqual([
      ["vscode://vscode-remote/ssh-remote+me%40box/workspace/project/src/index.ts:1:1"],
      ["vscode://vscode-remote/ssh-remote+me%40box/workspace/project/src?windowId=_blank"],
    ]);
  });

  it("opens files on the server host when remote open is local-exec", async () => {
    state.remoteOpen = { state: { mode: "local-exec" }, isResolved: true };
    state.openInEditor.mockClear();
    const menu = useFileContextMenu(BASE_TARGET.environmentId);

    expect(menu.buildItems(BASE_TARGET).map((item) => item.id)).toEqual([
      "open",
      "reveal-in-folder",
      "open-with",
    ]);
    await menu.activate("open", BASE_TARGET);
    expect(state.openInEditor).toHaveBeenCalledWith({
      environmentId: BASE_TARGET.environmentId,
      input: { cwd: "/workspace/project/src/index.ts", editor: "file-manager" },
    });
  });

  it("includes custom application in Open with only in local-exec mode", async () => {
    state.customEditorPath = "/Applications/Windsurf.app";
    state.remoteOpen = { state: { mode: "local-exec" }, isResolved: true };
    state.openInEditor.mockClear();
    const localMenu = useFileContextMenu(BASE_TARGET.environmentId);

    const openWith = localMenu.buildItems(BASE_TARGET).find((item) => item.id === "open-with");
    expect(openWith?.children).toEqual([
      { id: "editor:cursor", label: "Cursor" },
      { id: "editor:custom", label: "Windsurf" },
    ]);

    await localMenu.activate("editor:custom", BASE_TARGET);
    expect(state.openInEditor).toHaveBeenCalledWith({
      environmentId: BASE_TARGET.environmentId,
      input: {
        cwd: "/workspace/project/src/index.ts",
        editor: "custom",
        customAppPath: "/Applications/Windsurf.app",
      },
    });

    state.remoteOpen = {
      state: { mode: "remote-links", host: { kind: "ssh-alias", host: "box" } },
      isResolved: true,
    };
    const remoteMenu = useFileContextMenu(BASE_TARGET.environmentId);
    const remoteOpenWith = remoteMenu
      .buildItems(BASE_TARGET)
      .find((item) => item.id === "open-with");
    expect(remoteOpenWith?.children).toEqual([{ id: "editor:vscode", label: "VS Code" }]);
    state.customEditorPath = null;
  });

  it("uses matching file format rules for files while leaving directory Open unchanged", async () => {
    state.remoteOpen = { state: { mode: "local-exec" }, isResolved: true };
    state.formatRules = [
      {
        id: "preset:python",
        category: "code",
        presetId: "python",
        extensions: ["py"],
        editor: "cursor",
      },
      {
        id: "preset:pdf",
        category: "document",
        presetId: "pdf",
        extensions: ["pdf"],
        editor: "custom",
        customAppPath: "/Applications/PDF Expert.app",
      },
    ];
    try {
      const menu = useFileContextMenu(BASE_TARGET.environmentId);

      state.openInEditor.mockClear();
      const pyTarget = { ...BASE_TARGET, filePath: "scripts/app.py" };
      expect(menu.buildItems(pyTarget).find((item) => item.id === "open")?.label).toBe(
        "Open in Cursor",
      );
      await menu.activate("open", pyTarget);
      expect(state.openInEditor).toHaveBeenCalledExactlyOnceWith({
        environmentId: BASE_TARGET.environmentId,
        input: { cwd: "/workspace/project/scripts/app.py", editor: "cursor" },
      });

      state.openInEditor.mockClear();
      const pdfTarget = { ...BASE_TARGET, filePath: "docs/spec.pdf" };
      expect(menu.buildItems(pdfTarget).find((item) => item.id === "open")?.label).toBe(
        "Open in PDF Expert",
      );
      await menu.activate("open", pdfTarget);
      expect(state.openInEditor).toHaveBeenCalledExactlyOnceWith({
        environmentId: BASE_TARGET.environmentId,
        input: {
          cwd: "/workspace/project/docs/spec.pdf",
          editor: "custom",
          customAppPath: "/Applications/PDF Expert.app",
        },
      });

      state.openInEditor.mockClear();
      const dirTarget = { ...BASE_TARGET, filePath: "docs.py", isDirectory: true };
      expect(menu.buildItems(dirTarget).find((item) => item.id === "open")?.label).toBe("Open");
      await menu.activate("open", dirTarget);
      expect(state.openInEditor).toHaveBeenCalledExactlyOnceWith({
        environmentId: BASE_TARGET.environmentId,
        input: { cwd: "/workspace/project/docs.py", editor: "file-manager" },
      });
    } finally {
      state.formatRules = [];
    }
  });
});
