import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "./App";
import { listCampaigns } from "./storage";
import { createMap, listMaps, updateMap, type MapLine, type MapMarker, type MapRecord, type MapToken } from "./storage/maps";
import { clearClip } from "./map/clipboard";
import { createLocation } from "./storage/locations";

type User = ReturnType<typeof userEvent.setup>;

const area = (id: string, kind: string, x: number, locationId?: string): MapLine => ({
  id, closed: true, points: [{ x, y: 0 }, { x: x + 3, y: 0 }, { x: x + 3, y: 3 }, { x, y: 3 }], segments: ["plain", "plain", "plain", "plain"],
  area: { kind, color: "#0a0", ...(locationId ? { locationId } : {}) },
});
const marker = (id: string, name: string, x: number, y: number, locationId?: string): MapMarker => ({ id, x, y, name, color: "#000", icon: "pin", note: "", ...(locationId ? { locationId } : {}) });
const token = (id: string, name: string, x: number, y: number): MapToken => ({ id, name, color: "#f00", x, y });

async function openCampaign(user: User) {
  await user.type(await screen.findByRole("textbox", { name: /new campaign name/i }), "Alpha");
  await user.click(screen.getByRole("button", { name: /create campaign/i }));
  await screen.findByText("Alpha");
  await user.click(within(screen.getByRole("listitem", { name: "Alpha" })).getByRole("button", { name: /open/i }));
  await screen.findByRole("heading", { name: /dashboard/i });
  return (await listCampaigns())[0].id;
}
async function openMap(user: User, seed: Partial<MapRecord>) {
  const id = await openCampaign(user);
  await user.keyboard("{Alt>}2{/Alt}");
  const panel = within(await screen.findByRole("region", { name: "Map" }));
  await user.click(await panel.findByRole("button", { name: "New map" }));
  await panel.findByRole("button", { name: "Grid" });
  const mapId = (await listMaps(id))[0].id;
  await updateMap(mapId, (m) => ({ ...m, ...seed })); // seeded straight into the database: not an undo step
  return { id, mapId, panel };
}
const byName = async (id: string, name: string) => (await listMaps(id)).find((m) => m.name === name)!;
const shiftClick = async (user: User, el: Element) => { await user.keyboard("{Shift>}"); await user.click(el); await user.keyboard("{/Shift}"); };
const key = (user: User, k: string) => user.keyboard(`{Meta>}${k}{/Meta}`);
/** Picks a Map, then leaves the picker (keys are ignored while a select has focus, as while typing). */
async function pickMap(user: User, panel: ReturnType<typeof within>, name: string) {
  await panel.findByRole("option", { name });
  await user.selectOptions(panel.getByRole("combobox", { name: "Map" }), name);
  act(() => (document.activeElement as HTMLElement).blur());
}

beforeEach(() => { localStorage.clear(); clearClip(); });

