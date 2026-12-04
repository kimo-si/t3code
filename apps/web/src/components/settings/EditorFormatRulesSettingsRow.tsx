import { CUSTOM_EDITOR_ID, type EditorId } from "@t3tools/contracts";
import { T, useGT, useMessages } from "gt-react";
import { Code2Icon, FileTextIcon, PlusIcon, XIcon } from "lucide-react";
import { useState } from "react";

import {
  FILE_FORMAT_PRESETS,
  formatExtensionsDisplay,
  formatRuleDisplayLabel,
  hasExactExtensionSet,
  isFormatEditorRuleAvailable,
  parseFormatExtensions,
  useFileFormatEditorRules,
  type FileFormatCategory,
  type FileFormatEditorRule,
  type FileFormatPreset,
} from "../../editorFormatRules";
import { formatRuleEditorLabel } from "../../editorLabels";
import {
  canPickCustomEditorApplication,
  includeCustomEditor,
  normalizeCustomEditorPath,
  useCustomEditorPath,
  usePreferredEditor,
} from "../../editorPreferences";
import { type EditorIconOption, editorIconOptions } from "../editorIcons";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { DraftInput } from "../ui/draft-input";
import { Input } from "../ui/input";
import { Toggle, ToggleGroup } from "../ui/toggle-group";
import {
  customApplicationHint,
  EditorSelectControl,
  useOpenableEditors,
} from "./EditorSelectControl";
import { SettingResetButton, SettingsRow } from "./settingsLayout";
import { useSearchableSetting } from "./settingsSearch";

function withoutCustomAppPath(rule: FileFormatEditorRule): FileFormatEditorRule {
  return {
    id: rule.id,
    category: rule.category,
    extensions: rule.extensions,
    editor: rule.editor,
    ...(rule.presetId === undefined ? {} : { presetId: rule.presetId }),
    ...(rule.label === undefined ? {} : { label: rule.label }),
  };
}

