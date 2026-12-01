import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "./App";
import { setMonsterSource } from "./srd/monsters";
import { FIXTURE_MONSTERS } from "./srd/fixtures";
import { listCampaigns } from "./storage";
import { addPartyMember } from "./storage/party";

/** Spec 0018 ticket 04: a row added to a list after it first showed gets the entering state (.row-enter) for a moment;
 *  rows already there when the list opens never do, so opening a panel or changing Mode does not animate whole lists. */

type User = ReturnType<typeof userEvent.setup>;
const THIA = { name: "Thia", class: "Fighter", level: 3, ac: 16, maxHp: 28, passivePerception: 12, notes: "" };

async function createCampaign(user: User, name: string) {
  await user.type(await screen.findByRole("textbox", { name: /new campaign name/i }), name);
  await user.click(screen.getByRole("button", { name: /create campaign/i }));
  await screen.findByText(name);
  return (await listCampaigns()).find((c) => c.name === name)!.id;
}
async function openCampaign(user: User, name: string) {
  await user.click(within(await screen.findByRole("listitem", { name })).getByRole("button", { name: /open/i }));
  await screen.findByRole("heading", { name: /dashboard/i });
}
async function openCombat(user: User) {
  await user.keyboard("{Alt>}1{/Alt}");
  return within(await screen.findByRole("region", { name: "Initiative" }));
}
async function addGhoul(user: User) {
  await user.type(screen.getByRole("searchbox", { name: /search monsters/i }), "ghoul");
  await user.click(await screen.findByRole("button", { name: "Add Test Ghoul" }));
  return screen.findByRole("listitem", { name: "Test Ghoul" });
}

beforeEach(() => { localStorage.clear(); setMonsterSource(async () => FIXTURE_MONSTERS); });
afterEach(() => { setMonsterSource(null); });

describe("rows ease in", () => {
  it("gives an added combatant the entering state, which ends by itself; rows there on opening never get it", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<App />);
    await createCampaign(user, "Alpha");
    await openCampaign(user, "Alpha");
    const p = await openCombat(user);
    await user.click(p.getByRole("button", { name: /start encounter/i }));
    await screen.findByRole("button", { name: /end encounter/i });

    const ghoul = await addGhoul(user);
    expect(ghoul).toHaveClass("row-enter");
    await waitFor(() => expect(screen.getByRole("listitem", { name: "Test Ghoul" })).not.toHaveClass("row-enter"), { timeout: 2000 });
    unmount();

    // Reopening the encounter: its rows are simply there.
    render(<App />);
    await openCampaign(user, "Alpha");
    await openCombat(user);
    const again = await screen.findByRole("listitem", { name: "Test Ghoul" });
    expect(again).not.toHaveClass("row-enter");
  });

  it("gives a Party member added while the roster is open the entering state, not the ones already listed", async () => {
    const user = userEvent.setup();
    render(<App />);
    const id = await createCampaign(user, "Alpha");
    await addPartyMember(id, THIA);
    await openCampaign(user, "Alpha");
    await user.click(screen.getByRole("button", { name: /^party/i }));
    const p = within(await screen.findByRole("region", { name: /character sheets/i }));
    expect(await p.findByRole("listitem", { name: "Thia" })).not.toHaveClass("row-enter");

    await addPartyMember(id, { ...THIA, name: "Bram" });
    expect(await p.findByRole("listitem", { name: "Bram" })).toHaveClass("row-enter");
    expect(p.getByRole("listitem", { name: "Thia" })).not.toHaveClass("row-enter");
  });

  it("gives a trait added to a sheet list the entering state, not the traits already there", async () => {
    const user = userEvent.setup();
    render(<App />);
    const id = await createCampaign(user, "Alpha");
    await addPartyMember(id, { ...THIA, languages: ["Common"] });
    await openCampaign(user, "Alpha");
    await user.click(screen.getByRole("button", { name: /^party/i }));
    const sheet = within(await screen.findByRole("article", { name: "Thia character sheet" }));
    const common = (await sheet.findByText("Common")).closest("li")!;
    expect(common).not.toHaveClass("row-enter");

    await user.type(sheet.getByRole("textbox", { name: "Add language" }), "Elvish{Enter}");
    expect((await sheet.findByText("Elvish")).closest("li")).toHaveClass("row-enter");
    expect(sheet.getByText("Common").closest("li")).not.toHaveClass("row-enter");
  });
});
