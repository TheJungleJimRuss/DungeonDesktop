import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "./App";
import { resetRolls, setRng } from "./dice/roller";
import { seqRng } from "./dice/dice";
import { setMonsterSource } from "./srd/monsters";
import { FIXTURE_MONSTERS } from "./srd/fixtures";

/** Spec 0019 ticket 01: copies of one monster share an initiative slot. */

type User = ReturnType<typeof userEvent.setup>;

async function startCombat(user: User) {
  await user.type(await screen.findByRole("textbox", { name: /new campaign name/i }), "Alpha");
  await user.click(screen.getByRole("button", { name: /create campaign/i }));
  await screen.findByText("Alpha");
  await user.click(within(screen.getByRole("listitem", { name: "Alpha" })).getByRole("button", { name: /open/i }));
  await screen.findByRole("heading", { name: /dashboard/i });
  await user.keyboard("{Alt>}1{/Alt}");
  const p = await screen.findByRole("region", { name: "Initiative" });
  await user.click(within(p).getByRole("button", { name: /start encounter/i }));
  await screen.findByRole("button", { name: /end encounter/i });
  return p;
}
async function addMonster(user: User, query: string, name: string) {
  const box = screen.getByRole("searchbox", { name: /search monsters/i });
  await user.clear(box);
  await user.type(box, query);
  await user.click(await screen.findByRole("button", { name: `Add ${name}` }));
}
const slots = () => [...screen.getByRole("list", { name: /initiative order/i }).querySelectorAll(":scope > li")].map((li) => li.getAttribute("aria-label"));
const active = () => screen.getByRole("list", { name: /initiative order/i }).querySelector(":scope > [aria-current=true]")?.getAttribute("aria-label");
const group = () => screen.getByRole("listitem", { name: "Goblin Warrior ×2" });

beforeEach(() => { localStorage.clear(); setMonsterSource(async () => FIXTURE_MONSTERS); });
afterEach(() => { setMonsterSource(null); resetRolls(); });

