import {
  AuthOrchestrationOperateScope,
  CUSTOM_EDITOR_ID,
  EDITORS,
  EditorId,
  EnvironmentAuthorizationError,
  EnvironmentId,
} from "@t3tools/contracts";
import {
  mapAtomCommandResult,
  type AtomCommandFailure,
  type AtomCommandResult,
} from "@t3tools/client-runtime/state/runtime";
import { parseFileUrlHref, splitFilePathPosition } from "@t3tools/shared/fileLinks";
import { safeDecodeURIComponent } from "@t3tools/shared/markdownLinks";
import * as Cause from "effect/Cause";
import * as Schema from "effect/Schema";
import { AsyncResult } from "effect/reactivity";
import { msg } from "gt-react";
import {
  fileExtensionCandidates,
  normalizeCustomEditorPath,
  readFileFormatEditorRules,
  resolveFormatEditorForPath,
  useFileFormatEditorRules,
  type FileFormatEditorRule,
  type ResolvedFormatEditor,
} from "./editorFormatRules";
import { getLocalStorageItem, setLocalStorageItem, useLocalStorage } from "./hooks/useLocalStorage";
import { m } from "./i18n/messages";
import { shellEnvironment } from "./state/shell";
import { useAtomCommand } from "./state/use-atom-command";
import { readEnvironmentScope } from "./state/session";

const LAST_EDITOR_KEY = "t3code:last-editor";
const CUSTOM_EDITOR_PATH_KEY = "t3code:custom-editor-path";

export {
  normalizeCustomEditorPath,
  readFileFormatEditorRules,
  resolveFormatEditorForPath,
  useFileFormatEditorRules,
  type FileFormatEditorRule,
  type ResolvedFormatEditor,
};

export function useCustomEditorPath() {
  const [storedPath, setStoredPath] = useLocalStorage(CUSTOM_EDITOR_PATH_KEY, "", Schema.String);
  const customEditorPath = normalizeCustomEditorPath(storedPath);
  const setCustomEditorPath = (next: string | null) => {
    setStoredPath(normalizeCustomEditorPath(next) ?? "");
  };
  return [customEditorPath, setCustomEditorPath] as const;
}

export function readCustomEditorPath(): string | null {
  try {
    return normalizeCustomEditorPath(getLocalStorageItem(CUSTOM_EDITOR_PATH_KEY, Schema.String));
  } catch (error) {
    console.warn("Could not read the custom editor path.", error);
    return null;
  }
}

export function includeCustomEditor(
  availableEditors: ReadonlyArray<EditorId>,
  customEditorPath: string | null,
): ReadonlyArray<EditorId> {
  if (customEditorPath === null || availableEditors.includes(CUSTOM_EDITOR_ID)) {
    return availableEditors;
  }
  return [...availableEditors, CUSTOM_EDITOR_ID];
}

export function canPickCustomEditorApplication(
  serverPlatformOs: string | undefined,
  clientPlatform: string,
): boolean {
  return (
    typeof window !== "undefined" &&
    window.desktopBridge?.pickApplication !== undefined &&
    !(/^win(dows)?/i.test(clientPlatform) && serverPlatformOs === "linux")
  );
}

export class PreferredEditorEnvironmentRequiredError extends Schema.TaggedError<PreferredEditorEnvironmentRequiredError>()(
  "PreferredEditorEnvironmentRequiredError",
  {
    targetPath: Schema.String,
  },
) {
  override get message(): string {
    return m(
      msg("Cannot open {targetPath} because no environment is selected.", {
        targetPath: this.targetPath,
      }),
    );
  }
}

export class PreferredEditorUnavailableError extends Schema.TaggedError<PreferredEditorUnavailableError>()(
  "PreferredEditorUnavailableError",
  {
    environmentId: EnvironmentId,
    targetPath: Schema.String,
    availableEditorIds: Schema.Array(EditorId),
  },
) {
  override get message(): string {
    return m(
      msg("No available editor can open {targetPath} in environment {environmentId}.", {
        targetPath: this.targetPath,
        environmentId: this.environmentId,
      }),
    );
  }
}

export function usePreferredEditor(
  availableEditors: ReadonlyArray<EditorId>,
  options?: { readonly allowCustom?: boolean },
) {
  const [lastEditor, setLastEditor] = useLocalStorage(LAST_EDITOR_KEY, null, EditorId);
  const [customEditorPath] = useCustomEditorPath();
  const hasCustom = (options?.allowCustom ?? true) && customEditorPath !== null;

  const effectiveEditor =
    lastEditor === CUSTOM_EDITOR_ID && hasCustom
      ? CUSTOM_EDITOR_ID
      : lastEditor && lastEditor !== CUSTOM_EDITOR_ID && availableEditors.includes(lastEditor)
        ? lastEditor
        : (EDITORS.find((editor) => availableEditors.includes(editor.id))?.id ??
          (hasCustom ? CUSTOM_EDITOR_ID : null));

  return [effectiveEditor, setLastEditor] as const;
}

