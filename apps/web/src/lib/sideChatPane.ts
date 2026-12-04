import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import {
  resolveSideThreadOpenTarget,
  type SideThreadOpenIntent,
} from "@t3tools/client-runtime/side-thread";
import type {
  OrchestrationV2ThreadShell,
  ScopedThreadRef,
  SideThreadOpenTarget,
  ThreadId,
} from "@t3tools/contracts";

import type { ToolCallDiffTarget } from "../diffPanelStore";
import type { LinkedThreadTarget } from "@t3tools/client-runtime/linked-thread";
import type { useNavigate } from "@tanstack/react-router";

import { getClientSettings } from "../hooks/useSettings";
import { linkedThreadRouteParams } from "../linkedThreadSurface";
import {
  rightPanelHostRef,
  type ThreadRightPanelState,
  useRightPanelStore,
} from "../rightPanelStore";
import type { WorkspaceFocusTarget } from "./workspaceFocus";

/** Whether an event started in the side chat pane (`data-side-chat-pane`), which the main chat ignores. */
export function isInSideChatPane(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest("[data-side-chat-pane]") !== null;
}

export function sideChatComposerFocusTarget(threadId: ThreadId): WorkspaceFocusTarget {
  return {
    area: "panel",
    selector: `[data-side-chat-pane="${CSS.escape(threadId)}"] [data-workspace-area="composer"] [contenteditable="true"]`,
  };
}

function isLiveSideChatSurface(
  parentRef: ScopedThreadRef,
  surface: ThreadRightPanelState["surfaces"][number] | undefined,
  readThread: (ref: ScopedThreadRef) => {
    readonly deletedAt: OrchestrationV2ThreadShell["deletedAt"] | string;
    readonly lineage: OrchestrationV2ThreadShell["lineage"];
  } | null,
): surface is Extract<ThreadRightPanelState["surfaces"][number], { kind: "thread" }> {
  if (surface?.kind !== "thread") return false;
  const shell = readThread(scopeThreadRef(parentRef.environmentId, surface.threadId));
  return (
    shell !== null &&
    shell.deletedAt == null &&
    shell.lineage.sideChat === true &&
    shell.lineage.parentThreadId === parentRef.threadId
  );
}

/**
 * Finds an open side chat of `parentRef` to reuse when quoting text: prefers the active surface
 * (including when a sheet was dismissed while selecting), or any open side-chat tab when visible.
 */
export function findOpenSideChatThreadId(input: {
  readonly parentRef: ScopedThreadRef;
  readonly panelState: ThreadRightPanelState;
  readonly readThread: (ref: ScopedThreadRef) => {
    readonly deletedAt: OrchestrationV2ThreadShell["deletedAt"] | string;
    readonly lineage: OrchestrationV2ThreadShell["lineage"];
  } | null;
}): ThreadId | null {
  const active = input.panelState.surfaces.find(
    (surface) => surface.id === input.panelState.activeSurfaceId,
  );
  if (isLiveSideChatSurface(input.parentRef, active, input.readThread)) {
    return active.threadId;
  }
  if (!input.panelState.isOpen) return null;
  const open = input.panelState.surfaces.findLast((surface) =>
    isLiveSideChatSurface(input.parentRef, surface, input.readThread),
  );
  return open?.threadId ?? null;
}

/**
 * Opens an embedded side thread's tool diffs in its parent's diff panel and runs its shell commands
 * in the parent's terminal drawer, since the embedded view hides its own. Other panel actions reach
 * the parent through `hostRightPanel`; diff selection and the drawer are not panel state.
 */
export interface SideChatParentPanel {
  /** The thread whose panel shows the embedded one. */
  readonly hostRef: ScopedThreadRef;
  readonly openToolDiff: (target: ToolCallDiffTarget) => void;
  readonly runShellCommand: (command: string) => void;
}

/**
 * Where opening `threadRef` should route. A side chat shows as a tab of its parent, so this opens
 * that tab and returns the parent; any other thread returns `threadRef`.
 */
export function resolveThreadOpenRoute(
  threadRef: ScopedThreadRef,
  thread: Pick<OrchestrationV2ThreadShell, "lineage"> | null,
): ScopedThreadRef {
  const parentThreadId = thread?.lineage.sideChat === true ? thread.lineage.parentThreadId : null;
  if (parentThreadId === null) return threadRef;
  const parentRef = scopeThreadRef(threadRef.environmentId, parentThreadId);
  useRightPanelStore.getState().openThread(parentRef, threadRef.threadId);
  return parentRef;
}

/**
 * Whether `panelRef`'s right panel can show `threadRef` as a tab: a thread of the same environment
 * that is not the one the panel belongs to.
 */
function canOpenThreadInPanel(
  threadRef: ScopedThreadRef,
  panelRef: ScopedThreadRef | null,
): panelRef is ScopedThreadRef {
  if (panelRef === null) return false;
  const host = rightPanelHostRef(panelRef);
  return host.environmentId === threadRef.environmentId && host.threadId !== threadRef.threadId;
}

/**
 * Opens a side chat or subagent where the click asked: as a tab beside `panelRef`, the thread the
 * click happened in, or on the main screen through `navigate`. Returns where it went.
 */
export function openSideThread(input: {
  readonly threadRef: ScopedThreadRef;
  readonly panelRef: ScopedThreadRef | null;
  readonly intent: SideThreadOpenIntent;
  readonly navigate: (threadRef: ScopedThreadRef) => void;
}): SideThreadOpenTarget {
  const { threadRef, panelRef } = input;
  const target = resolveSideThreadOpenTarget({
    preference: getClientSettings().sideThreadOpenTarget,
    intent: input.intent,
    panelAvailable: canOpenThreadInPanel(threadRef, panelRef),
  });
  if (target === "panel" && panelRef !== null) {
    useRightPanelStore.getState().openThread(panelRef, threadRef.threadId);
  } else {
    input.navigate(threadRef);
  }
  return target;
}

/**
 * Opens the read-only view of a linked environment's thread where the click asked: as a tab in
 * `panelRef`'s right panel, or on the main screen, which is also where it goes without a panel.
 */
export function openLinkedThreadRead(input: {
  readonly panelRef: ScopedThreadRef | null;
  readonly target: LinkedThreadTarget;
  readonly intent: SideThreadOpenIntent;
  readonly navigate: ReturnType<typeof useNavigate>;
}) {
  const { panelRef, target } = input;
  const place = resolveSideThreadOpenTarget({
    preference: getClientSettings().sideThreadOpenTarget,
    intent: input.intent,
    panelAvailable: panelRef !== null,
  });
  if (place === "panel" && panelRef !== null) {
    useRightPanelStore.getState().openLinkedThread(panelRef, target);
    return;
  }
  void input.navigate({
    to: "/linked/$viaEnvironmentId/$linkedEnvironmentId/$linkedThreadId",
    params: linkedThreadRouteParams(target),
  });
}
