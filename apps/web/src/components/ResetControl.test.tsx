// @vitest-environment happy-dom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { PrefsProvider } from "../prefs";
import { ResetControl } from "./ResetControl";
import { fakeModalDialog } from "../test-dialog";

beforeAll(fakeModalDialog);

function setup() {
  const onConfirm = vi.fn();
  render(
    <PrefsProvider>
      <ResetControl label="Reset" title="Reset playground?" message="Lost." onConfirm={onConfirm} />
    </PrefsProvider>,
  );
  return { onConfirm, dialog: () => document.querySelector("dialog")! };
}

describe("ResetControl", () => {
  it("asks first and does not reset on the click alone", async () => {
    const { onConfirm, dialog } = setup();
    expect(dialog()).not.toHaveAttribute("open");
    await userEvent.click(screen.getByRole("button", { name: "Reset" }));
    expect(dialog()).toHaveAttribute("open");
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("resets and closes on confirm", async () => {
    const { onConfirm, dialog } = setup();
    await userEvent.click(screen.getByRole("button", { name: "Reset" }));
    const confirm = dialog().querySelector("button.danger")!;
    await userEvent.click(confirm);
    expect(onConfirm).toHaveBeenCalledOnce();
    expect(dialog()).not.toHaveAttribute("open");
  });

  it("closes without resetting on cancel", async () => {
    const { onConfirm, dialog } = setup();
    await userEvent.click(screen.getByRole("button", { name: "Reset" }));
    await userEvent.click(dialog().querySelector("button:not(.danger)")!);
    expect(onConfirm).not.toHaveBeenCalled();
    expect(dialog()).not.toHaveAttribute("open");
  });
});