describe("Map clipboard", () => {
  it("copies on one Map and pastes onto another, unlinked, as the new selection; pasting again stamps another copy", async () => {
    const user = userEvent.setup();
    render(<App />);
    const { id, panel } = await openMap(user, { lines: [area("a1", "Forest", 0, "loc1")], markers: [marker("k1", "Inn", 2, 5, "loc2")], partyToken: { x: 5, y: 5 } });
    await user.click(await panel.findByRole("button", { name: "Area Forest" }));
    await shiftClick(user, panel.getByRole("button", { name: "Marker Inn" }));
    await shiftClick(user, panel.getByRole("button", { name: "Party token" }));
    await key(user, "c");
    expect(await panel.findByRole("status", { name: "Map clipboard" })).toHaveTextContent("Copied 2 items");

    await createMap(id, "Second");
    await pickMap(user, panel, "Second");
    await panel.findByRole("button", { name: "Undo" });
    await key(user, "v");
    await waitFor(async () => expect((await byName(id, "Second")).lines).toHaveLength(1));
    const second = await byName(id, "Second");
    expect(second.lines[0].id).not.toBe("a1");
    expect(second.lines[0].area).not.toHaveProperty("locationId");
    expect(second.markers[0]).not.toHaveProperty("locationId");
    expect(second.markers[0].name).toBe("Inn");
    expect(second.partyToken).toBeUndefined();
    // centred on the view centre (the pointer is off the Map): the copied box (0,0)-(3,5) centre (1.5, 2.5) lands on (0, 0)
    expect(second.lines[0].points[0]).toEqual({ x: -1.5, y: -2.5 });
    expect(await panel.findByLabelText("Selection summary")).toHaveTextContent("2 selected (1 Area, 1 Marker)");

    await key(user, "v");
    await waitFor(async () => expect((await byName(id, "Second")).lines).toHaveLength(2));
    expect((await listMaps(id)).find((m) => m.name !== "Second")!.lines).toHaveLength(1); // the copied Map is untouched
  });

  it("a Marker and an Area linked to a Location paste unlinked, named as they were shown (the Location's name)", async () => {
    const user = userEvent.setup();
    render(<App />);
    const id = await openCampaign(user);
    const loc = await createLocation(id, { name: "Riverton", notes: "" });
    await user.keyboard("{Alt>}2{/Alt}");
    const panel = within(await screen.findByRole("region", { name: "Map" }));
    await user.click(await panel.findByRole("button", { name: "New map" }));
    await panel.findByRole("button", { name: "Grid" });
    const mapId = (await listMaps(id))[0].id;
    // the Marker's own name is stale and the Area has none: both show the Location's name
    await updateMap(mapId, (m) => ({ ...m, lines: [area("a1", "Forest", 0, loc.id)], markers: [marker("k1", "Old inn", 5, 5, loc.id)] }));
    await user.click(await panel.findByRole("button", { name: "Area Riverton" }));
    await shiftClick(user, panel.getByRole("button", { name: "Marker Riverton" }));
    await key(user, "c");
    await key(user, "v");
    await waitFor(async () => expect((await listMaps(id))[0].lines).toHaveLength(2));
    const pasted = (await listMaps(id))[0];
    expect(pasted.lines[1].area).toMatchObject({ name: "Riverton" });
    expect(pasted.lines[1].area).not.toHaveProperty("locationId");
    expect(pasted.markers[1]).toMatchObject({ name: "Riverton" });
    expect(pasted.markers[1]).not.toHaveProperty("locationId");
    expect(await panel.findAllByRole("button", { name: "Area Riverton" })).toHaveLength(2);
    expect(panel.getAllByRole("button", { name: "Marker Riverton" })).toHaveLength(2);
  });

  it("cut removes the selection as one undo step and pastes it back; the paste is one undo step", async () => {
    const user = userEvent.setup();
    render(<App />);
    const { id, panel } = await openMap(user, { lines: [area("a1", "Forest", 0)], tokens: [token("t1", "Orc", 4, 1)] });
    const stored = async () => (await listMaps(id))[0];
    await user.click(await panel.findByRole("button", { name: "Area Forest" }));
    await shiftClick(user, panel.getByRole("button", { name: "Token Orc" }));
    await user.click(panel.getByRole("button", { name: "Actions for selection" }));
    await user.click(screen.getByRole("menuitem", { name: "Cut" }));
    await waitFor(async () => expect((await stored()).lines).toHaveLength(0));
    expect((await stored()).tokens).toHaveLength(0);
    expect(panel.getByRole("button", { name: "Undo" })).toHaveAttribute("title", expect.stringMatching(/^Undo Cut 2 items/));

    await key(user, "v");
    await waitFor(async () => expect((await stored()).lines).toHaveLength(1));
    const pasted = await stored();
    expect(pasted.tokens).toEqual([expect.objectContaining({ name: "Orc", x: 2, y: 0 })]); // box (0,0)-(5,3), centre (2.5, 1.5) onto (0, 0), shifted by whole squares (-2, -1)
    expect(pasted.lines[0].points[0]).toEqual({ x: -2, y: -1 });
    await waitFor(() => expect(panel.getByRole("button", { name: "Undo" })).toHaveAttribute("title", expect.stringMatching(/^Undo Paste 2 items/)));

    await key(user, "z");
    await waitFor(async () => expect((await stored()).lines).toHaveLength(0));
    expect((await stored()).tokens).toHaveLength(0);
  });

  it("a linked Token pastes as a free Token with its Combatant's name", async () => {
    const user = userEvent.setup();
    render(<App />);
    const id = await openCampaign(user);
    await user.keyboard("{Alt>}1{/Alt}");
    await user.click(await screen.findByRole("button", { name: /start encounter/i }));
    const combat = within(await screen.findByRole("region", { name: "Map" }));
    await user.type(await screen.findByLabelText("Ad-hoc name"), "Bandit");
    await user.type(screen.getByLabelText("Ad-hoc HP"), "10");
    await user.click(screen.getByRole("button", { name: /add ad-hoc/i }));
    await user.click(combat.getByRole("button", { name: /add tokens for all combatants/i }));
    await combat.findByRole("button", { name: "Token Bandit" });
    const encMap = (await listMaps(id))[0];
    await updateMap(encMap.id, (m) => ({ ...m, tokens: m.tokens.map((t) => ({ ...t, name: "Stale" })) })); // the shown name is the Combatant's

    await user.click(combat.getByRole("button", { name: "Token Bandit" }));
    await key(user, "c");
    expect(await combat.findByRole("status", { name: "Map clipboard" })).toHaveTextContent("Copied 1 item");
    await createMap(id, "Zeta");
    await user.keyboard("{Alt>}2{/Alt}");
    const panel = within(await screen.findByRole("region", { name: "Map" }));
    await pickMap(user, panel, "Zeta");
    await panel.findByRole("button", { name: "Undo" });
    await key(user, "v");
    await waitFor(async () => expect((await byName(id, "Zeta")).tokens).toHaveLength(1));
    const t = (await byName(id, "Zeta")).tokens[0];
    expect(t.name).toBe("Bandit");
    expect(t).not.toHaveProperty("combatantId");
  });

  it("Copy and Cut in a single item's Row menu (Marker editor, Token row)", async () => {
    const user = userEvent.setup();
    render(<App />);
    const { id, panel } = await openMap(user, { markers: [marker("k1", "Inn", 2, 5)], tokens: [token("t1", "Orc", 4, 1)] });
    const stored = async () => (await listMaps(id))[0];
    await user.click(await panel.findByRole("button", { name: "Marker Inn" }));
    await user.click(panel.getByRole("button", { name: "Actions for Marker Inn" }));
    await user.click(panel.getByRole("menuitem", { name: "Copy" }));
    expect(await panel.findByRole("status", { name: "Map clipboard" })).toHaveTextContent("Copied 1 item");
    await user.click(panel.getByRole("button", { name: "Actions for Orc" }));
    await user.click(screen.getByRole("menuitem", { name: "Cut" }));
    await waitFor(async () => expect((await stored()).tokens).toHaveLength(0));
    await key(user, "v");
    await waitFor(async () => expect((await stored()).tokens).toHaveLength(1));
    expect((await stored()).markers).toHaveLength(1); // the Cut replaced the Marker's copy
  });

  it("paste with nothing copied, and copy of only the Party Token, say so and change nothing", async () => {
    const user = userEvent.setup();
    render(<App />);
    const { id, panel } = await openMap(user, { partyToken: { x: 5, y: 5 } });
    await key(user, "v");
    expect(await panel.findByRole("status", { name: "Map clipboard" })).toHaveTextContent("Nothing copied");
    await user.click(panel.getByRole("button", { name: "Party token" }));
    await key(user, "c");
    expect(await panel.findByRole("status", { name: "Map clipboard" })).toHaveTextContent("Nothing to copy");
    await key(user, "v");
    expect(await panel.findByRole("status", { name: "Map clipboard" })).toHaveTextContent("Nothing copied");
    expect((await listMaps(id))[0].partyToken).toEqual({ x: 5, y: 5 });
    expect(panel.getByRole("button", { name: "Undo" })).toBeDisabled();
  });

  it("Cmd+C and Cmd+V inside a text field leave the Map alone", async () => {
    const user = userEvent.setup();
    render(<App />);
    const { id, panel } = await openMap(user, { markers: [marker("k1", "Inn", 2, 5)] });
    await user.click(await panel.findByRole("button", { name: "Marker Inn" }));
    await user.click(panel.getByLabelText("Marker name"));
    await key(user, "c");
    await key(user, "v");
    await new Promise((r) => setTimeout(r, 50));
    expect(panel.queryByRole("status", { name: "Map clipboard" })).not.toBeInTheDocument();
    expect((await listMaps(id))[0].markers).toHaveLength(1);
  });
});
