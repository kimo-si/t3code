import {
  AuthOrchestrationOperateScope,
  EnvironmentAuthorizationError,
  EnvironmentId,
} from "@t3tools/contracts";
import * as Cause from "effect/Cause";
import { AsyncResult } from "effect/reactivity";
import { assert, beforeEach, expect, it, vi } from "vite-plus/test";

const state = vi.hoisted(() => ({
  allowed: new Set<string>(),
  run: vi.fn(),
  getPreference: vi.fn(),
  setPreference: vi.fn(),
}));

vi.mock("react", () => ({ useCallback: (callback: unknown) => callback }));
vi.mock("./state/shell", () => ({ shellEnvironment: { openInEditor: "openInEditor" } }));
vi.mock("./state/use-atom-command", () => ({ useAtomCommand: () => state.run }));
vi.mock("./state/session", () => ({
  readEnvironmentScope: (environmentId: string, scope: string) =>
    scope === AuthOrchestrationOperateScope && state.allowed.has(environmentId),
}));
vi.mock("./hooks/useLocalStorage", () => ({
  getLocalStorageItem: state.getPreference,
  setLocalStorageItem: state.setPreference,
  useLocalStorage: vi.fn(),
}));

import { useOpenInPreferredEditor } from "./editorPreferences";

const primary = EnvironmentId.make("primary");
const secondary = EnvironmentId.make("secondary");

beforeEach(() => {
  state.allowed.clear();
  state.run.mockReset().mockResolvedValue(AsyncResult.success(undefined));
  state.getPreference.mockReset().mockReturnValue(null);
  state.setPreference.mockReset();
});

it("does not use another environment's grant or change preferences when denied", async () => {
  state.allowed.add(primary);
  const open = useOpenInPreferredEditor(secondary, ["vscode"]);
  const result = await open("/work/readme.md");
  assert(result._tag === "Failure");
  const error = Cause.squash(result.cause);
  expect(error).toBeInstanceOf(EnvironmentAuthorizationError);
  expect(error).toMatchObject({ requiredScope: AuthOrchestrationOperateScope });
  expect(state.run).not.toHaveBeenCalled();
  expect(state.getPreference).not.toHaveBeenCalled();
  expect(state.setPreference).not.toHaveBeenCalled();
});

it("checks revocation and regrant when a retained editor callback is invoked", async () => {
  state.allowed.add(secondary);
  const open = useOpenInPreferredEditor(secondary, ["vscode"]);
  state.allowed.delete(secondary);
  expect((await open("/work/readme.md:5"))._tag).toBe("Failure");
  expect(state.run).not.toHaveBeenCalled();

  state.allowed.add(secondary);
  expect(await open("/work/readme.md:5")).toMatchObject({ _tag: "Success", value: "vscode" });
  expect(state.run).toHaveBeenCalledExactlyOnceWith({
    environmentId: secondary,
    input: { cwd: "/work/readme.md:5", editor: "vscode" },
  });
  expect(state.setPreference).toHaveBeenCalledTimes(1);
});

it.each(["read", "write"] as const)(
  "opens an available editor when its preference %s fails",
  async (operation) => {
    state.allowed.add(secondary);
    const preference = operation === "read" ? state.getPreference : state.setPreference;
    preference.mockImplementationOnce(() => {
      throw new Error("Preference storage unavailable");
    });
    using _warnings = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const open = useOpenInPreferredEditor(secondary, ["vscode"]);
    await expect(open("/work/readme.md:5")).resolves.toMatchObject({
      _tag: "Success",
      value: "vscode",
    });
    expect(state.run).toHaveBeenCalledExactlyOnceWith({
      environmentId: secondary,
      input: { cwd: "/work/readme.md:5", editor: "vscode" },
    });
  },
);

it.each([
  ["file:///work/read%20me.md", "/work/read me.md", {}],
  [
    "file://foreign/share/read%20me.md:12#L5",
    String.raw`\\foreign\share\read me.md:12`,
    { line: 5 },
  ],
  ["file:///work/report.txt:12", "/work/report.txt:12", {}],
  ["file:///work/report.txt:12#L5C3", "/work/report.txt:12", { line: 5, column: 3 }],
])(
  "sends a plain exact path for %s to compatible and older servers",
  async (uri, cwd, position) => {
    state.allowed.add(secondary);
    const open = useOpenInPreferredEditor(secondary, ["vscode"]);
    await open(uri);
    expect(state.run).toHaveBeenCalledExactlyOnceWith({
      environmentId: secondary,
      input: { cwd, position, editor: "vscode" },
    });
  },
);

