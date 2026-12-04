import type { ScopedThreadRef } from "@t3tools/contracts";

type SettleAndAdvance = (
  threadRef: ScopedThreadRef,
  opts?: { readonly coSettlingKeys?: ReadonlySet<string> },
) => void;

let registeredSettleAndAdvance: SettleAndAdvance | null = null;

export function registerSettleAndAdvance(handler: SettleAndAdvance): () => void {
  registeredSettleAndAdvance = handler;
  return () => {
    if (registeredSettleAndAdvance === handler) registeredSettleAndAdvance = null;
  };
}

/** False means no sidebar is mounted; settle in place. */
export function settleAndAdvance(threadRef: ScopedThreadRef): boolean {
  if (!registeredSettleAndAdvance) return false;
  registeredSettleAndAdvance(threadRef);
  return true;
}

/** False means no sidebar is mounted; caller settles in place. */
export function settleThreadsAndAdvance(threadRefs: ReadonlyArray<ScopedThreadRef>): boolean {
  if (!registeredSettleAndAdvance || threadRefs.length === 0) return false;
  const coSettlingKeys = new Set(
    threadRefs.map((threadRef) => `${threadRef.environmentId}:${threadRef.threadId}`),
  );
  for (const threadRef of threadRefs) {
    registeredSettleAndAdvance(threadRef, { coSettlingKeys });
  }
  return true;
}
