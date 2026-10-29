// @vitest-environment happy-dom
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PrefsProvider } from "../prefs";
import { createEditor, type EditorState } from "../model/editor";
import { summaryOf } from "../model/component-summary";
import { STARTER_DESIGN } from "../starter";
import { Inspector } from "./Inspector";

beforeEach(() => localStorage.setItem("sysbox.locale", "en"));

function setup(selected: string) {
  const base = createEditor(STARTER_DESIGN);
  const editor: EditorState = { ...base, selection: { kind: "component", id: selected } };
  render(
    <PrefsProvider>
      <Inspector editor={editor} dispatch={vi.fn()} history={[]} warnings={[]} />
    </PrefsProvider>,
  );
  return editor;
}

describe("Inspector", () => {
  it("shows the capacity of a Service in the Metrics tab before the simulation runs", async () => {
    const editor = setup("api");
    const component = editor.design.components.find((c) => c.id === "api")!;
    await userEvent.click(screen.getByRole("tab", { name: "Metrics" }));
    const panel = screen.getByRole("tabpanel");
    expect(within(panel).getByText("Capacity")).toBeInTheDocument();
    expect(within(panel).getByText(summaryOf(component))).toBeInTheDocument();
    expect(within(panel).getByText("Instances")).toBeInTheDocument();
    expect(within(panel).getByText("3")).toBeInTheDocument(); // STARTER_DESIGN gives api three instances
    expect(within(panel).getByText("Press play to see live metrics.")).toBeInTheDocument();
  });

  it("offers the settings the Diagnosis levers point to, sends them as Component parameters and flags values out of range", async () => {
    const base = createEditor(STARTER_DESIGN);
    const editor: EditorState = { ...base, selection: { kind: "component", id: "api" } };
    const dispatch = vi.fn();
    render(
      <PrefsProvider>
        <Inspector editor={editor} dispatch={dispatch} history={[]} warnings={[]} />
      </PrefsProvider>,
    );
    await userEvent.click(screen.getByText("Advanced"));
    await userEvent.type(screen.getByLabelText(/Autoscale up to/), "8");
    expect(dispatch).toHaveBeenLastCalledWith({ type: "set-params", id: "api", patch: { autoscale: { maxInstances: 8 } } });
    await userEvent.type(screen.getByLabelText(/Max connections/), "0");
    expect(screen.getByText("Must be at least 1.")).toBeInTheDocument();
  });
});