describe("Monster groups in the tracker", () => {
  it("shows two copies as one group row with two members and one initiative box", async () => {
    const user = userEvent.setup();
    render(<App />);
    await startCombat(user);
    await addMonster(user, "goblin", "Goblin Warrior");
    await waitFor(() => expect(slots()).toEqual(["Goblin Warrior"])); // a lone monster is an ordinary row
    await addMonster(user, "goblin", "Goblin Warrior");
    await waitFor(() => expect(slots()).toEqual(["Goblin Warrior ×2"]));
    const g = within(group());
    expect(g.getAllByRole("listitem").map((li) => li.getAttribute("aria-label"))).toEqual(["Goblin Warrior 1", "Goblin Warrior 2"]);
    expect(g.getAllByLabelText(/^Initiative /)).toHaveLength(1);
    expect(g.getByLabelText("Initiative Goblin Warrior ×2")).toBeInTheDocument();
  });

  it("never groups different monsters or ad-hoc entries", async () => {
    const user = userEvent.setup();
    render(<App />);
    await startCombat(user);
    await addMonster(user, "goblin", "Goblin Warrior");
    await addMonster(user, "owlbear", "Owlbear");
    await user.type(screen.getByLabelText("Ad-hoc name"), "Bandit");
    await user.click(screen.getByRole("button", { name: /add ad-hoc/i }));
    await waitFor(() => expect(slots()).toEqual(["Goblin Warrior", "Owlbear", "Bandit"]));
  });

  it("rolls once for the group, steps past it in one press and skips it when all are defeated", async () => {
    setRng(seqRng([0.5, 0.0])); // goblin dex +2: first roll 11 + 2 = 13 (a second roll would give 3)
    const user = userEvent.setup();
    render(<App />);
    const p = await startCombat(user);
    await addMonster(user, "goblin", "Goblin Warrior");
    await addMonster(user, "goblin", "Goblin Warrior");
    await user.type(screen.getByLabelText("Ad-hoc name"), "Bandit");
    await user.type(screen.getByLabelText("Ad-hoc initiative"), "10");
    await user.type(screen.getByLabelText("Ad-hoc HP"), "11");
    await user.click(screen.getByRole("button", { name: /add ad-hoc/i }));
    await user.click(within(p).getByRole("button", { name: /roll monster initiative/i }));
    await waitFor(() => expect(screen.getByLabelText("Initiative Goblin Warrior ×2")).toHaveValue(13));
    await waitFor(() => expect(slots()).toEqual(["Goblin Warrior ×2", "Bandit"]));
    expect(active()).toBe("Goblin Warrior ×2");

    await user.click(within(p).getByRole("button", { name: "Next turn" }));
    await waitFor(() => expect(active()).toBe("Bandit"));
    await user.click(within(p).getByRole("button", { name: "Next turn" }));
    await waitFor(() => expect(active()).toBe("Goblin Warrior ×2"));
    await screen.findByText("Round 2");
    await user.click(within(p).getByRole("button", { name: "Previous turn" }));
    await waitFor(() => expect(active()).toBe("Bandit"));

    // Defeat both Goblins: the group is passed over.
    for (const n of ["Goblin Warrior 1", "Goblin Warrior 2"]) {
      const m = within(screen.getByRole("listitem", { name: n }));
      const expand = screen.queryByRole("button", { name: "Expand Goblin Warrior ×2" });
      if (expand) await user.click(expand);
      await user.type(m.getByLabelText(`Amount ${n}`), "99");
      await user.click(m.getByRole("button", { name: `Damage ${n}` }));
    }
    await waitFor(() => expect(screen.getByRole("listitem", { name: "Goblin Warrior 2" })).toHaveClass("defeated"));
    await user.click(within(p).getByRole("button", { name: "Next turn" }));
    await user.click(within(p).getByRole("button", { name: "Next turn" }));
    await waitFor(() => expect(active()).toBe("Bandit"));
    await screen.findByText("Round 3");
  });

  it("damaging one member leaves the others unchanged, and a copy added later joins the group's number", async () => {
    const user = userEvent.setup();
    render(<App />);
    const p = await startCombat(user);
    await addMonster(user, "goblin", "Goblin Warrior");
    await addMonster(user, "goblin", "Goblin Warrior");
    await user.type(await screen.findByLabelText("Initiative Goblin Warrior ×2"), "14{Enter}");
    // The group is the active turn, so its members are open.
    const one = within(screen.getByRole("listitem", { name: "Goblin Warrior 1" }));
    await user.type(one.getByLabelText("Amount Goblin Warrior 1"), "3");
    await user.click(one.getByRole("button", { name: "Damage Goblin Warrior 1" }));
    await waitFor(() => expect(one.getByLabelText("HP Goblin Warrior 1")).toHaveTextContent("HP 4/7"));
    expect(within(screen.getByRole("listitem", { name: "Goblin Warrior 2" })).getByLabelText("HP Goblin Warrior 2")).toHaveTextContent("HP 7/7");

    await addMonster(user, "goblin", "Goblin Warrior");
    await waitFor(() => expect(screen.getByRole("listitem", { name: "Goblin Warrior ×3" })).toBeInTheDocument());
    expect(screen.getByLabelText("Initiative Goblin Warrior ×3")).toHaveValue(14);
    expect(within(p).queryByRole("status", { name: "Missing initiative" })).toBeNull();
  });
  async function menuItem(user: User, label: string, item: string) {
    await user.click(screen.getByRole("button", { name: `Actions for ${label}` }));
    await user.click(await screen.findByRole("menuitem", { name: item }));
  }
  async function twoGoblinsAndBandit(user: User) {
    const p = await startCombat(user);
    await addMonster(user, "goblin", "Goblin Warrior");
    await addMonster(user, "goblin", "Goblin Warrior");
    await user.type(screen.getByLabelText("Ad-hoc name"), "Bandit");
    await user.type(screen.getByLabelText("Ad-hoc initiative"), "10");
    await user.type(screen.getByLabelText("Ad-hoc HP"), "11");
    await user.click(screen.getByRole("button", { name: /add ad-hoc/i }));
    await user.type(await screen.findByLabelText("Initiative Goblin Warrior ×2"), "14{Enter}");
    await waitFor(() => expect(slots()).toEqual(["Goblin Warrior ×2", "Bandit"]));
    return p;
  }

  it("Own initiative splits a member into its own row; Rejoin group puts it back with the group's number", async () => {
    const user = userEvent.setup();
    render(<App />);
    const p = await twoGoblinsAndBandit(user);
    await menuItem(user, "Goblin Warrior 2", "Own initiative");
    await waitFor(() => expect(slots()).toEqual(["Goblin Warrior 1", "Goblin Warrior 2", "Bandit"]));
    expect(screen.getByLabelText("Initiative Goblin Warrior 2")).toHaveValue(14);
    // It rolls and changes alone.
    await user.clear(screen.getByLabelText("Initiative Goblin Warrior 2"));
    await user.type(screen.getByLabelText("Initiative Goblin Warrior 2"), "5{Enter}");
    await waitFor(() => expect(slots()).toEqual(["Goblin Warrior 1", "Bandit", "Goblin Warrior 2"]));
    expect(screen.getByLabelText("Initiative Goblin Warrior 1")).toHaveValue(14);
    // The lone one has no Own initiative; the split one can rejoin.
    await user.click(screen.getByRole("button", { name: "Actions for Goblin Warrior 1" }));
    expect(screen.queryByRole("menuitem", { name: "Own initiative" })).toBeNull();
    expect(screen.queryByRole("menuitem", { name: "Rejoin group" })).toBeNull();
    await user.keyboard("{Escape}");
    await menuItem(user, "Goblin Warrior 2", "Rejoin group");
    await waitFor(() => expect(slots()).toEqual(["Goblin Warrior ×2", "Bandit"]));
    expect(screen.getByLabelText("Initiative Goblin Warrior ×2")).toHaveValue(14);
    expect(within(p).queryByRole("status", { name: "Missing initiative" })).toBeNull();
  });

  it("Roll monster initiative rolls a split-out member separately", async () => {
    setRng(seqRng([0.5, 0.0, 0.0])); // group 11+2 = 13, then the split one 1+2 = 3
    const user = userEvent.setup();
    render(<App />);
    const p = await twoGoblinsAndBandit(user);
    await menuItem(user, "Goblin Warrior 2", "Own initiative");
    await waitFor(() => expect(slots()).toHaveLength(3));
    await user.click(within(p).getByRole("button", { name: /roll monster initiative/i }));
    await waitFor(() => expect(screen.getByLabelText("Initiative Goblin Warrior 1")).toHaveValue(13));
    await waitFor(() => expect(screen.getByLabelText("Initiative Goblin Warrior 2")).toHaveValue(3));
    await waitFor(() => expect(slots()).toEqual(["Goblin Warrior 1", "Bandit", "Goblin Warrior 2"]));
  });

  it("Remove group removes the grouped members and leaves split-out ones", async () => {
    const user = userEvent.setup();
    render(<App />);
    await startCombat(user);
    for (let i = 0; i < 3; i++) await addMonster(user, "goblin", "Goblin Warrior");
    await waitFor(() => expect(slots()).toEqual(["Goblin Warrior ×3"]));
    await menuItem(user, "Goblin Warrior 3", "Own initiative");
    await waitFor(() => expect(slots()).toEqual(["Goblin Warrior ×2", "Goblin Warrior 3"]));
    await menuItem(user, "Goblin Warrior ×2", "Remove group");
    await waitFor(() => expect(slots()).toEqual(["Goblin Warrior 3"]));
  });

  it("removing members down to one turns the group into an ordinary row, and Move up/down moves a tied group as one", async () => {
    const user = userEvent.setup();
    render(<App />);
    await twoGoblinsAndBandit(user);
    await user.clear(screen.getByLabelText("Initiative Bandit"));
    await user.type(screen.getByLabelText("Initiative Bandit"), "14{Enter}");
    await waitFor(() => expect(slots()).toEqual(["Goblin Warrior ×2", "Bandit"]));
    await menuItem(user, "Goblin Warrior ×2", "Move down");
    await waitFor(() => expect(slots()).toEqual(["Bandit", "Goblin Warrior ×2"]));
    await menuItem(user, "Goblin Warrior 1", "Remove");
    await waitFor(() => expect(slots()).toEqual(["Bandit", "Goblin Warrior 2"]));
  });

  it("an opened group stays open when its first member is removed or split out", async () => {
    const user = userEvent.setup();
    render(<App />);
    const p = await twoGoblinsAndBandit(user);
    await addMonster(user, "goblin", "Goblin Warrior");
    await waitFor(() => expect(slots()).toEqual(["Goblin Warrior ×3", "Bandit"]));
    await user.click(within(p).getByRole("button", { name: "Next turn" }));
    await waitFor(() => expect(active()).toBe("Bandit"));
    await user.click(await screen.findByRole("button", { name: "Expand Goblin Warrior ×3" }));
    await screen.findByRole("button", { name: "Collapse Goblin Warrior ×3" });
    await menuItem(user, "Goblin Warrior 1", "Remove");
    await waitFor(() => expect(slots()).toEqual(["Goblin Warrior ×2", "Bandit"]));
    expect(screen.getByRole("button", { name: "Collapse Goblin Warrior ×2" })).toBeInTheDocument();
    await menuItem(user, "Goblin Warrior 2", "Own initiative");
    await waitFor(() => expect(slots()).toContain("Goblin Warrior 2"));
    expect(slots()).toContain("Goblin Warrior 3");
  });

  it("in remove-at-0-HP mode a defeated member leaves its group", async () => {
    const user = userEvent.setup();
    render(<App />);
    await startCombat(user);
    for (let i = 0; i < 3; i++) await addMonster(user, "goblin", "Goblin Warrior");
    await waitFor(() => expect(slots()).toEqual(["Goblin Warrior ×3"]));
    await user.click(screen.getByRole("checkbox", { name: /remove defeated combatants/i }));
    await user.type(screen.getByLabelText("Initiative Goblin Warrior ×3"), "14{Enter}");
    const m = within(screen.getByRole("listitem", { name: "Goblin Warrior 2" }));
    await user.type(m.getByLabelText("Amount Goblin Warrior 2"), "99");
    await user.click(m.getByRole("button", { name: "Damage Goblin Warrior 2" }));
    await waitFor(() => expect(slots()).toEqual(["Goblin Warrior ×2"]));
    expect(screen.queryByRole("listitem", { name: "Goblin Warrior 2" })).toBeNull();
  });
});
