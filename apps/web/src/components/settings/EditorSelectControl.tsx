import type { EditorId } from "@t3tools/contracts";
import { msg, T, useGT } from "gt-react";
import { AppWindowIcon, FolderOpenIcon } from "lucide-react";

import { m, type MessageResolver } from "../../i18n/messages";
import { cn, isMacPlatform, isWindowsPlatform } from "../../lib/utils";
import { useRemoteCapableEditors, useRemoteOpenState } from "../../remoteOpen";
import { useEnvironment, usePrimaryEnvironmentId } from "../../state/environments";
import type { EditorIconOption } from "../editorIcons";
import {
  Select,
  SelectItem,
  SelectPopup,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "../ui/select";

const NO_EDITORS: ReadonlyArray<EditorId> = [];
const PICK_APPLICATION_VALUE = "__pick-application__";

/** Installed on this computer, or reachable from it through a remote editor link. */
export function useOpenableEditors(): {
  readonly editors: ReadonlyArray<EditorId>;
  readonly isLocalExec: boolean;
  readonly serverPlatformOs: string | undefined;
} {
  const environmentId = usePrimaryEnvironmentId();
  const environment = useEnvironment(environmentId);
  const hostEditors = environment?.serverConfig?.availableEditors ?? NO_EDITORS;
  const serverPlatformOs = environment?.serverConfig?.environment.platform.os;
  const remote = useRemoteOpenState(environmentId);
  const remoteCapableEditors = useRemoteCapableEditors();
  const isLocalExec = environmentId !== null && remote.mode === "local-exec";
  return {
    editors: isLocalExec ? hostEditors : remoteCapableEditors,
    isLocalExec,
    serverPlatformOs,
  };
}

export function customApplicationHint(targetPlatform: string, resolve: MessageResolver = m) {
  if (isMacPlatform(targetPlatform)) {
    return {
      placeholder: "/Applications/Windsurf.app",
      description: resolve(
        msg("Path to an application or executable, such as /Applications/Windsurf.app."),
      ),
    };
  }
  if (isWindowsPlatform(targetPlatform)) {
    return {
      placeholder: String.raw`C:\Program Files\Sublime Text\subl.exe`,
      description: resolve(
        msg(
          "Path to an application or executable, such as C:\\Program Files\\Sublime Text\\subl.exe.",
        ),
      ),
    };
  }
  return {
    placeholder: "/usr/bin/subl",
    description: resolve(msg("Path to an application or executable, such as /usr/bin/subl.")),
  };
}

export function EditorOptionLabel({ option, label }: { option: EditorIconOption; label: string }) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      <option.Icon
        aria-hidden="true"
        className={cn(
          "size-4",
          option.kind === "brand" ? "text-foreground opacity-100" : "text-muted-foreground",
        )}
      />
      <span className="truncate">{label}</span>
    </span>
  );
}

export function CustomApplicationOptionLabel({
  canPickApplication,
  label,
}: {
  canPickApplication: boolean;
  label: string;
}) {
  const Icon = canPickApplication ? FolderOpenIcon : AppWindowIcon;
  return (
    <span className="flex min-w-0 items-center gap-2">
      <Icon aria-hidden="true" className="size-4 text-muted-foreground" />
      <span className="truncate">{label}</span>
    </span>
  );
}

export function EditorSelectControl({
  value,
  options,
  labelOf,
  ariaLabel,
  disabled = false,
  configuringCustom = false,
  customEditorPath,
  canPickApplication,
  showCustomPickerOption,
  fallbackTriggerLabel,
  expandOnMobile = false,
  onSelectEditor,
  onChooseCustomApplication,
}: {
  readonly value: EditorId | null;
  readonly options: ReadonlyArray<EditorIconOption>;
  readonly labelOf: (option: EditorIconOption) => string;
  readonly ariaLabel: string;
  readonly disabled?: boolean;
  readonly configuringCustom?: boolean;
  readonly customEditorPath: string | null;
  readonly canPickApplication: boolean;
  readonly showCustomPickerOption: boolean;
  readonly fallbackTriggerLabel?: string | undefined;
  readonly expandOnMobile?: boolean;
  readonly onSelectEditor: (editor: EditorId) => void;
  readonly onChooseCustomApplication: () => void;
}) {
  const gt = useGT();
  const selected = options.find((option) => option.value === value);

  const choose = (next: string | null, eventDetails: { reason: string; cancel: () => void }) => {
    // Base UI re-emits reason === "none" when item nodes mount/unmount inside the popup.
    if (eventDetails.reason === "none") return;
    if (next === PICK_APPLICATION_VALUE) {
      eventDetails.cancel();
      onChooseCustomApplication();
      return;
    }
    const option = options.find((candidate) => candidate.value === next);
    if (option) {
      onSelectEditor(option.value);
    }
  };

  return (
    <Select value={value} onValueChange={choose} disabled={disabled}>
      <SelectTrigger
        size="sm"
        className={expandOnMobile ? "min-w-0 flex-1 sm:w-44 sm:flex-none" : "w-full sm:w-44"}
        aria-label={ariaLabel}
      >
        <SelectValue>
          {configuringCustom && customEditorPath === null ? (
            <CustomApplicationOptionLabel
              canPickApplication={false}
              label={gt("Custom application")}
            />
          ) : selected ? (
            <EditorOptionLabel option={selected} label={labelOf(selected)} />
          ) : fallbackTriggerLabel !== undefined ? (
            <span className="truncate text-muted-foreground">{fallbackTriggerLabel}</span>
          ) : (
            <T>No installed editors found</T>
          )}
        </SelectValue>
      </SelectTrigger>
      <SelectPopup align="end" alignItemWithTrigger={false}>
        {options.map((option) => (
          <SelectItem hideIndicator key={option.value} value={option.value}>
            <EditorOptionLabel option={option} label={labelOf(option)} />
          </SelectItem>
        ))}
        {showCustomPickerOption ? (
          <>
            {options.length > 0 ? <SelectSeparator /> : null}
            <SelectItem hideIndicator value={PICK_APPLICATION_VALUE}>
              <CustomApplicationOptionLabel
                canPickApplication={canPickApplication}
                label={canPickApplication ? gt("Choose application…") : gt("Custom application…")}
              />
            </SelectItem>
          </>
        ) : null}
      </SelectPopup>
    </Select>
  );
}
