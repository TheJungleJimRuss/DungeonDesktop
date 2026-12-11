import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "./App";
import { setMonsterSource } from "./srd/monsters";
import { FIXTURE_MONSTERS } from "./srd/fixtures";
import { listCampaigns } from "./storage";
import { addPartyMember } from "./storage/party";

/** Spec 0018 ticket 03: HP changes flash the row or card (damage / heal), and a new active turn scrolls into view. */

type User = ReturnType<typeof userEvent.setup>;
const THIA = { name: "Thia", class: "Fighter", level: 3, ac: 16, maxHp: 28, passivePerception: 12, notes: "" };

async function createCampaign(user: User, name: string) {
  await user.type(await screen.findByRole("textbox", { name: /new campaign name/i }), name);
  await user.click(screen.getByRole("button", { name: /create campaign/i }));
  await screen.findByText(name);
  return (await listCampaigns()).find((c) => c.name === name)!.id;
}
async function startCombat(user: User, name: string) {
  await user.click(within(screen.getByRole("listitem", { name })).getByRole("button", { name: /open/i }));
  await screen.findByRole("heading", { name: /dashboard/i });
  await user.keyboard("{Alt>}1{/Alt}");
  const p = await screen.findByRole("region", { name: "Initiative" });
  await user.click(within(p).getByRole("button", { name: /start encounter/i }));
  await screen.findByRole("button", { name: /end encounter/i });
  return p;
}
const row = (name: string) => screen.getByRole("listitem", { name });
const hp = (name: string, text: string) => waitFor(() => expect(within(row(name)).getByLabelText(`HP ${name}`)).toHaveTextContent(text));
async function change(user: User, name: string, what: "Damage" | "Heal", amount: string, type?: string) {
  const r = within(row(name));
  const expand = r.queryByRole("button", { name: `Expand ${name}` });
  if (expand) await user.click(expand);
  await user.type(r.getByLabelText(`Amount ${name}`), amount);
  if (type) await user.selectOptions(r.getByLabelText(`Damage type ${name}`), type);
  await user.click(r.getByRole("button", { name: `${what} ${name}` }));
}
async function addGhoul(user: User) {
  await user.type(screen.getByRole("searchbox", { name: /search monsters/i }), "ghoul");
  await user.click(await screen.findByRole("button", { name: "Add Test Ghoul" }));
  await hp("Test Ghoul", "HP 22/22");
}

beforeEach(() => { localStorage.clear(); setMonsterSource(async () => FIXTURE_MONSTERS); });
afterEach(() => { setMonsterSource(null); vi.restoreAllMocks(); });

