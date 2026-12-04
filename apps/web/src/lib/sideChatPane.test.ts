import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { expect, it } from "vite-plus/test";

import {
  selectActiveRightPanelSurface,
  type ThreadRightPanelState,
  useRightPanelStore,
} from "../rightPanelStore";
import { selectThreadRightPanelState } from "../rightPanelStore";
import { findOpenSideChatThreadId, openSideThread, resolveThreadOpenRoute } from "./sideChatPane";

const environmentId = EnvironmentId.make("environment:test");
const mainRef = scopeThreadRef(environmentId, ThreadId.make("main"));
const sideChatRef = scopeThreadRef(environmentId, ThreadId.make("side-chat"));

it("routes a side chat to its parent with the side chat tab active", () => {
  useRightPanelStore.setState(useRightPanelStore.getInitialState());
  const route = resolveThreadOpenRoute(sideChatRef, {
    lineage: { sideChat: true, parentThreadId: mainRef.threadId } as never,
  });

  expect(route).toEqual(mainRef);
  expect(
    selectActiveRightPanelSurface(useRightPanelStore.getState().byThreadKey, mainRef)?.id,
  ).toBe("thread:side-chat");
  expect(
    resolveThreadOpenRoute(mainRef, {
      lineage: { sideChat: false, parentThreadId: null } as never,
    }),
  ).toBe(mainRef);
});

it("opens a side thread beside the thread the click was in, or in its place", () => {
  useRightPanelStore.setState(useRightPanelStore.getInitialState());
  const navigated: unknown[] = [];
  const open = (
    input: Pick<Parameters<typeof openSideThread>[0], "threadRef" | "panelRef" | "intent">,
  ) => openSideThread({ ...input, navigate: (ref) => void navigated.push(ref) });
  const surfaces = () =>
    selectThreadRightPanelState(useRightPanelStore.getState().byThreadKey, mainRef).surfaces;

  expect(open({ threadRef: sideChatRef, panelRef: mainRef, intent: "primary" })).toBe("panel");
  expect(surfaces().map((surface) => surface.id)).toEqual(["thread:side-chat"]);
  expect(navigated).toEqual([]);

  expect(open({ threadRef: sideChatRef, panelRef: mainRef, intent: "alternate" })).toBe("main");
  expect(navigated).toEqual([sideChatRef]);

  // No panel shows a thread beside itself, of another environment, or where there is none.
  const elsewhere = scopeThreadRef(EnvironmentId.make("environment:other"), sideChatRef.threadId);
  expect(open({ threadRef: mainRef, panelRef: mainRef, intent: "panel" })).toBe("main");
  expect(open({ threadRef: elsewhere, panelRef: mainRef, intent: "panel" })).toBe("main");
  expect(open({ threadRef: sideChatRef, panelRef: null, intent: "panel" })).toBe("main");
  expect(navigated).toEqual([sideChatRef, mainRef, elsewhere, sideChatRef]);
  expect(surfaces()).toHaveLength(1);
});

it("finds an active or open live side chat of the parent thread and ignores others", () => {
  const otherSideChatRef = scopeThreadRef(environmentId, ThreadId.make("side-chat-2"));
  const subagentRef = scopeThreadRef(environmentId, ThreadId.make("subagent"));
  const deletedSideChatRef = scopeThreadRef(environmentId, ThreadId.make("deleted-side-chat"));
  const foreignSideChatRef = scopeThreadRef(environmentId, ThreadId.make("foreign-side-chat"));
  const shells = new Map<
    string,
    { deletedAt: string | null; lineage: { sideChat?: boolean; parentThreadId: ThreadId | null } }
  >([
    [
      sideChatRef.threadId,
      { deletedAt: null, lineage: { sideChat: true, parentThreadId: mainRef.threadId } },
    ],
    [
      otherSideChatRef.threadId,
      { deletedAt: null, lineage: { sideChat: true, parentThreadId: mainRef.threadId } },
    ],
    [
      subagentRef.threadId,
      { deletedAt: null, lineage: { sideChat: false, parentThreadId: mainRef.threadId } },
    ],
    [
      deletedSideChatRef.threadId,
      {
        deletedAt: "2026-01-01T00:00:00.000Z",
        lineage: { sideChat: true, parentThreadId: mainRef.threadId },
      },
    ],
    [
      foreignSideChatRef.threadId,
      { deletedAt: null, lineage: { sideChat: true, parentThreadId: ThreadId.make("other-main") } },
    ],
  ]);
  const readThread = (ref: typeof mainRef) => (shells.get(ref.threadId) ?? null) as never;
  const find = (panelState: ThreadRightPanelState) =>
    findOpenSideChatThreadId({ parentRef: mainRef, panelState, readThread });

  expect(
    find({
      isOpen: true,
      activeSurfaceId: `thread:${sideChatRef.threadId}`,
      surfaces: [
        { id: "diff", kind: "diff" },
        { id: `thread:${sideChatRef.threadId}`, kind: "thread", threadId: sideChatRef.threadId },
      ],
    }),
  ).toBe(sideChatRef.threadId);

  // A dismissed sheet still keeps its active side chat ready for a second quote.
  expect(
    find({
      isOpen: false,
      activeSurfaceId: `thread:${sideChatRef.threadId}`,
      surfaces: [
        { id: `thread:${sideChatRef.threadId}`, kind: "thread", threadId: sideChatRef.threadId },
      ],
    }),
  ).toBe(sideChatRef.threadId);

  // When the panel is visible on another tab, fall back to the last live side chat of the parent.
  expect(
    find({
      isOpen: true,
      activeSurfaceId: "diff",
      surfaces: [
        { id: `thread:${sideChatRef.threadId}`, kind: "thread", threadId: sideChatRef.threadId },
        {
          id: `thread:${otherSideChatRef.threadId}`,
          kind: "thread",
          threadId: otherSideChatRef.threadId,
        },
        { id: `thread:${subagentRef.threadId}`, kind: "thread", threadId: subagentRef.threadId },
        {
          id: `thread:${deletedSideChatRef.threadId}`,
          kind: "thread",
          threadId: deletedSideChatRef.threadId,
        },
        {
          id: `thread:${foreignSideChatRef.threadId}`,
          kind: "thread",
          threadId: foreignSideChatRef.threadId,
        },
        { id: "diff", kind: "diff" },
      ],
    }),
  ).toBe(otherSideChatRef.threadId);

  // Closed on a non-side-chat tab or empty returns null so a fresh side chat can start.
  expect(
    find({
      isOpen: false,
      activeSurfaceId: "diff",
      surfaces: [
        { id: `thread:${sideChatRef.threadId}`, kind: "thread", threadId: sideChatRef.threadId },
        { id: "diff", kind: "diff" },
      ],
    }),
  ).toBeNull();
  expect(find({ isOpen: true, activeSurfaceId: null, surfaces: [] })).toBeNull();
});