export function EditorFormatRulesSettingsRow() {
  const gt = useGT();
  const messages = useMessages();
  const setting = useSearchableSetting();
  const { editors: openableEditors, isLocalExec, serverPlatformOs } = useOpenableEditors();
  const [customEditorPath] = useCustomEditorPath();
  const platform = navigator.platform;
  const canPickApplication =
    isLocalExec && canPickCustomEditorApplication(serverPlatformOs, platform);
  const globalEditors = isLocalExec
    ? includeCustomEditor(openableEditors, customEditorPath)
    : openableEditors;
  const [preferredEditor] = usePreferredEditor(globalEditors, { allowCustom: isLocalExec });
  const [rules, setRules] = useFileFormatEditorRules();

  const [expandedOverride, setExpandedOverride] = useState<boolean | null>(null);
  const [activeCategory, setActiveCategory] = useState<FileFormatCategory>("code");
  const [configuringRuleId, setConfiguringRuleId] = useState<string | null>(null);
  const [pickingRuleId, setPickingRuleId] = useState<string | null>(null);
  const [customExtensionsInput, setCustomExtensionsInput] = useState("");
  const [customLabelInput, setCustomLabelInput] = useState("");
  const [customError, setCustomError] = useState<string | null>(null);

  const isPanelVisible = expandedOverride ?? rules.length > 0;
  const codeRules = rules.filter((rule) => rule.category === "code");
  const documentRules = rules.filter((rule) => rule.category === "document");
  const categoryRules = activeCategory === "code" ? codeRules : documentRules;
  const configuredPresetIds = new Set(
    rules.map((rule) => rule.presetId).filter((id): id is string => id !== undefined),
  );
  const availablePresets = FILE_FORMAT_PRESETS.filter(
    (preset) => preset.category === activeCategory && !configuredPresetIds.has(preset.id),
  );

  const initialRuleEditor = (
    preferSystemDefault?: boolean,
  ): {
    readonly editor: EditorId;
    readonly customAppPath?: string;
    readonly needsCustomPath?: boolean;
  } => {
    if (preferSystemDefault && openableEditors.includes("file-manager")) {
      return { editor: "file-manager" };
    }
    if (preferredEditor === CUSTOM_EDITOR_ID && isLocalExec && customEditorPath !== null) {
      return { editor: CUSTOM_EDITOR_ID, customAppPath: customEditorPath };
    }
    if (preferredEditor !== null) {
      return { editor: preferredEditor };
    }
    const firstAvailable = openableEditors[0];
    if (firstAvailable !== undefined) {
      return { editor: firstAvailable };
    }
    return { editor: CUSTOM_EDITOR_ID, needsCustomPath: true };
  };

  const addPresetRule = (preset: FileFormatPreset) => {
    if (configuredPresetIds.has(preset.id)) return;
    const initial = initialRuleEditor(preset.preferSystemDefault);
    const id = `preset:${preset.id}`;
    const nextRule: FileFormatEditorRule = {
      id,
      category: preset.category,
      presetId: preset.id,
      extensions: [...preset.extensions],
      editor: initial.editor,
      ...(initial.customAppPath === undefined ? {} : { customAppPath: initial.customAppPath }),
    };
    setRules((current) =>
      current.some((rule) => rule.presetId === preset.id) ? current : [...current, nextRule],
    );
    if (initial.needsCustomPath) {
      setConfiguringRuleId(id);
    }
  };

  const addCustomFormatRule = () => {
    const extensions = parseFormatExtensions(customExtensionsInput);
    if (extensions.length === 0) {
      setCustomError(gt("Enter at least one file extension, such as .py or .pdf."));
      return;
    }
    if (hasExactExtensionSet(rules, extensions)) {
      setCustomError(gt("A rule for these extensions already exists."));
      return;
    }
    const initial = initialRuleEditor(false);
    const trimmedLabel = customLabelInput.trim();
    const id = `custom:${extensions.join(",")}:${Date.now()}`;
    const nextRule: FileFormatEditorRule = {
      id,
      category: activeCategory,
      extensions,
      ...(trimmedLabel.length > 0 ? { label: trimmedLabel } : {}),
      editor: initial.editor,
      ...(initial.customAppPath === undefined ? {} : { customAppPath: initial.customAppPath }),
    };
    setRules((current) =>
      hasExactExtensionSet(current, extensions) ? current : [...current, nextRule],
    );
    setCustomExtensionsInput("");
    setCustomLabelInput("");
    setCustomError(null);
    if (initial.needsCustomPath) {
      setConfiguringRuleId(id);
    }
  };

  const removeRule = (ruleId: string) => {
    setRules((current) => current.filter((rule) => rule.id !== ruleId));
    setConfiguringRuleId((current) => (current === ruleId ? null : current));
  };

  const pickCustomAppForRule = async (ruleId: string, currentPath: string | null) => {
    const pickApplication = window.desktopBridge?.pickApplication;
    if (!pickApplication || pickingRuleId !== null) return;
    setPickingRuleId(ruleId);
    const picked = await pickApplication(currentPath ?? undefined).catch(() => null);
    setPickingRuleId((current) => (current === ruleId ? null : current));
    const normalized = normalizeCustomEditorPath(picked);
    if (normalized === null) return;
    setRules((current) =>
      current.map((rule) =>
        rule.id === ruleId
          ? { ...rule, editor: CUSTOM_EDITOR_ID, customAppPath: normalized }
          : rule,
      ),
    );
    setConfiguringRuleId((current) => (current === ruleId ? null : current));
  };

  const { placeholder: customPlaceholder } = customApplicationHint(
    serverPlatformOs ?? platform,
    messages,
  );
  const allIconOptions = editorIconOptions(platform);

  return (
    <SettingsRow
      {...setting("editor-format-rules")}
      description={gt(
        "Override the default editor for specific programming languages, document types, or custom extensions in conversations.",
      )}
      resetAction={
        rules.length > 0 ? (
          <SettingResetButton
            ariaLabel={gt("Clear all format rules")}
            tooltip={gt("Clear all format rules")}
            onClick={() => {
              setRules([]);
              setConfiguringRuleId(null);
              setExpandedOverride(null);
              setCustomError(null);
            }}
          />
        ) : null
      }
      control={
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            setExpandedOverride(!isPanelVisible);
            setCustomError(null);
          }}
        >
          {isPanelVisible ? gt("Hide") : rules.length > 0 ? gt("Manage formats") : gt("Add format")}
        </Button>
      }
    >
      {isPanelVisible ? (
        <div className="space-y-3 pt-3 pb-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <ToggleGroup
              variant="segmented"
              value={[activeCategory]}
              onValueChange={(values) => {
                const next = values[0];
                if (next === "code" || next === "document") {
                  setActiveCategory(next);
                  setCustomError(null);
                }
              }}
            >
              <Toggle value="code">
                <Code2Icon aria-hidden="true" className="size-3.5" />
                <span>
                  <T>Programming languages</T>
                </span>
                {codeRules.length > 0 ? (
                  <Badge size="sm" variant="secondary">
                    {codeRules.length}
                  </Badge>
                ) : null}
              </Toggle>
              <Toggle value="document">
                <FileTextIcon aria-hidden="true" className="size-3.5" />
                <span>
                  <T>Documents</T>
                </span>
                {documentRules.length > 0 ? (
                  <Badge size="sm" variant="secondary">
                    {documentRules.length}
                  </Badge>
                ) : null}
              </Toggle>
            </ToggleGroup>
          </div>

          {categoryRules.length > 0 ? (
            <div className="space-y-2">
              {categoryRules.map((rule) => {
                const ruleLabel = formatRuleDisplayLabel(rule, messages);
                const showExtensionsSubtitle = Boolean(
                  rule.presetId || (rule.label && rule.label.trim().length > 0),
                );
                const ruleCustomPath = normalizeCustomEditorPath(rule.customAppPath);
                const ruleEditors = isLocalExec
                  ? includeCustomEditor(openableEditors, ruleCustomPath)
                  : openableEditors;
                const ruleOptions = allIconOptions.filter(({ value }) =>
                  ruleEditors.includes(value),
                );
                const ruleLabelOf = (option: EditorIconOption) =>
                  formatRuleEditorLabel(option.value, platform, messages, ruleCustomPath);
                const isRuleConfiguring = configuringRuleId === rule.id;
                const showRuleCustomPathRow =
                  isLocalExec && (rule.editor === CUSTOM_EDITOR_ID || isRuleConfiguring);
                const needsCustomPathHint =
                  isLocalExec &&
                  ruleCustomPath === null &&
                  (rule.editor === CUSTOM_EDITOR_ID || isRuleConfiguring);
                const isRuleAvailable = isFormatEditorRuleAvailable(rule, openableEditors, {
                  allowCustom: isLocalExec,
                });

                return (
                  <div
                    key={rule.id}
                    className="space-y-2 rounded-lg border border-border/60 bg-background/60 px-3 py-2.5"
                  >
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="truncate text-sm font-medium text-foreground">
                          {ruleLabel}
                        </div>
                        {showExtensionsSubtitle ? (
                          <div className="truncate font-mono text-xs text-muted-foreground">
                            {formatExtensionsDisplay(rule.extensions)}
                          </div>
                        ) : null}
                      </div>
                      <div className="flex w-full shrink-0 items-center gap-1.5 sm:w-auto">
                        <EditorSelectControl
                          value={rule.editor}
                          options={ruleOptions}
                          labelOf={ruleLabelOf}
                          ariaLabel={gt("Default app for {format}", { format: ruleLabel })}
                          disabled={ruleOptions.length === 0 && !isLocalExec}
                          configuringCustom={isRuleConfiguring}
                          customEditorPath={ruleCustomPath}
                          canPickApplication={canPickApplication}
                          showCustomPickerOption={
                            isLocalExec && (canPickApplication || ruleCustomPath === null)
                          }
                          fallbackTriggerLabel={formatRuleEditorLabel(
                            rule.editor,
                            platform,
                            messages,
                            ruleCustomPath,
                          )}
                          expandOnMobile
                          onSelectEditor={(editor) => {
                            setRules((current) =>
                              current.map((candidate) =>
                                candidate.id === rule.id ? { ...candidate, editor } : candidate,
                              ),
                            );
                            setConfiguringRuleId((current) =>
                              current === rule.id ? null : current,
                            );
                          }}
                          onChooseCustomApplication={() => {
                            if (canPickApplication) {
                              void pickCustomAppForRule(rule.id, ruleCustomPath);
                            } else {
                              setConfiguringRuleId(rule.id);
                            }
                          }}
                        />
                        <Button
                          size="icon-xs"
                          variant="ghost-muted"
                          aria-label={gt("Remove {format} rule", { format: ruleLabel })}
                          onClick={() => removeRule(rule.id)}
                        >
                          <XIcon className="size-3.5" />
                        </Button>
                      </div>
                    </div>

                    {needsCustomPathHint ? (
                      <p className="text-xs text-muted-foreground">
                        <T>Enter an application path or choose one to use it for this format.</T>
                      </p>
                    ) : !isRuleAvailable ? (
                      <p className="text-xs text-muted-foreground">
                        <T>Unavailable on this connection. Falls back to default editor.</T>
                      </p>
                    ) : null}

                    {showRuleCustomPathRow ? (
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                        <DraftInput
                          nativeInput
                          size="sm"
                          className="min-w-0 flex-1"
                          aria-label={gt("Custom application path for {format}", {
                            format: ruleLabel,
                          })}
                          placeholder={customPlaceholder}
                          autoCapitalize="none"
                          spellCheck={false}
                          value={ruleCustomPath ?? ""}
                          onCommit={(next) => {
                            const normalized = normalizeCustomEditorPath(next);
                            setRules((current) =>
                              current.map((candidate) => {
                                if (candidate.id !== rule.id) return candidate;
                                if (normalized !== null) {
                                  return {
                                    ...candidate,
                                    editor: CUSTOM_EDITOR_ID,
                                    customAppPath: normalized,
                                  };
                                }
                                return withoutCustomAppPath(candidate);
                              }),
                            );
                            if (normalized !== null) {
                              setConfiguringRuleId((current) =>
                                current === rule.id ? null : current,
                              );
                            }
                          }}
                        />
                        {canPickApplication ? (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={pickingRuleId === rule.id}
                            onClick={() => void pickCustomAppForRule(rule.id, ruleCustomPath)}
                          >
                            <T>Choose…</T>
                          </Button>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          ) : null}

          {availablePresets.length > 0 ? (
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-muted-foreground">
                {activeCategory === "code"
                  ? gt("Common programming languages")
                  : gt("Common document formats")}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {availablePresets.map((preset) => (
                  <Button
                    key={preset.id}
                    size="xs"
                    variant="outline"
                    onClick={() => addPresetRule(preset)}
                  >
                    <PlusIcon className="size-3" />
                    {messages(preset.label)}
                  </Button>
                ))}
              </div>
            </div>
          ) : null}

          <div className="space-y-1.5">
            <p className="text-xs font-medium text-muted-foreground">
              {gt("Add custom file extension")}
            </p>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <Input
                nativeInput
                size="sm"
                className="w-full sm:w-48"
                font="mono"
                aria-label={gt("File extensions")}
                // oxlint-disable-next-line t3code/no-untranslated-copy -- sample file extension tokens stay technical literals
                placeholder={activeCategory === "code" ? ".vue, .dart" : ".pages, .tex"}
                autoCapitalize="none"
                spellCheck={false}
                value={customExtensionsInput}
                onChange={(event) => {
                  setCustomExtensionsInput(event.target.value);
                  if (customError !== null) {
                    setCustomError(null);
                  }
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    addCustomFormatRule();
                  }
                }}
              />
              <Input
                nativeInput
                size="sm"
                className="w-full sm:w-40"
                aria-label={gt("Format name (optional)")}
                placeholder={gt("Name (optional)")}
                value={customLabelInput}
                onChange={(event) => {
                  setCustomLabelInput(event.target.value);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    addCustomFormatRule();
                  }
                }}
              />
              <Button size="sm" variant="outline" onClick={addCustomFormatRule}>
                <PlusIcon className="size-3.5" />
                <T>Add</T>
              </Button>
            </div>
            {customError !== null ? (
              <p className="text-xs text-destructive-foreground">{customError}</p>
            ) : null}
          </div>
        </div>
      ) : null}
    </SettingsRow>
  );
}
