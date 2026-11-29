/** happy-dom has no modal <dialog>: model the open attribute so a component's effects are observable. */
export function fakeModalDialog() {
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
  };
}
