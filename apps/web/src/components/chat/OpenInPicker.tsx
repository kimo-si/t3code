import { ThreadDetailsControl } from "./ThreadDetailsControl";
import {
  AuthOrchestrationOperateScope,
  buildRemoteOpenUrl,
  CUSTOM_EDITOR_ID,
  EditorId,
  type EnvironmentId,
  type ResolvedKeybindingsConfig,
} from "@t3tools/contracts";
import { T, useGT, useMessages, Var } from "gt-react";
import { memo, use, useRef, useState } from "react";
import { BackgroundThreadContext } from "./backgroundThread";
import { shortcutLabelForCommand } from "../../keybindings";
import type { FileManagerAction } from "./OpenInPicker.logic";
import { OPEN_FAVORITE_EDITOR_ATTRIBUTE } from "./OpenInPickerShortcut";
import {
  canPickCustomEditorApplication,
  includeCustomEditor,
  normalizeCustomEditorPath,
  resolveFormatEditorForPath,
  useCustomEditorPath,
  useFileFormatEditorRules,
  usePreferredEditor,
} from "../../editorPreferences";
import {
  editorLabelForPlatform,
  formatRuleEditorLabel,
  openInEditorMenuLabel,
} from "../../editorLabels";
import type { MessageResolver } from "../../i18n/messages";
import {
  openRemoteEditorUrl,
  useRemoteCapableEditors,
  useRemoteOpenHint,
  useRemoteOpenState,
} from "../../remoteOpen";
import { useEnvironment } from "../../state/environments";
import { ChevronDownIcon, FolderOpenIcon, SquareArrowOutUpRightIcon } from "lucide-react";

import { Group, GroupSeparator } from "../ui/group";
import {
  Menu,
  MenuItem,
  MenuItemLabel,
  MenuPopup,
  MenuSeparator,
  MenuShortcut,
  MenuSub,
  MenuSubTrigger,
  MenuSubPopup,
  MenuTrigger,
} from "../ui/menu";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { type EditorIconOption, editorIconOptions } from "../editorIcons";
import { announce } from "~/lib/announce";
import { cn } from "~/lib/utils";
import { shellEnvironment } from "~/state/shell";
import { useAtomCommand } from "~/state/use-atom-command";
import {
  THREAD_DETAILS_PANEL_CHEVRON_CLASS,
  THREAD_DETAILS_PANEL_ICON_CLASS,
  THREAD_DETAILS_PANEL_LABEL_CLASS,
  THREAD_DETAILS_PANEL_SPLIT_GROUP_CLASS,
  THREAD_DETAILS_PANEL_SPLIT_SEPARATOR_CLASS,
} from "./threadDetailsPanelStyles";
import { readEnvironmentScope, useEnvironmentScope } from "~/state/session";
import { useComposerMenuState } from "./useComposerMenuState";

type OpenInOption = EditorIconOption & { label: string };

const resolveOpenInOptions = (
  platform: string,
  availableEditors: ReadonlyArray<EditorId>,
  resolve: MessageResolver,
  customEditorPath?: string | null,
): ReadonlyArray<OpenInOption> => {
  const availableEditorSet = new Set(availableEditors);
  return editorIconOptions(platform)
    .filter((option) => availableEditorSet.has(option.value))
    .map((option) => ({
      ...option,
      label: editorLabelForPlatform(option.value, platform, resolve, customEditorPath),
    }));
};

function getOpenInIconClass(kind: OpenInOption["kind"]) {
  return cn(kind === "brand" ? "text-foreground opacity-100" : "text-muted-foreground");
}

