// @vitest-environment happy-dom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { Tabs } from "./Tabs";

const IDS = ["a", "b", "c"] as const;

function Harness() {
  const [selected, setSelected] = useState<(typeof IDS)[number]>("a");
  return <Tabs<(typeof IDS)[number]> prefix="t" ids={IDS} selected={selected} onSelect={setSelected} label={(id) => id.toUpperCase()} />;
}

describe("Tabs", () => {
  it("has one tab stop and moves with the arrows, wrapping around", async () => {
    render(<Harness />);
    expect(screen.getByRole("tab", { name: "B" })).toHaveAttribute("tabindex", "-1");
    await userEvent.tab();
    expect(screen.getByRole("tab", { name: "A" })).toHaveFocus();
    await userEvent.keyboard("{ArrowLeft}");
    expect(screen.getByRole("tab", { name: "C", selected: true })).toHaveFocus();
    await userEvent.keyboard("{Home}");
    expect(screen.getByRole("tab", { name: "A", selected: true })).toHaveFocus();
  });
});
