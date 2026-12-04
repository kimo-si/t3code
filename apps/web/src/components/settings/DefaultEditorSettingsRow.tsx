import { CUSTOM_EDITOR_ID } from "@t3tools/contracts";
import { T, useGT, useMessages, Var } from "gt-react";
import { useState } from "react";

import { editorLabelForPlatform } from "../../editorLabels";
import {
  canPickCustomEditorApplication,
  includeCustomEditor,
  normalizeCustomEditorPath,
  useCustomEditorPath,
  usePreferredEditor,
} from "../../editorPreferences";
import { isMacPlatform } from "../../lib/utils";
import { type EditorIconOption, editorIconOptions } from "../editorIcons";
import { Button } from "../ui/button";
import { DraftInput } from "../ui/draft-input";
import {
  customApplicationHint,
  EditorSelectControl,
  useOpenableEditors,
} from "./EditorSelectControl";
import { SettingResetButton, SettingsRow } from "./settingsLayout";
import { useSearchableSetting } from "./settingsSearch";

export function DefaultEditorSettingsRow() {
  const gt = useGT();
  const messages = useMessages();
  const setting = useSearchableSetting();
  const { editors: openableEditors, isLocalExec, serverPlatformOs } = useOpenableEditors();
  const [customEditorPath, setCustomEditorPath] = useCustomEditorPath();
  const platform = navigator.platform;
  const canPickApplication =
    isLocalExec && canPickCustomEditorApplication(serverPlatformOs, platform);
  const editors = isLocalExec
    ? includeCustomEditor(openableEditors, customEditorPath)
    : openableEditors;
  const [preferredEditor, setPreferredEditor] = usePreferredEditor(editors, {
    allowCustom: isLocalExec,
  });
  const [configuringCustom, setConfiguringCustom] = useState(false);
  const [isPickingApplication, setIsPickingApplication] = useState(false);

  const options = editorIconOptions(platform).filter(({ value }) => editors.includes(value));
  const labelOf = (option: EditorIconOption) =>
    editorLabelForPlatform(option.value, platform, messages, customEditorPath);
  const showCustomPickerOption = isLocalExec && (canPickApplication || customEditorPath === null);
  const showCustomPathRow =
    isLocalExec && (preferredEditor === CUSTOM_EDITOR_ID || configuringCustom);

  const pickCustomApplication = async () => {
    const pickApplication = window.desktopBridge?.pickApplication;
    if (!pickApplication || isPickingApplication) return;
    setIsPickingApplication(true);
    const picked = await pickApplication(customEditorPath ?? undefined).catch(() => null);
    setIsPickingApplication(false);
    const normalized = normalizeCustomEditorPath(picked);
    if (normalized !== null) {
      setCustomEditorPath(normalized);
      setPreferredEditor(CUSTOM_EDITOR_ID);
      setConfiguringCustom(false);
    }
  };

  const { placeholder: customPlaceholder, description: customDescription } = customApplicationHint(
    serverPlatformOs ?? platform,
    messages,
  );

  return (
    <>
      <SettingsRow
        {...setting("default-editor")}
        description={
          <T>
            Opens when you <Var>{isMacPlatform(platform) ? "⌘" : "Ctrl"}</Var>-click a file in chat.
            The Open button and its shortcut use it too.
          </T>
        }
        control={
          <EditorSelectControl
            value={preferredEditor}
            options={options}
            labelOf={labelOf}
            ariaLabel={gt("Default editor")}
            disabled={options.length === 0 && !isLocalExec}
            configuringCustom={configuringCustom}
            customEditorPath={customEditorPath}
            canPickApplication={canPickApplication}
            showCustomPickerOption={showCustomPickerOption}
            onSelectEditor={(editor) => {
              setPreferredEditor(editor);
              setConfiguringCustom(false);
            }}
            onChooseCustomApplication={() => {
              if (canPickApplication) {
                void pickCustomApplication();
              } else {
                setConfiguringCustom(true);
              }
            }}
          />
        }
      />
      {showCustomPathRow ? (
        <SettingsRow
          title={gt("Custom application")}
          description={customDescription}
          status={
            customEditorPath === null
              ? gt("Enter an application path or choose one to use it as the default editor.")
              : undefined
          }
          resetAction={
            customEditorPath !== null || configuringCustom ? (
              <SettingResetButton
                ariaLabel={gt("Clear custom application")}
                onClick={() => {
                  setCustomEditorPath(null);
                  setConfiguringCustom(false);
                }}
              />
            ) : null
          }
          control={
            <>
              <DraftInput
                nativeInput
                size="sm"
                className="w-full sm:w-64"
                aria-label={gt("Custom application path")}
                placeholder={customPlaceholder}
                autoCapitalize="none"
                spellCheck={false}
                value={customEditorPath ?? ""}
                onCommit={(next) => {
                  const normalized = normalizeCustomEditorPath(next);
                  setCustomEditorPath(normalized);
                  if (normalized !== null) {
                    setPreferredEditor(CUSTOM_EDITOR_ID);
                    setConfiguringCustom(false);
                  }
                }}
              />
              {canPickApplication ? (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={isPickingApplication}
                  onClick={() => void pickCustomApplication()}
                >
                  <T>Choose…</T>
                </Button>
              ) : null}
            </>
          }
        />
      ) : null}
    </>
  );
}
