import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "./App";
import { setMonsterSource } from "./srd/monsters";
import { FIXTURE_MONSTERS } from "./srd/fixtures";
import { exportCampaign, listCampaigns } from "./storage";
import { addPartyMember } from "./storage/party";

type User = ReturnType<typeof userEvent.setup>;

async function openCombat(user: User) {
  await user.type(await screen.findByRole("textbox", { name: /new campaign name/i }), "Alpha");
  await user.click(screen.getByRole("button", { name: /create campaign/i }));
  await screen.findByText("Alpha");
  await user.click(within(screen.getByRole("listitem", { name: "Alpha" })).getByRole("button", { name: /open/i }));
  await screen.findByRole("heading", { name: /dashboard/i });
  await user.keyboard("{Alt>}1{/Alt}");
  await screen.findByRole("heading", { name: /^combat$/i });
  return screen.findByRole("region", { name: "Initiative" });
}
/** Every row, group members included (a group row is "Name ×N" and lists its members). */
const order = () => within(screen.getByRole("list", { name: /initiative order/i })).getAllByRole("listitem").map((li) => li.getAttribute("aria-label"));
const topRows = () => [...screen.getByRole("list", { name: /initiative order/i }).querySelectorAll(":scope > li")].map((li) => li.getAttribute("aria-label"));
async function addMonster(user: User, query: string, name: string) {
  const box = screen.getByRole("searchbox", { name: /search monsters/i });
  await user.clear(box);
  await user.type(box, query);
  await user.click(await screen.findByRole("button", { name: `Add ${name}` }));
}

beforeEach(() => { localStorage.clear(); setMonsterSource(async () => FIXTURE_MONSTERS); });
afterEach(() => setMonsterSource(null));

describe("saved encounters", () => {
  it("has a Save encounter button in the tracker's top row that explains, saves and confirms", async () => {
    const user = userEvent.setup();
    render(<App />);
    const p = await openCombat(user);
    const id = (await listCampaigns())[0].id;
    await user.click(within(p).getByRole("button", { name: /start encounter/i }));
    const end = await screen.findByRole("button", { name: /end encounter/i });
    const save = screen.getByRole("button", { name: "Save encounter" });
    expect(save.parentElement).toBe(end.parentElement);

    await user.click(save);
    expect(screen.getByRole("status", { name: "Save encounter" })).toHaveTextContent(/add a monster or ad-hoc combatant/i);

    await addMonster(user, "goblin", "Goblin Warrior");
    const field = await screen.findByLabelText("Saved encounter name");
    expect(field).toHaveFocus();
    await user.type(field, "Ambush{Enter}");
    await waitFor(async () => expect((await exportCampaign(id))!.collections.savedEncounters).toHaveLength(1));
    expect(await screen.findByRole("status", { name: "Save encounter" })).toHaveTextContent(/saved "Ambush"/i);
    expect(screen.queryByLabelText("Saved encounter name")).toBeNull();
  });

  it("saves a composition, lists, renames, loads into a fresh Encounter with the Party, deletes, and exports", async () => {
    const user = userEvent.setup();
    render(<App />);
    const p = await openCombat(user);
    const id = (await listCampaigns())[0].id;
    await addPartyMember(id, { name: "Thia", class: "Fighter", level: 3, ac: 16, maxHp: 28, passivePerception: 12, notes: "" });
    await user.click(within(p).getByRole("button", { name: /start encounter/i }));
    await screen.findByRole("button", { name: /end encounter/i });
    await addMonster(user, "goblin", "Goblin Warrior");
    await screen.findByRole("listitem", { name: /Goblin Warrior/ });
    await addMonster(user, "goblin", "Goblin Warrior");
    await waitFor(() => expect(order().filter((n) => n?.startsWith("Goblin Warrior"))).toHaveLength(3));
    await screen.findByRole("option", { name: "Thia" });
    await user.selectOptions(screen.getByRole("combobox", { name: "Add Party member" }), "Thia");
    await user.type(screen.getByLabelText("Ad-hoc name"), "Bandit");
    await user.type(screen.getByLabelText("Ad-hoc HP"), "11");
    await user.click(screen.getByRole("button", { name: /add ad-hoc/i }));
    await user.type(screen.getByLabelText("Initiative Thia"), "17{Enter}");

    await user.click(screen.getByRole("button", { name: "Save encounter" }));
    await user.type(screen.getByLabelText("Saved encounter name"), "Goblin ambush");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect((await exportCampaign(id))!.collections.savedEncounters).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: /end encounter/i }));
    await user.click(await screen.findByRole("button", { name: /yes, end it/i }));
    await user.click(await screen.findByRole("button", { name: /end without xp/i }, { timeout: 4000 }));

    const saved = await screen.findByRole("list", { name: /saved encounters/i });
    const item = within(saved).getByRole("listitem", { name: "Goblin ambush" });
    expect(item).toHaveTextContent(/Goblin Warrior ×2/);

    await user.click(within(item).getByRole("button", { name: "Actions for Goblin ambush" }));
    await user.click(within(item).getByRole("menuitem", { name: "Rename" }));
    const box = screen.getByLabelText("New name for Goblin ambush");
    await user.clear(box);
    await user.type(box, "Ambush{Enter}");
    await user.click(within(await screen.findByRole("listitem", { name: "Ambush" })).getByRole("button", { name: /^load/i }));
    await waitFor(() => expect(order().sort()).toEqual(["Bandit", "Goblin Warrior 1", "Goblin Warrior 2", "Goblin Warrior ×2", "Thia"]));
    // Fresh state: no initiative carried over.
    expect(screen.getByLabelText("Initiative Thia")).toHaveValue(null);
    expect(screen.getByLabelText("Initiative Goblin Warrior ×2")).toHaveValue(null);

    await user.click(screen.getByRole("button", { name: /end encounter/i }));
    await user.click(await screen.findByRole("button", { name: /yes, end it/i }));
    await user.click(await screen.findByRole("button", { name: /end without xp/i }, { timeout: 4000 }));
    await user.click(within(await screen.findByRole("listitem", { name: "Ambush" })).getByRole("button", { name: "Actions for Ambush" }));
    await user.click(within(screen.getByRole("listitem", { name: "Ambush" })).getByRole("menuitem", { name: "Delete" }));
    await waitFor(() => expect(screen.queryByRole("listitem", { name: "Ambush" })).not.toBeInTheDocument());
    expect((await exportCampaign(id))!.collections.savedEncounters).toHaveLength(0);
  });

  it("Save then Load keeps a split-out copy split", async () => {
    const user = userEvent.setup();
    render(<App />);
    const p = await openCombat(user);
    await user.click(within(p).getByRole("button", { name: /start encounter/i }));
    await screen.findByRole("button", { name: /end encounter/i });
    for (let i = 0; i < 3; i++) await addMonster(user, "goblin", "Goblin Warrior");
    await screen.findByRole("listitem", { name: "Goblin Warrior ×3" });
    await user.click(screen.getByRole("button", { name: "Actions for Goblin Warrior 2" }));
    await user.click(screen.getByRole("menuitem", { name: "Own initiative" }));
    await screen.findByRole("listitem", { name: "Goblin Warrior ×2" });
    await user.click(screen.getByRole("button", { name: "Save encounter" }));
    await user.type(screen.getByLabelText("Saved encounter name"), "Pack");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByRole("status", { name: "Save encounter" });
    await user.click(screen.getByRole("button", { name: /end encounter/i }));
    await user.click(await screen.findByRole("button", { name: /yes, end it/i }));
    await user.click(await screen.findByRole("button", { name: /^load/i }, { timeout: 4000 }));
    await waitFor(() => expect(topRows()).toEqual(["Goblin Warrior ×2", "Goblin Warrior 3"]));
  });
});