function resolveAndPersistPreferredEditor(
  availableEditors: readonly EditorId[],
  targetPath: string,
  applyFormatRules: boolean,
): { readonly editor: EditorId; readonly customAppPath?: string } | null {
  if (applyFormatRules && fileExtensionCandidates(targetPath).length > 0) {
    const matched = resolveFormatEditorForPath(
      targetPath,
      availableEditors,
      readFileFormatEditorRules(),
      { allowCustom: true },
    );
    if (matched) {
      return {
        editor: matched.editor,
        ...(matched.customAppPath === undefined ? {} : { customAppPath: matched.customAppPath }),
      };
    }
  }
  const availableEditorIds = new Set(availableEditors);
  let stored: EditorId | null = null;
  try {
    stored = getLocalStorageItem(LAST_EDITOR_KEY, EditorId);
  } catch (error) {
    console.warn("Could not read the preferred editor.", error);
  }
  if (stored === CUSTOM_EDITOR_ID) {
    const customAppPath = readCustomEditorPath();
    if (customAppPath !== null) {
      return { editor: CUSTOM_EDITOR_ID, customAppPath };
    }
  } else if (stored && availableEditorIds.has(stored)) {
    return { editor: stored };
  }
  const editor = EDITORS.find((candidate) => availableEditorIds.has(candidate.id))?.id ?? null;
  if (editor) {
    try {
      setLocalStorageItem(LAST_EDITOR_KEY, editor, EditorId);
    } catch (error) {
      console.warn("Could not save the preferred editor.", error);
    }
    return { editor };
  }
  const customAppPath = readCustomEditorPath();
  if (customAppPath !== null) {
    try {
      setLocalStorageItem(LAST_EDITOR_KEY, CUSTOM_EDITOR_ID, EditorId);
    } catch (error) {
      console.warn("Could not save the preferred editor.", error);
    }
    return { editor: CUSTOM_EDITOR_ID, customAppPath };
  }
  return null;
}

export function useOpenInPreferredEditor(
  environmentId: EnvironmentId | null,
  availableEditors: readonly EditorId[],
  projectRoot?: string,
) {
  const openInEditor = useAtomCommand(shellEnvironment.openInEditor, {
    reportFailure: false,
  });
  type OpenInEditorError = AtomCommandFailure<Awaited<ReturnType<typeof openInEditor>>>;

  return async (
    targetPath: string,
    options?: { readonly applyFormatRules?: boolean },
  ): Promise<
    AtomCommandResult<
      EditorId,
      | OpenInEditorError
      | PreferredEditorEnvironmentRequiredError
      | PreferredEditorUnavailableError
      | EnvironmentAuthorizationError
    >
  > => {
    if (environmentId === null) {
      return AsyncResult.failure(
        Cause.fail(
          new PreferredEditorEnvironmentRequiredError({
            targetPath,
          }),
        ),
      );
    }
    if (!readEnvironmentScope(environmentId, AuthOrchestrationOperateScope)) {
      return AsyncResult.failure(
        Cause.fail(
          new EnvironmentAuthorizationError({
            requiredScope: AuthOrchestrationOperateScope,
            message: m(msg("This connection cannot open an editor on this environment.")),
          }),
        ),
      );
    }
    const resolved = resolveAndPersistPreferredEditor(
      availableEditors,
      targetPath,
      options?.applyFormatRules ?? true,
    );
    if (!resolved) {
      return AsyncResult.failure(
        Cause.fail(
          new PreferredEditorUnavailableError({
            environmentId,
            targetPath,
            availableEditorIds: availableEditors,
          }),
        ),
      );
    }
    const uri = /^file:\/\//iu.test(targetPath) ? parseFileUrlHref(targetPath) : null;
    const { line, column } = uri ? splitFilePathPosition("", uri.hash) : {};
    const result = await openInEditor({
      environmentId,
      input: {
        cwd: uri ? safeDecodeURIComponent(uri.path) : targetPath,
        ...(uri ? { position: { line, column } } : {}),
        editor: resolved.editor,
        ...(resolved.customAppPath === undefined ? {} : { customAppPath: resolved.customAppPath }),
        ...(projectRoot ? { projectRoot } : {}),
      },
    });
    return mapAtomCommandResult(result, () => resolved.editor);
  };
}
