// @vitest-environment happy-dom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PrefsProvider } from "../prefs";
import { createEditor } from "../model/editor";
import { toMermaid } from "../model/mermaid";
import { STARTER_DESIGN } from "../starter";
import { FileMenu } from "./FileMenu";

const editor = createEditor(STARTER_DESIGN);

function setup(clipboard: { writeText: () => Promise<void> } | undefined) {
  Object.defineProperty(navigator, "clipboard", { value: clipboard, configurable: true });
  render(
    <PrefsProvider>
      <FileMenu editor={editor} onLoad={vi.fn()} />
    </PrefsProvider>,
  );
}

afterEach(() => Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true }));

describe("FileMenu Mermaid export", () => {
  it("copies the Design as Mermaid and says so", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    setup({ writeText });
    await userEvent.click(screen.getByRole("button", { name: "Copy as Mermaid" }));
    expect(writeText).toHaveBeenCalledWith(toMermaid(editor.design));
    expect(await screen.findByRole("status")).toHaveTextContent("Mermaid copied.");
  });

  it("says so when the clipboard rejects", async () => {
    setup({ writeText: vi.fn().mockRejectedValue(new Error("denied")) });
    await userEvent.click(screen.getByRole("button", { name: "Copy as Mermaid" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Could not copy to the clipboard.");
  });

  it("says so when the clipboard is unavailable", async () => {
    setup(undefined);
    await userEvent.click(screen.getByRole("button", { name: "Copy as Mermaid" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Could not copy to the clipboard.");
  });
});
