import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../App";
import RowMenu, { type RowMenuItem } from "./RowMenu";
import { handleKeydown, useShortcutClaim } from "../shortcuts/shortcuts";

function setup(extra: Partial<Record<string, Partial<RowMenuItem>>> = {}) {
  const ran: string[] = [];
  const item = (label: string): RowMenuItem => ({ label, onSelect: () => ran.push(label), ...extra[label] });
  render(
    <div>
      <p>Outside</p>
      <RowMenu label="Actions for Alpha" items={[item("Rename"), item("Duplicate"), item("Export"), item("Delete")]} />
    </div>,
  );
  return { ran, trigger: screen.getByRole("button", { name: "Actions for Alpha" }) };
}
const menuitem = (name: string) => screen.getByRole("menuitem", { name });

describe("Row menu", () => {
  it("opens on click with the first item focused, and moves with Up, Down, Home and End", async () => {
    const user = userEvent.setup();
    const { trigger } = setup();
    expect(trigger).toHaveAttribute("aria-haspopup", "menu");
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    await user.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("menu", { name: "Actions for Alpha" })).toBeInTheDocument();
    expect(menuitem("Rename")).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    expect(menuitem("Duplicate")).toHaveFocus();
    await user.keyboard("{ArrowUp}{ArrowUp}");
    expect(menuitem("Delete")).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    expect(menuitem("Rename")).toHaveFocus();
    await user.keyboard("{End}");
    expect(menuitem("Delete")).toHaveFocus();
    await user.keyboard("{Home}");
    expect(menuitem("Rename")).toHaveFocus();
  });

  it("opens with Enter from the keyboard", async () => {
    const user = userEvent.setup();
    const { trigger } = setup();
    trigger.focus();
    await user.keyboard("{Enter}");
    expect(menuitem("Rename")).toHaveFocus();
  });

  it("skips disabled items with the arrows and focuses the first enabled one on open", async () => {
    const user = userEvent.setup();
    const { trigger, ran } = setup({ Rename: { disabled: true }, Export: { disabled: true } });
    await user.click(trigger);
    expect(menuitem("Rename")).toBeDisabled();
    expect(menuitem("Duplicate")).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    expect(menuitem("Delete")).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    expect(menuitem("Duplicate")).toHaveFocus();
    await user.keyboard("{End}{Home}");
    expect(menuitem("Duplicate")).toHaveFocus();
    await user.click(menuitem("Export"));
    expect(ran).toEqual([]);
  });

  it("closes on Esc and puts focus back on the ⋯", async () => {
    const user = userEvent.setup();
    const { trigger } = setup();
    await user.click(trigger);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
    expect(trigger).toHaveAttribute("aria-expanded", "false");
  });

  it("closes on a click outside", async () => {
    const user = userEvent.setup();
    const { trigger, ran } = setup();
    await user.click(trigger);
    await user.click(screen.getByText("Outside"));
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(ran).toEqual([]);
  });

  it("runs the chosen item and closes, danger items included", async () => {
    const user = userEvent.setup();
    const { trigger, ran } = setup({ Delete: { danger: true } });
    await user.click(trigger);
    await user.click(menuitem("Duplicate"));
    expect(ran).toEqual(["Duplicate"]);
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    await user.click(trigger);
    await user.keyboard("{End}{Enter}");
    expect(ran).toEqual(["Duplicate", "Delete"]);
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });
});

describe("Shortcuts while a Row menu is open", () => {
  beforeEach(() => localStorage.clear());

  it("pressing 1 in an open menu doesn't change Mode", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.type(await screen.findByRole("textbox", { name: /new campaign name/i }), "Alpha");
    await user.click(screen.getByRole("button", { name: /create campaign/i }));
    await user.click(await screen.findByRole("button", { name: "Open Alpha" }));
    await screen.findByRole("heading", { name: /dashboard/i });
    render(<RowMenu label="Actions for Beta" items={[{ label: "Rename", onSelect: () => {} }]} />);
    await user.click(screen.getByRole("button", { name: "Actions for Beta" }));
    await user.keyboard("1");
    await user.keyboard("{Alt>}1{/Alt}");
    expect(screen.getByRole("heading", { name: /dashboard/i })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /^combat$/i })).not.toBeInTheDocument();
    // Once it closes, the shortcut works again.
    await user.keyboard("{Escape}");
    expect(screen.getByRole("heading", { name: /dashboard/i })).toBeInTheDocument();
    await user.keyboard("{Alt>}1{/Alt}");
    expect(await screen.findByRole("heading", { name: /^combat$/i })).toBeInTheDocument();
  });

  it("doesn't run a panel claim while a menu is open", async () => {
    const user = userEvent.setup();
    const claimed = vi.fn();
    function Panel() {
      useShortcutClaim("Delete", true, claimed);
      return <RowMenu label="Actions for Token" items={[{ label: "Remove", onSelect: () => {} }]} />;
    }
    render(<Panel />);
    window.addEventListener("keydown", handleKeydown);
    try {
      await user.click(screen.getByRole("button", { name: "Actions for Token" }));
      within(screen.getByRole("menu")).getByRole("menuitem", { name: "Remove" }).focus();
      await user.keyboard("{Delete}");
      expect(claimed).not.toHaveBeenCalled();
      await user.keyboard("{Escape}");
      await user.keyboard("{Delete}");
      expect(claimed).toHaveBeenCalledTimes(1);
    } finally {
      window.removeEventListener("keydown", handleKeydown);
    }
  });
});