import { type SavedMember, compositionOf, encounterFrom, combatantForLink, linkKeyOf } from "./combat/saved";
import { addCombatant, newEncounter, splitFromGroup, slotsOf } from "./combat/rules";

describe("saved encounters keep split-out copies", () => {
  const gob = { kind: "monster", name: "Goblin", hp: 7, dexMod: 2, monsterId: "goblin" } as const;
  const shape = (e: ReturnType<typeof newEncounter>) => slotsOf(e).map((s) => s.members.map((m) => m.name));
  const threeWithSplit = () => {
    let e = newEncounter("c");
    for (let i = 0; i < 3; i++) e = addCombatant(e, gob);
    e = addCombatant(e, { kind: "adhoc", name: "Bandit", hp: 5, dexMod: 0 });
    return splitFromGroup(e, e.combatants.find((c) => c.name === "Goblin 2")!.id);
  };

  it("records solo on the split copy only, and loading restores it", () => {
    const e = threeWithSplit();
    const comp = compositionOf(e);
    expect(comp.filter((m) => m.solo)).toHaveLength(1);
    expect(comp.filter((m) => m.name === "Goblin")).toHaveLength(3);
    const loaded = encounterFrom("c", comp, []);
    expect(shape(loaded)).toEqual([["Goblin 1", "Goblin 2"], ["Goblin 3"], ["Bandit"]]);
    expect(loaded.combatants.filter((c) => c.solo)).toHaveLength(1);
  });

  it("old saves without solo load fully grouped, and the JSON has no solo key for grouped members", () => {
    const comp = compositionOf(threeWithSplit()).map(({ solo: _s, ...m }) => m);
    expect(shape(encounterFrom("c", comp, []))).toEqual([["Goblin 1", "Goblin 2", "Goblin 3"], ["Bandit"]]);
    expect(compositionOf(addCombatant(newEncounter("c"), gob))[0]).not.toHaveProperty("solo");
  });

  it("positional link keys still point at the same copy after Load", () => {
    const e = threeWithSplit();
    const loaded = encounterFrom("c", compositionOf(e), []);
    for (const c of e.combatants) {
      const key = linkKeyOf(e, c.id)!;
      const back = loaded.combatants.find((x) => x.id === combatantForLink(loaded, key))!;
      expect(!!back.solo).toBe(!!c.solo);
      expect(back.name.replace(/ \d+$/, "")).toBe(c.name.replace(/ \d+$/, ""));
    }
  });

  it("a split copy listed before its group still loads as split", () => {
    const m = { kind: "monster" as const, name: "Goblin", hp: 7, dexMod: 2, monsterId: "goblin" };
    const comp: SavedMember[] = [{ ...m, solo: true }, m, m];
    const loaded = encounterFrom("c", comp, []);
    expect(loaded.combatants.map((c) => !!c.solo)).toEqual([true, false, false]);
    expect(slotsOf(loaded).map((s) => s.grouped)).toEqual([false, true]);
  });
});