describe("HP change feedback", () => {
  it("flashes a tracker row with damage, then heal, and never on load", async () => {
    const user = userEvent.setup();
    render(<App />);
    await createCampaign(user, "Alpha");
    await startCombat(user, "Alpha");
    await addGhoul(user);
    expect(row("Test Ghoul")).not.toHaveAttribute("data-hp-flash");

    await change(user, "Test Ghoul", "Damage", "5");
    await hp("Test Ghoul", "HP 17/22");
    expect(row("Test Ghoul")).toHaveAttribute("data-hp-flash", "damage");
    expect(row("Test Ghoul")).toHaveClass("hp-flash-damage");
    // the flash ends by itself
    await waitFor(() => expect(row("Test Ghoul")).not.toHaveAttribute("data-hp-flash"), { timeout: 2000 });

    await change(user, "Test Ghoul", "Heal", "3");
    await hp("Test Ghoul", "HP 20/22");
    expect(row("Test Ghoul")).toHaveAttribute("data-hp-flash", "heal");
    expect(row("Test Ghoul")).toHaveClass("hp-flash-heal");
  });

  it("does not flash on opening an encounter already in progress, nor for immune damage", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<App />);
    await createCampaign(user, "Alpha");
    await startCombat(user, "Alpha");
    await addGhoul(user);
    await change(user, "Test Ghoul", "Damage", "4");
    await hp("Test Ghoul", "HP 18/22");
    unmount();

    render(<App />);
    await startCombatAgain(user);
    await hp("Test Ghoul", "HP 18/22");
    expect(row("Test Ghoul")).not.toHaveAttribute("data-hp-flash");

    await change(user, "Test Ghoul", "Damage", "10", "Poison");
    expect(await within(row("Test Ghoul")).findByRole("status")).toHaveTextContent(/Immune: poison/);
    await hp("Test Ghoul", "HP 18/22");
    expect(row("Test Ghoul")).not.toHaveAttribute("data-hp-flash");
  });

  it("flashes the Player card when the tracker's HP reaches the sheet", async () => {
    const user = userEvent.setup();
    render(<App />);
    const id = await createCampaign(user, "Alpha");
    await addPartyMember(id, { ...THIA, currentHp: 20 });
    const p = await startCombat(user, "Alpha");
    const card = await within(screen.getByRole("region", { name: /player card/i })).findByRole("article", { name: /thia player card/i }, { timeout: 4000 });
    expect(card).not.toHaveAttribute("data-hp-flash");

    await within(p).findByRole("option", { name: "Thia" });
    await user.selectOptions(within(p).getByRole("combobox", { name: "Add Party member" }), "Thia");
    await hp("Thia", "HP 20/28");
    await change(user, "Thia", "Damage", "8");
    await hp("Thia", "HP 12/28");
    expect(row("Thia")).toHaveAttribute("data-hp-flash", "damage");

    await user.click(within(p).getByRole("button", { name: /end encounter/i }));
    await user.click(await screen.findByRole("button", { name: /yes, end it/i }));
    await user.click(await screen.findByRole("button", { name: /end without xp/i }));
    const after = () => within(screen.getByRole("region", { name: /player card/i })).getByRole("article", { name: /thia player card/i });
    await waitFor(() => expect(after()).toHaveTextContent("HP 12/28"));
    expect(after()).toHaveAttribute("data-hp-flash", "damage");
  });

  it("flashes a Party roster card on damage and heal", async () => {
    const user = userEvent.setup();
    render(<App />);
    const id = await createCampaign(user, "Alpha");
    await addPartyMember(id, { ...THIA, name: "Bram", maxHp: 20 });
    await user.click(within(screen.getByRole("listitem", { name: "Alpha" })).getByRole("button", { name: /open/i }));
    await screen.findByRole("heading", { name: /dashboard/i });
    await user.click(screen.getByRole("button", { name: /^party/i }));
    const p = within(await screen.findByRole("region", { name: /character sheets/i }));
    const cardEl = await p.findByRole("listitem", { name: "Bram" });
    expect(cardEl).not.toHaveAttribute("data-hp-flash");
    const card = within(cardEl);
    await user.clear(card.getByLabelText("HP change Bram")); await user.type(card.getByLabelText("HP change Bram"), "7");
    await user.click(card.getByRole("button", { name: "Damage Bram" }));
    expect(await card.findByText("13/20")).toBeInTheDocument();
    expect(p.getByRole("listitem", { name: "Bram" })).toHaveAttribute("data-hp-flash", "damage");
    await user.click(card.getByRole("button", { name: "Heal Bram" }));
    expect(await card.findByText("20/20")).toBeInTheDocument();
    expect(p.getByRole("listitem", { name: "Bram" })).toHaveAttribute("data-hp-flash", "heal");
  });
});

/** Reopens the campaign's Combat mode after a fresh render (the encounter is still in storage). */
async function startCombatAgain(user: User) {
  await user.click(within(await screen.findByRole("listitem", { name: "Alpha" })).getByRole("button", { name: /open/i }));
  await screen.findByRole("heading", { name: /dashboard/i });
  await user.keyboard("{Alt>}1{/Alt}");
  await screen.findByRole("region", { name: "Initiative" });
  await screen.findByRole("button", { name: /end encounter/i });
}

