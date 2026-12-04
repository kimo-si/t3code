import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import {
  registerSettleAndAdvance,
  settleAndAdvance,
  settleThreadsAndAdvance,
} from "./settleAndAdvance";

const threadRef = scopeThreadRef(
  EnvironmentId.make("environment-local"),
  ThreadId.make("thread-1"),
);
const secondThreadRef = scopeThreadRef(
  EnvironmentId.make("environment-local"),
  ThreadId.make("thread-2"),
);

describe("settleAndAdvance", () => {
  it("keeps a remounted sidebar's handler when the old one unmounts late", () => {
    const settledBy: string[] = [];
    const unregisterOld = registerSettleAndAdvance(() => settledBy.push("old"));
    const unregisterNew = registerSettleAndAdvance(() => settledBy.push("new"));
    unregisterOld();

    expect(settleAndAdvance(threadRef)).toBe(true);
    expect(settledBy).toEqual(["new"]);
    unregisterNew();
    expect(settleAndAdvance(threadRef)).toBe(false);
  });

  it("passes the co-settling thread keys when settling multiple threads", () => {
    const calls: Array<{ threadId: string; coSettlingKeys?: ReadonlyArray<string> }> = [];
    const unregister = registerSettleAndAdvance((ref, opts) => {
      calls.push({
        threadId: ref.threadId,
        ...(opts?.coSettlingKeys ? { coSettlingKeys: [...opts.coSettlingKeys] } : {}),
      });
    });

    expect(settleThreadsAndAdvance([])).toBe(false);
    expect(settleThreadsAndAdvance([threadRef, secondThreadRef])).toBe(true);
    expect(calls).toEqual([
      {
        threadId: "thread-1",
        coSettlingKeys: ["environment-local:thread-1", "environment-local:thread-2"],
      },
      {
        threadId: "thread-2",
        coSettlingKeys: ["environment-local:thread-1", "environment-local:thread-2"],
      },
    ]);

    unregister();
    expect(settleThreadsAndAdvance([threadRef])).toBe(false);
  });
});