export const OpenInPicker = memo(function OpenInPicker({
  environmentId,
  keybindings,
  availableEditors,
  openInCwd,
  openInCwdIsFile = false,
  presentation = "toolbar",
  compact = false,
  enableShortcut = true,
  displayMode = "toolbar",
  fileManagerAction = "open",
}: {
  environmentId: EnvironmentId;
  keybindings: ResolvedKeybindingsConfig;
  availableEditors: ReadonlyArray<EditorId>;
  openInCwd: string | null;
  openInCwdIsFile?: boolean;
  presentation?: "toolbar" | "menu";
  compact?: boolean;
  enableShortcut?: boolean;
  displayMode?: "toolbar" | "panel";
  fileManagerAction?: FileManagerAction;
}) {
  const gt = useGT();
  const messages = useMessages();
  const isPanel = displayMode === "panel";
  const ActionGroup = isPanel ? "div" : Group;
  const panelAnchorRef = useRef<HTMLDivElement | null>(null);
  const openInEditorMutation = useAtomCommand(shellEnvironment.openInEditor, "open in editor");
  const remote = useRemoteOpenState(environmentId);
  const canOperateHost = useEnvironmentScope(environmentId, AuthOrchestrationOperateScope);
  const isHostEditorDenied = remote.mode === "local-exec" && !canOperateHost;
  const canOpenEditor = remote.mode !== "remote-unavailable" && !isHostEditorDenied;
  const [menuOpen, setMenuOpen] = useComposerMenuState(isHostEditorDenied);
  const remoteCapableEditors = useRemoteCapableEditors();
  const [remoteHintSeen, markRemoteHintSeen] = useRemoteOpenHint();
  const environment = useEnvironment(environmentId);
  const environmentLabel = environment?.label ?? null;
  const serverPlatformOs = environment?.serverConfig?.environment.platform.os;
  const [customEditorPath, setCustomEditorPath] = useCustomEditorPath();
  const [formatEditorRules] = useFileFormatEditorRules();
  const [isPickingApplication, setIsPickingApplication] = useState(false);
  const isLocalExec = remote.mode === "local-exec";
  const canPickApplication =
    isLocalExec && canPickCustomEditorApplication(serverPlatformOs, navigator.platform);
  // Remote editors run on the viewing machine; only desktop can probe that PATH.
  const effectiveEditors = isLocalExec
    ? includeCustomEditor(availableEditors, customEditorPath)
    : remoteCapableEditors;
  const [preferredEditor, setPreferredEditor] = usePreferredEditor(effectiveEditors, {
    allowCustom: isLocalExec,
  });
  const matchedFormatEditor =
    openInCwdIsFile && openInCwd
      ? resolveFormatEditorForPath(openInCwd, effectiveEditors, formatEditorRules, {
          allowCustom: isLocalExec,
        })
      : null;
  const primaryEditor = matchedFormatEditor?.editor ?? preferredEditor;
  const primaryCustomAppPath = matchedFormatEditor
    ? (matchedFormatEditor.customAppPath ?? null)
    : customEditorPath;
  const isPrimaryFormatRule = matchedFormatEditor !== null;
  const isEditorUnavailable = (editor: EditorId | null) =>
    (editor === "file-manager" && fileManagerAction === "unavailable") ||
    (editor === CUSTOM_EDITOR_ID && customEditorPath === null);
  const isPrimaryUnavailable = isPrimaryFormatRule
    ? primaryEditor === CUSTOM_EDITOR_ID && primaryCustomAppPath === null
    : isEditorUnavailable(preferredEditor);

  const openInEditor = async (
    editorId: EditorId | null,
    openOptions?: {
      readonly customAppPathOverride?: string | null;
      readonly persistPreference?: boolean;
      readonly suppressReveal?: boolean;
    },
  ): Promise<boolean> => {
    if (!openInCwd) return false;
    const editor = editorId ?? preferredEditor;
    const resolvedCustomAppPath =
      editor === CUSTOM_EDITOR_ID
        ? openOptions?.customAppPathOverride !== undefined
          ? openOptions.customAppPathOverride
          : customEditorPath
        : null;
    const suppressReveal = openOptions?.suppressReveal === true;
    const shouldPersist = openOptions?.persistPreference !== false;
    if (
      !editor ||
      (!suppressReveal && editor === "file-manager" && fileManagerAction === "unavailable") ||
      (editor === CUSTOM_EDITOR_ID && resolvedCustomAppPath === null)
    ) {
      return false;
    }
    if (remote.mode === "remote-unavailable") return false;
    if (remote.mode === "remote-links") {
      const url = buildRemoteOpenUrl({
        editor,
        ...remote.host,
        absolutePath: openInCwd,
        isFile: openInCwdIsFile,
      });
      if (url === undefined) return false;
      // Only record hint-seen/preferred when the shell actually accepted
      // the URL (an older desktop build can refuse the editor scheme).
      const opened = await openRemoteEditorUrl(url);
      if (!opened) return false;
      markRemoteHintSeen();
      if (shouldPersist) {
        setPreferredEditor(editor);
      }
      return true;
    }
    if (!readEnvironmentScope(environmentId, AuthOrchestrationOperateScope)) return false;
    const result = openInEditorMutation({
      environmentId,
      input: {
        cwd: openInCwd,
        editor,
        ...(resolvedCustomAppPath === null ? {} : { customAppPath: resolvedCustomAppPath }),
        ...(!suppressReveal && fileManagerAction === "reveal" && editor === "file-manager"
          ? { reveal: true }
          : {}),
      },
    });
    if (shouldPersist) {
      setPreferredEditor(editor);
    }
    return (await result)._tag === "Success";
  };

  const chooseCustomApplication = async () => {
    const pickApplication = window.desktopBridge?.pickApplication;
    if (!pickApplication || isPickingApplication) return;
    setIsPickingApplication(true);
    const picked = await pickApplication(customEditorPath ?? undefined).catch(() => null);
    setIsPickingApplication(false);
    const normalized = normalizeCustomEditorPath(picked);
    if (normalized === null) return;
    setCustomEditorPath(normalized);
    setPreferredEditor(CUSTOM_EDITOR_ID);
    if (presentation === "menu") {
      void openInEditor(CUSTOM_EDITOR_ID, { customAppPathOverride: normalized });
    }
  };

  const openFavoriteEditorShortcutLabel = shortcutLabelForCommand(
    keybindings,
    "editor.openFavorite",
  );

  const backgroundThread = use(BackgroundThreadContext);
  const options = resolveOpenInOptions(
    navigator.platform,
    effectiveEditors,
    messages,
    customEditorPath,
  );
  const matchedPrimaryIconOption =
    matchedFormatEditor !== null
      ? editorIconOptions(navigator.platform).find(
          ({ value }) => value === matchedFormatEditor.editor,
        )
      : undefined;
  const primaryOption =
    matchedFormatEditor !== null
      ? matchedPrimaryIconOption
        ? {
            ...matchedPrimaryIconOption,
            label: formatRuleEditorLabel(
              matchedFormatEditor.editor,
              navigator.platform,
              messages,
              primaryCustomAppPath,
            ),
          }
        : null
      : (options.find(({ value }) => value === preferredEditor) ?? null);
  const primaryLabel = isPanel
    ? primaryOption
      ? gt("Open in {editor}", { editor: primaryOption.label })
      : gt("Open in editor")
    : gt("Open", { $context: "verb, opens the project in the preferred editor" });

  const unavailableReason =
    remote.mode === "remote-unavailable"
      ? environmentLabel !== null
        ? gt("No SSH route to {environment}", { environment: environmentLabel })
        : gt("No SSH route to this machine")
      : remote.mode === "remote-links" && options.length === 0
        ? environmentLabel !== null
          ? gt("Open from a computer to edit on {environment}", { environment: environmentLabel })
          : gt("Open from a computer to edit on this machine")
        : null;

  const editorItems = (
    <>
      {unavailableReason !== null ? (
        <MenuItem density={presentation === "menu" ? "touch" : "default"} disabled>
          {unavailableReason}
        </MenuItem>
      ) : (
        <>
          {options.length === 0 && !canPickApplication && (
            <MenuItem density={presentation === "menu" ? "touch" : "default"} disabled>
              <T>No installed editors found</T>
            </MenuItem>
          )}
          {options.map(({ label, Icon, value, kind }) => (
            <MenuItem
              density={presentation === "menu" ? "touch" : "default"}
              disabled={
                !openInCwd ||
                !canOpenEditor ||
                (presentation === "menu" && isEditorUnavailable(value))
              }
              key={value}
              onClick={() => {
                if (presentation === "menu") {
                  void openInEditor(value);
                } else {
                  setPreferredEditor(value);
                }
              }}
            >
              <Icon aria-hidden="true" className={getOpenInIconClass(kind)} />
              <MenuItemLabel>{label}</MenuItemLabel>
              {value === preferredEditor && openFavoriteEditorShortcutLabel && (
                <MenuShortcut>{openFavoriteEditorShortcutLabel}</MenuShortcut>
              )}
            </MenuItem>
          ))}
          {canPickApplication && (
            <>
              {options.length > 0 && <MenuSeparator />}
              <MenuItem
                density={presentation === "menu" ? "touch" : "default"}
                disabled={isPickingApplication || !openInCwd || !canOpenEditor}
                onClick={() => void chooseCustomApplication()}
              >
                <FolderOpenIcon aria-hidden="true" className="text-muted-foreground" />
                <MenuItemLabel>
                  <T>Choose application…</T>
                </MenuItemLabel>
              </MenuItem>
            </>
          )}
          {remote.mode === "remote-links" && !remoteHintSeen && (
            <MenuItem density={presentation === "menu" ? "touch" : "default"} disabled>
              {environmentLabel !== null
                ? gt("Opens over SSH. Needs your key on {environment}", {
                    environment: environmentLabel,
                  })
                : gt("Opens over SSH. Needs your key on this machine")}
            </MenuItem>
          )}
        </>
      )}
    </>
  );
  if (presentation === "menu") {
    return (
      <>
        {primaryOption && (
          <MenuItem
            density={presentation === "menu" ? "touch" : "default"}
            disabled={!openInCwd || !canOpenEditor || isPrimaryUnavailable}
            onClick={() =>
              openInEditor(primaryEditor, {
                customAppPathOverride: primaryCustomAppPath,
                persistPreference: !isPrimaryFormatRule,
                suppressReveal: isPrimaryFormatRule,
              })
            }
          >
            <primaryOption.Icon className={cn("size-4", getOpenInIconClass(primaryOption.kind))} />
            <MenuItemLabel>
              {isPrimaryFormatRule && primaryEditor === "file-manager" ? (
                openInEditorMenuLabel(primaryEditor, messages, primaryCustomAppPath, {
                  isFileFormatRule: true,
                })
              ) : (
                <T>
                  Open in <Var>{primaryOption.label}</Var>
                </T>
              )}
            </MenuItemLabel>
            {openFavoriteEditorShortcutLabel && (
              <MenuShortcut>{openFavoriteEditorShortcutLabel}</MenuShortcut>
            )}
          </MenuItem>
        )}
        <MenuSub>
          <MenuSubTrigger density="touch" disabled={isHostEditorDenied}>
            <SquareArrowOutUpRightIcon className="size-4" />
            <MenuItemLabel>
              <T>Open in…</T>
            </MenuItemLabel>
          </MenuSubTrigger>
          <MenuSubPopup>{editorItems}</MenuSubPopup>
        </MenuSub>
      </>
    );
  }

  const primaryControlLabel = compact
    ? isPrimaryFormatRule && primaryOption
      ? openInEditorMenuLabel(primaryEditor, messages, primaryCustomAppPath, {
          isFileFormatRule: true,
        })
      : gt("Open file in preferred editor")
    : primaryLabel;
  const primaryControl = (
    <ThreadDetailsControl
      aria-label={primaryControlLabel}
      // Tooltip replaces the button data-slot, so toolbar theming needs a separate hook.
      data-toolbar-control=""
      size={isPanel ? "sm" : "xs"}
      variant={isPanel ? "ghost" : "outline"}
      part="primary"
      panel={isPanel}
      disabled={!primaryEditor || !openInCwd || !canOpenEditor || isPrimaryUnavailable}
      {...(enableShortcut && !backgroundThread ? { [OPEN_FAVORITE_EDITOR_ATTRIBUTE]: "" } : {})}
      onClick={() => {
        if (!primaryEditor) return;
        const label = isPrimaryFormatRule
          ? formatRuleEditorLabel(primaryEditor, navigator.platform, messages, primaryCustomAppPath)
          : editorLabelForPlatform(
              primaryEditor,
              navigator.platform,
              messages,
              primaryCustomAppPath,
            );
        void openInEditor(primaryEditor, {
          customAppPathOverride: primaryCustomAppPath,
          persistPreference: !isPrimaryFormatRule,
          suppressReveal: isPrimaryFormatRule,
        }).then((opened) => {
          if (opened) announce(gt("Opened in {editor}", { editor: label }));
        });
      }}
    >
      {primaryOption?.Icon ? (
        <primaryOption.Icon
          aria-hidden="true"
          className={cn(
            isPanel ? THREAD_DETAILS_PANEL_ICON_CLASS : "size-3.5",
            getOpenInIconClass(primaryOption.kind),
          )}
        />
      ) : isPanel ? (
        <SquareArrowOutUpRightIcon aria-hidden="true" className={THREAD_DETAILS_PANEL_ICON_CLASS} />
      ) : null}
      <span
        className={cn(
          compact
            ? "sr-only"
            : "sr-only @3xl/header-actions:not-sr-only @3xl/header-actions:ml-0.5",
          isPanel && cn("not-sr-only ml-0 min-w-0 truncate", THREAD_DETAILS_PANEL_LABEL_CLASS),
        )}
      >
        {primaryLabel}
      </span>
    </ThreadDetailsControl>
  );

  return (
    <ActionGroup
      aria-label={gt("Open in editor")}
      role="group"
      {...(isPanel
        ? { className: THREAD_DETAILS_PANEL_SPLIT_GROUP_CLASS, ref: panelAnchorRef }
        : {})}
    >
      <SharedTooltipTrigger render={primaryControl} label={primaryControlLabel} />
      {isPanel ? (
        <span aria-hidden="true" className={THREAD_DETAILS_PANEL_SPLIT_SEPARATOR_CLASS} />
      ) : (
        <GroupSeparator {...(!compact ? { className: "hidden @3xl/header-actions:block" } : {})} />
      )}
      <Menu open={menuOpen} onOpenChange={setMenuOpen}>
        <SharedTooltipTrigger
          render={
            <MenuTrigger
              disabled={isHostEditorDenied}
              render={
                <ThreadDetailsControl
                  aria-label={gt("Choose editor")}
                  data-toolbar-control=""
                  size={isPanel ? "sm" : "icon-xs"}
                  variant={isPanel ? "ghost" : "outline"}
                  part="secondary"
                  panel={isPanel}
                />
              }
            />
          }
          label={
            <>
              <T>Choose editor</T>
            </>
          }
        >
          <ChevronDownIcon
            aria-hidden="true"
            className={isPanel ? THREAD_DETAILS_PANEL_CHEVRON_CLASS : "size-4"}
          />
        </SharedTooltipTrigger>
        <MenuPopup
          align="end"
          {...(isPanel ? { anchor: panelAnchorRef } : {})}
          className={isPanel ? "w-(--anchor-width)" : undefined}
        >
          {editorItems}
        </MenuPopup>
      </Menu>
    </ActionGroup>
  );
});
