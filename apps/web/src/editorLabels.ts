import {
  CUSTOM_EDITOR_ID,
  customEditorDisplayName,
  EDITORS,
  type EditorId,
} from "@t3tools/contracts";

import { getLocalFileManagerName } from "~/lib/utils";
import { msg } from "gt-react";

import { m, type MessageResolver } from "./i18n/messages";

const editorLabels = new Map<EditorId, string>(EDITORS.map((editor) => [editor.id, editor.label]));

export function editorLabelForPlatform(
  editorId: EditorId,
  platform: string,
  resolve: MessageResolver = m,
  customEditorPath?: string | null,
): string {
  if (editorId === CUSTOM_EDITOR_ID) {
    return (
      (customEditorPath ? customEditorDisplayName(customEditorPath) : null) ??
      resolve(msg("Custom application"))
    );
  }
  if (editorId === "file-manager") {
    return getLocalFileManagerName(platform, resolve);
  }

  return (
    editorLabels.get(editorId) ?? resolve(msg("Editor", { $context: "noun, a code editor app" }))
  );
}

export function formatRuleEditorLabel(
  editorId: EditorId,
  platform: string,
  resolve: MessageResolver = m,
  customEditorPath?: string | null,
): string {
  if (editorId === "file-manager") {
    return resolve(msg("System default"));
  }
  return editorLabelForPlatform(editorId, platform, resolve, customEditorPath);
}

export function openInEditorMenuLabel(
  editorId: EditorId | null,
  resolve: MessageResolver = m,
  customEditorPath?: string | null,
  options?: { readonly isFileFormatRule?: boolean },
): string {
  if (editorId === "file-manager" && options?.isFileFormatRule) {
    return resolve(msg("Open with system default"));
  }
  if (editorId === CUSTOM_EDITOR_ID) {
    const customName = customEditorPath ? customEditorDisplayName(customEditorPath) : null;
    return customName
      ? resolve(msg("Open in {editor}", { editor: customName }))
      : resolve(msg("Open in editor"));
  }
  return editorId === null || editorId === "file-manager"
    ? resolve(msg("Open in editor"))
    : resolve(
        msg("Open in {editor}", {
          editor:
            editorLabels.get(editorId) ??
            resolve(msg("Editor", { $context: "noun, a code editor app" })),
        }),
      );
}
