import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "./App";
import { resetRolls, setRng } from "./dice/roller";
import { seqRng } from "./dice/dice";
import { setMonsterSource } from "./srd/monsters";
import { FIXTURE_MONSTERS } from "./srd/fixtures";
import { createCustomEntry, emptyMonsterData } from "./storage/customEntries";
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
/** The Initiative Order's slots: lone rows and group rows (members are listed inside a group, not here). */
const order = () => [...screen.getByRole("list", { name: /initiative order/i }).querySelectorAll(":scope > li")].map((li) => li.getAttribute("aria-label"));
async function addMonster(user: User, query: string, name: string) {
  const box = screen.getByRole("searchbox", { name: /search monsters/i });
  await user.clear(box);
  await user.type(box, query);
  await user.click(await screen.findByRole("button", { name: `Add ${name}` }));
}

const expectOrder = (names: string[]) => waitFor(() => expect(order()).toEqual(names));
const expectInit = (name: string, v: number) => waitFor(() => expect(screen.getByLabelText(`Initiative ${name}`)).toHaveValue(v));

beforeEach(() => { localStorage.clear(); setMonsterSource(async () => FIXTURE_MONSTERS); });
afterEach(() => { setMonsterSource(null); resetRolls(); });

describe("combat setup and initiative", () => {
  it("builds an Encounter, numbers duplicates, rolls with the dex modifier, sorts, breaks ties and runs turns", async () => {
    // goblin dex 14 -> +2. d20 results: 0.5 -> 11, 0.0 -> 1  => 13 and 3
    setRng(seqRng([0.5, 0.0]));
    const user = userEvent.setup();
    render(<App />);
    const p = await openCombat(user);
    expect(within(p).getByText(/no encounter in progress/i)).toBeInTheDocument();
    await user.click(within(p).getByRole("button", { name: /start encounter/i }));
    await screen.findByRole("button", { name: /end encounter/i });

    await addMonster(user, "goblin", "Goblin Warrior");
    await addMonster(user, "goblin", "Goblin Warrior");
    // Two copies share one slot: one group row holding both, with one initiative box.
    await expectOrder(["Goblin Warrior ×2"]);
    expect(within(screen.getByRole("list", { name: "Goblin Warrior ×2 members" })).getAllByRole("listitem").map((li) => li.getAttribute("aria-label"))).toEqual(["Goblin Warrior 1", "Goblin Warrior 2"]);
    expect(screen.getAllByLabelText(/^Initiative Goblin/)).toHaveLength(1);

    await user.type(screen.getByLabelText("Ad-hoc name"), "Bandit");
    await user.type(screen.getByLabelText("Ad-hoc initiative"), "13");
    await user.type(screen.getByLabelText("Ad-hoc HP"), "11");
    await user.click(screen.getByRole("button", { name: /add ad-hoc/i }));

    await user.click(screen.getByRole("button", { name: /roll monster initiative/i }));
    await expectInit("Goblin Warrior ×2", 13); // rolled once for the group
    // Bandit ties the group at 13; the existing order is kept until the DM breaks the tie.
    await expectOrder(["Bandit", "Goblin Warrior ×2"]);
    await user.click(screen.getByRole("button", { name: "Actions for Goblin Warrior ×2" }));
    await user.click(screen.getByRole("menuitem", { name: "Move up" }));
    await expectOrder(["Goblin Warrior ×2", "Bandit"]);

    // Typing a new initiative re-sorts on commit and gives the whole group the number.
    await user.clear(screen.getByLabelText("Initiative Goblin Warrior ×2"));
    await user.type(screen.getByLabelText("Initiative Goblin Warrior ×2"), "3{Enter}");
    await expectOrder(["Bandit", "Goblin Warrior ×2"]);
    await user.click(screen.getByRole("button", { name: "Actions for Goblin Warrior ×2" }));
    expect(screen.getByRole("menuitem", { name: "Move up" })).toBeDisabled(); // 3 doesn't tie Bandit's 13
    await user.keyboard("{Escape}");
    await user.clear(screen.getByLabelText("Initiative Goblin Warrior ×2"));
    await user.type(screen.getByLabelText("Initiative Goblin Warrior ×2"), "20{Enter}");
    await expectOrder(["Goblin Warrior ×2", "Bandit"]);

    const active = () => screen.getByRole("list", { name: /initiative order/i }).querySelector("[aria-current=true]")?.getAttribute("aria-label");
    const expectActive = (n: string) => waitFor(() => expect(active()).toBe(n));
    await screen.findByText("Round 1");
    await expectActive("Goblin Warrior ×2");
    await user.click(screen.getByRole("button", { name: /next turn/i })); // one press passes the whole group
    await expectActive("Bandit");
    await user.click(screen.getByRole("button", { name: /next turn/i }));
    await screen.findByText("Round 2");
    await expectActive("Goblin Warrior ×2");
    await user.click(screen.getByRole("button", { name: /previous turn/i }));
    await screen.findByText("Round 1");
    await expectActive("Bandit");
  });

  it("adds Party members and custom monsters, survives reload, ends, and is in the export", async () => {
    const user = userEvent.setup();
    const first = render(<App />);
    const p = await openCombat(user);
    const id = (await listCampaigns())[0].id;
    await addPartyMember(id, { name: "Thia", class: "Fighter", level: 3, ac: 16, maxHp: 28, passivePerception: 12, notes: "" });
    await createCustomEntry(id, "monster", "Brine Hag", { ...emptyMonsterData(), hp: 40 });
    await user.click(within(p).getByRole("button", { name: /start encounter/i }));
    await screen.findByRole("button", { name: /end encounter/i });
    await screen.findByRole("option", { name: "Thia" });
    await user.selectOptions(screen.getByRole("combobox", { name: "Add Party member" }), "Thia");
    await addMonster(user, "brine", "Brine Hag");
    await user.type(screen.getByLabelText("Initiative Thia"), "17{Enter}");
    await expectOrder(["Thia", "Brine Hag"]);

    expect((await exportCampaign(id))!.collections.encounters).toHaveLength(1);

    first.unmount();
    render(<App />);
    await user.click(within(await screen.findByRole("listitem", { name: "Alpha" })).getByRole("button", { name: /open/i }));
    await user.click(await screen.findByRole("button", { name: /continue in combat/i }));
    await screen.findByRole("list", { name: /initiative order/i });
    await expectOrder(["Thia", "Brine Hag"]);
    await expectInit("Thia", 17);

    await user.click(screen.getByRole("button", { name: /end encounter/i }));
    await user.click(await screen.findByRole("button", { name: /yes, end it/i }));
    await user.click(await screen.findByRole("button", { name: /end without xp/i }, { timeout: 4000 }));
    expect(await screen.findByText(/no encounter in progress/i)).toBeInTheDocument();
    expect((await exportCampaign(id))!.collections.encounters).toHaveLength(0);
  });

  it("shows one Main action by state: Start encounter before the fight, Next turn during it", async () => {
    const user = userEvent.setup();
    render(<App />);
    const p = await openCombat(user);
    const primaries = () => [...p.querySelectorAll("button.primary")].map((b) => b.textContent);
    expect(primaries()).toEqual(["Start encounter"]);
    await user.click(within(p).getByRole("button", { name: /start encounter/i }));
    await within(p).findByRole("button", { name: /end encounter/i });
    await addMonster(user, "goblin", "Goblin Warrior");
    await expectOrder(["Goblin Warrior"]);
    expect(primaries()).toEqual(["Next turn"]);
  });

  it("reorders tied Combatants from the Row menu; the first has no Move up and the last no Move down", async () => {
    const user = userEvent.setup();
    render(<App />);
    const p = await openCombat(user);
    await user.click(within(p).getByRole("button", { name: /start encounter/i }));
    await screen.findByLabelText("Ad-hoc name");
    for (const name of ["Archer", "Brute", "Cleric"]) {
      await user.type(screen.getByLabelText("Ad-hoc name"), name);
      await user.type(screen.getByLabelText("Ad-hoc initiative"), "10");
      await user.type(screen.getByLabelText("Ad-hoc HP"), "5");
      await user.click(screen.getByRole("button", { name: /add ad-hoc/i }));
    }
    await expectOrder(["Archer", "Brute", "Cleric"]);

    await user.click(screen.getByRole("button", { name: "Actions for Brute" }));
    await user.click(screen.getByRole("menuitem", { name: "Move up" }));
    await expectOrder(["Brute", "Archer", "Cleric"]);
    await waitFor(() => expect(screen.getByRole("button", { name: "Actions for Brute" })).toHaveFocus());

    await user.click(screen.getByRole("button", { name: "Actions for Brute" }));
    expect(screen.queryByRole("menuitem", { name: "Move up" })).not.toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Move down" })).toBeEnabled();
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: "Actions for Cleric" }));
    expect(screen.getByRole("menuitem", { name: "Move up" })).toBeEnabled();
    expect(screen.queryByRole("menuitem", { name: "Move down" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("menuitem", { name: "Move up" }));
    await expectOrder(["Brute", "Cleric", "Archer"]);
    await waitFor(() => expect(screen.getByRole("button", { name: "Actions for Cleric" })).toHaveFocus());
  });
});
