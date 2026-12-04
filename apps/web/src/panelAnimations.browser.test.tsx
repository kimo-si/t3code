import { describe, expect, it, vi } from "vite-plus/test";

import { act, fakeTimers, render } from "../test/render";
import { usePanelPresence } from "./panelAnimations";

function Probe(props: {
  readonly open: boolean;
  readonly value: string | null;
  readonly animated: boolean;
  readonly durationMs?: number;
}) {
  const { present, value } = usePanelPresence(
    props.open,
    props.value,
    props.animated,
    "thread-1",
    props.durationMs ?? 250,
  );
  return <output>{present ? `present:${value ?? "none"}` : "unmounted"}</output>;
}

describe("usePanelPresence", () => {
  it("keeps a closing panel mounted through the exit settle buffer and cancels on reopen", async () => {
    await using screen = await render(<Probe open value="panel-a" animated durationMs={250} />, {
      // Bare hook probe; nothing here navigates.
      router: false,
    });
    using _timers = fakeTimers();

    await expect.element(screen.getByText("present:panel-a")).toBeInTheDocument();

    await screen.rerender(<Probe open={false} value="panel-a" animated durationMs={250} />);
    await act(() => vi.advanceTimersByTime(250));
    await expect.element(screen.getByText("present:panel-a")).toBeInTheDocument();

    await act(() => vi.advanceTimersByTime(31));
    await expect.element(screen.getByText("present:panel-a")).toBeInTheDocument();

    await act(() => vi.advanceTimersByTime(1));
    await expect.element(screen.getByText("unmounted")).toBeInTheDocument();

    await screen.rerender(<Probe open value="panel-b" animated durationMs={250} />);
    await expect.element(screen.getByText("present:panel-b")).toBeInTheDocument();

    await screen.rerender(<Probe open={false} value="panel-b" animated durationMs={250} />);
    await act(() => vi.advanceTimersByTime(200));
    await expect.element(screen.getByText("present:panel-b")).toBeInTheDocument();

    await screen.rerender(<Probe open value="panel-b" animated durationMs={250} />);
    await act(() => vi.advanceTimersByTime(200));
    await expect.element(screen.getByText("present:panel-b")).toBeInTheDocument();
  });

  it("unmounts immediately when animations are disabled", async () => {
    await using screen = await render(<Probe open value="panel-a" animated={false} />, {
      // Bare hook probe; nothing here navigates.
      router: false,
    });

    await expect.element(screen.getByText("present:panel-a")).toBeInTheDocument();
    await screen.rerender(<Probe open={false} value="panel-a" animated={false} />);
    await expect.element(screen.getByText("unmounted")).toBeInTheDocument();
  });
});