/** Stubs scrollIntoView (jsdom has none) and places every tracker row at `top` px, since jsdom lays nothing out. */
function stubLayout(top: number) {
  const scroll = vi.fn();
  Element.prototype.scrollIntoView = scroll;
  const rect = Element.prototype.getBoundingClientRect;
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    return this.id.startsWith("row-") ? new DOMRect(0, top, 300, 40) : rect.call(this);
  });
  return scroll;
}
const activeRow = (p: HTMLElement) => within(p).queryAllByRole("listitem").find((li) => li.getAttribute("aria-current") === "true");

/** A Test Ghoul and an Owlbear (two slots; copies of one monster would share one) in an Encounter with a settled active row; returns the panel and that row. */
async function twoGhoulsInTurn(user: User) {
  render(<App />);
  await createCampaign(user, "Alpha");
  const p = await startCombat(user, "Alpha");
  await addGhoul(user);
  const box = screen.getByRole("searchbox", { name: /search monsters/i });
  await user.clear(box);
  await user.type(box, "owlbear");
  await user.click(await screen.findByRole("button", { name: "Add Owlbear" }));
  await waitFor(() => expect(within(p).getAllByRole("listitem", { name: /test ghoul|owlbear/i })).toHaveLength(2));
  // Adding Combatants makes the first one active (the order hasn't started yet).
  const active = await waitFor(() => { const a = activeRow(p); expect(a).toBeTruthy(); return a!; });
  await new Promise((r) => setTimeout(r, 50));
  return { p, active };
}
async function nextTurn(user: User, p: HTMLElement, from: HTMLElement) {
  await user.click(within(p).getByRole("button", { name: "Next turn" }));
  return waitFor(() => { const a = activeRow(p); expect(a).toBeTruthy(); expect(a).not.toBe(from); return a!; });
}

describe("Turn scroll", () => {
  it("scrolls the new active row into view on Next turn when it is not fully visible", async () => {
    const scroll = stubLayout(5000); // below the window
    const user = userEvent.setup();
    const { p, active } = await twoGhoulsInTurn(user);
    scroll.mockClear();
    const next = await nextTurn(user, p, active);
    await waitFor(() => expect(scroll).toHaveBeenCalledTimes(1));
    expect(scroll.mock.contexts[0]).toBe(next);
    expect(scroll).toHaveBeenCalledWith({ block: "nearest", behavior: "smooth" });
  });

  it("does not scroll when the new active row is already fully visible", async () => {
    const scroll = stubLayout(100);
    const user = userEvent.setup();
    const { p, active } = await twoGhoulsInTurn(user);
    await nextTurn(user, p, active);
    await new Promise((r) => setTimeout(r, 50));
    expect(scroll).not.toHaveBeenCalled();
  });
});

describe("Tracker row folds", () => {
  it("opens and closes a row's details, and a closed row's details stay hidden", async () => {
    const user = userEvent.setup();
    const { p, active } = await twoGhoulsInTurn(user);
    const other = within(p).getAllByRole("listitem", { name: /test ghoul|owlbear/i }).find((r) => r !== active)!;
    const details = other.querySelector<HTMLElement>(".init-details")!;
    expect(details).toHaveAttribute("hidden");
    const expand = within(other).getByRole("button", { name: /^Expand / });
    expect(expand).toHaveAttribute("aria-expanded", "false");
    await user.click(expand);
    const collapse = within(other).getByRole("button", { name: /^Collapse / });
    expect(collapse).toHaveAttribute("aria-expanded", "true");
    expect(details).not.toHaveAttribute("hidden");
    await user.click(collapse);
    expect(within(other).getByRole("button", { name: /^Expand / })).toHaveAttribute("aria-expanded", "false");
    expect(details).toHaveAttribute("hidden");
  });
});
