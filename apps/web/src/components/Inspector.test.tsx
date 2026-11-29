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
    expect(within(panel).getByText("2")).toBeInTheDocument(); // STARTER_DESIGN gives api two instances
    expect(within(panel).getByText("Press play to see live metrics.")).toBeInTheDocument();
  });
});
