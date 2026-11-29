// @vitest-environment happy-dom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { ConfirmDialog } from "./ConfirmDialog";
import { fakeModalDialog } from "../test-dialog";

beforeAll(fakeModalDialog);

function setup(open = true) {
  const onConfirm = vi.fn();
  const onCancel = vi.fn();
  render(
    <ConfirmDialog open={open} title="Reset?" message="Changes are lost." confirmLabel="Yes" cancelLabel="No" onConfirm={onConfirm} onCancel={onCancel} />,
  );
  return { onConfirm, onCancel };
}

describe("ConfirmDialog", () => {
  it("is closed while open is false", () => {
    setup(false);
    expect(document.querySelector("dialog")).not.toHaveAttribute("open");
  });

  it("opens modally and focuses the cancel button", () => {
    setup();
    expect(document.querySelector("dialog")).toHaveAttribute("open");
    expect(screen.getByRole("button", { name: "No", hidden: true })).toHaveFocus();
  });

  it("names the dialog by its title and message", () => {
    setup();
    const dialog = document.querySelector("dialog")!;
    expect(dialog).toHaveAccessibleName("Reset?");
    expect(dialog).toHaveAccessibleDescription("Changes are lost.");
  });

  it("confirms and cancels through the buttons", async () => {
    const { onConfirm, onCancel } = setup();
    await userEvent.click(screen.getByRole("button", { name: "Yes", hidden: true }));
    expect(onConfirm).toHaveBeenCalledOnce();
    await userEvent.click(screen.getByRole("button", { name: "No", hidden: true }));
    expect(onCancel).toHaveBeenCalledOnce();
  });

  it("cancels on Esc without closing by itself", () => {
    const { onCancel } = setup();
    const dialog = document.querySelector("dialog")!;
    const event = new Event("cancel", { cancelable: true });
    dialog.dispatchEvent(event);
    expect(onCancel).toHaveBeenCalledOnce();
    expect(event.defaultPrevented).toBe(true);
  });

  it("cancels on a click on the backdrop but not inside the box", async () => {
    const { onCancel } = setup();
    await userEvent.click(screen.getByText("Changes are lost.", { exact: true }));
    expect(onCancel).not.toHaveBeenCalled();
    await userEvent.click(document.querySelector("dialog")!);
    expect(onCancel).toHaveBeenCalledOnce();
  });
});
