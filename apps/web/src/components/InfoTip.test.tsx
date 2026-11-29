// @vitest-environment happy-dom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { PrefsProvider } from "../prefs";
import { InfoTip } from "./InfoTip";

describe("InfoTip", () => {
  it("shows the help on click and hides it on Escape", async () => {
    render(<PrefsProvider><InfoTip help="What it does" /></PrefsProvider>);
    const button = screen.getByRole("button");
    expect(screen.getByText("What it does", { selector: "span" })).not.toBeVisible();
    await userEvent.click(button);
    expect(button).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("What it does")).toBeVisible();
    await userEvent.keyboard("{Escape}");
    expect(button).toHaveAttribute("aria-expanded", "false");
  });
});