it("opens with customAppPath when custom editor is preferred and configured", async () => {
  state.allowed.add(secondary);
  state.getPreference.mockImplementation((key: string) =>
    key === "t3code:last-editor" ? "custom" : "/Applications/Windsurf.app",
  );
  const open = useOpenInPreferredEditor(secondary, ["vscode"]);
  await expect(open("/work/readme.md")).resolves.toMatchObject({
    _tag: "Success",
    value: "custom",
  });
  expect(state.run).toHaveBeenCalledExactlyOnceWith({
    environmentId: secondary,
    input: {
      cwd: "/work/readme.md",
      editor: "custom",
      customAppPath: "/Applications/Windsurf.app",
    },
  });
});

it("falls back to custom editor when no built-in editors are available", async () => {
  state.allowed.add(secondary);
  state.getPreference.mockImplementation((key: string) =>
    key === "t3code:last-editor" ? null : "/usr/bin/subl",
  );
  const open = useOpenInPreferredEditor(secondary, []);
  await expect(open("/work/readme.md")).resolves.toMatchObject({
    _tag: "Success",
    value: "custom",
  });
  expect(state.run).toHaveBeenCalledExactlyOnceWith({
    environmentId: secondary,
    input: {
      cwd: "/work/readme.md",
      editor: "custom",
      customAppPath: "/usr/bin/subl",
    },
  });
  expect(state.setPreference).toHaveBeenCalledTimes(1);
});

it("falls back to a built-in editor when custom is preferred but its path is empty", async () => {
  state.allowed.add(secondary);
  state.getPreference.mockImplementation((key: string) =>
    key === "t3code:last-editor" ? "custom" : key === "t3code:custom-editor-path" ? "   " : null,
  );
  const open = useOpenInPreferredEditor(secondary, ["vscode"]);
  await expect(open("/work/readme.md")).resolves.toMatchObject({
    _tag: "Success",
    value: "vscode",
  });
  expect(state.run).toHaveBeenCalledExactlyOnceWith({
    environmentId: secondary,
    input: {
      cwd: "/work/readme.md",
      editor: "vscode",
    },
  });
  expect(state.setPreference).toHaveBeenCalledTimes(1);
});

it("uses matching file format rules without overwriting global default editor", async () => {
  state.allowed.add(secondary);
  state.getPreference.mockImplementation((key: string) => {
    if (key === "t3code:last-editor") return "cursor";
    if (key === "t3code:editor-format-rules") {
      return [
        {
          id: "preset:python",
          category: "code",
          presetId: "python",
          extensions: ["py"],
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
        {
          id: "custom:rust",
          category: "code",
          extensions: ["rs"],
          editor: "zed",
        },
      ];
    }
    return null;
  });
  const open = useOpenInPreferredEditor(secondary, ["cursor", "pycharm", "file-manager"]);

  await expect(open("/work/app.py:12")).resolves.toMatchObject({
    _tag: "Success",
    value: "pycharm",
  });
  expect(state.run).toHaveBeenLastCalledWith({
    environmentId: secondary,
    input: { cwd: "/work/app.py:12", editor: "pycharm" },
  });
  expect(state.setPreference).not.toHaveBeenCalled();

  await expect(open("/work/spec.pdf")).resolves.toMatchObject({
    _tag: "Success",
    value: "custom",
  });
  expect(state.run).toHaveBeenLastCalledWith({
    environmentId: secondary,
    input: {
      cwd: "/work/spec.pdf",
      editor: "custom",
      customAppPath: "/Applications/PDF Expert.app",
    },
  });

  // Bypassing format rules (e.g., folder targets) uses the global default.
  await expect(open("/work/app.py", { applyFormatRules: false })).resolves.toMatchObject({
    _tag: "Success",
    value: "cursor",
  });

  // Falls back to global default when the matched rule's editor is unavailable.
  await expect(open("/work/main.rs")).resolves.toMatchObject({
    _tag: "Success",
    value: "cursor",
  });
});
