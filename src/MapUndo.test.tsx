import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "./App";
import { listCampaigns } from "./storage";
import { getCampaign, setPartyLocation } from "./storage/campaigns";
import { createLocation } from "./storage/locations";
import { listMaps, readMapView, updateMap, writeMapView, type MapLine, type MapMarker } from "./storage/maps";

type User = ReturnType<typeof userEvent.setup>;

const line = (id: string, points: [number, number][], closed = false): MapLine => ({
  id, closed, points: points.map(([x, y]) => ({ x, y })), segments: Array(closed ? points.length : points.length - 1).fill("plain"),
});
const marker = (id: string, name: string, x: number, y: number): MapMarker => ({ id, x, y, name, color: "#000", icon: "pin", note: "" });

async function openMap(user: User, seed: { lines?: MapLine[]; markers?: MapMarker[] } = {}) {
  await user.type(await screen.findByRole("textbox", { name: /new campaign name/i }), "Alpha");
  await user.click(screen.getByRole("button", { name: /create campaign/i }));
  await screen.findByText("Alpha");
  await user.click(within(screen.getByRole("listitem", { name: "Alpha" })).getByRole("button", { name: /open/i }));
  await screen.findByRole("heading", { name: /dashboard/i });
  await user.keyboard("{Alt>}2{/Alt}");
  const panel = within(await screen.findByRole("region", { name: "Map" }));
  await user.click(await panel.findByRole("button", { name: "New map" }));
  await panel.findByRole("button", { name: "Grid" });
  const id = (await listCampaigns())[0].id;
  const mapId = (await listMaps(id))[0].id;
  // Seeded straight into the database, as another part of the app would: not an undo step.
  if (seed.lines || seed.markers) await updateMap(mapId, (m) => ({ ...m, lines: seed.lines ?? [], markers: seed.markers ?? [] }));
  return { id, mapId, panel };
}
/** jsdom has no SVG transform: use the identity, so client pixels are canvas pixels (40 per square). Restored after each test. */
const proto = SVGSVGElement.prototype as unknown as Record<string, unknown>;
const saved = { ctm: proto.getScreenCTM, pt: proto.createSVGPoint };
const identitySvg = () => {
  proto.getScreenCTM = () => ({ inverse: () => ({}) });
  proto.createSVGPoint = () => ({ x: 0, y: 0, matrixTransform() { return { x: this.x, y: this.y }; } });
};
afterEach(() => { proto.getScreenCTM = saved.ctm; proto.createSVGPoint = saved.pt; });
beforeEach(() => localStorage.clear());
const stored = async (id: string) => (await listMaps(id))[0];
const undoKey = (user: User) => user.keyboard("{Meta>}z{/Meta}");

describe("Map undo and redo", () => {
  it("undoes and redoes a drawn Line with the keys and the toolbar; a reload shows the undone state", async () => {
    identitySvg();
    const user = userEvent.setup();
    const { unmount } = render(<App />);
    const { id, panel } = await openMap(user);
    const undoBtn = panel.getByRole("button", { name: "Undo" }), redoBtn = panel.getByRole("button", { name: "Redo" });
    expect(undoBtn).toBeDisabled();
    expect(redoBtn).toBeDisabled();

    await user.click(panel.getByRole("button", { name: "Draw" }));
    const surface = await panel.findByTestId("map-draw");
    await user.pointer({ target: surface, keys: "[MouseLeft]", coords: { clientX: 82, clientY: 41 } });
    await user.pointer({ target: surface, keys: "[MouseLeft]", coords: { clientX: 158, clientY: 43 } });
    await user.keyboard("{Enter}");
    await waitFor(async () => expect((await stored(id)).lines).toHaveLength(1));
    await waitFor(() => expect(undoBtn).toBeEnabled());
    expect(undoBtn).toHaveAttribute("title", expect.stringMatching(/^Undo Draw Line/));

    await undoKey(user);
    await waitFor(async () => expect((await stored(id)).lines).toHaveLength(0));
    expect(panel.queryByRole("button", { name: "Line 1" })).not.toBeInTheDocument();
    await waitFor(() => expect(redoBtn).toBeEnabled());
    expect(redoBtn).toHaveAttribute("title", expect.stringMatching(/^Redo Draw Line/));
    expect(undoBtn).toBeDisabled();

    await user.keyboard("{Meta>}{Shift>}z{/Shift}{/Meta}");
    await waitFor(async () => expect((await stored(id)).lines).toHaveLength(1));
    expect(await panel.findByRole("button", { name: "Line 1" })).toBeInTheDocument();
    await user.keyboard("{Control>}z{/Control}"); // Ctrl works too
    await waitFor(async () => expect((await stored(id)).lines).toHaveLength(0));
    await user.keyboard("{Control>}y{/Control}");
    await waitFor(async () => expect((await stored(id)).lines).toHaveLength(1));
    await user.click(undoBtn); // the toolbar text action
    await waitFor(async () => expect((await stored(id)).lines).toHaveLength(0));

    unmount();
    render(<App />);
    await user.click(within(await screen.findByRole("listitem", { name: "Alpha" })).getByRole("button", { name: /open/i }));
    await screen.findByRole("heading", { name: /dashboard/i });
    await user.keyboard("{Alt>}2{/Alt}");
    const again = within(await screen.findByRole("region", { name: "Map" }));
    await again.findByRole("button", { name: "Grid" });
    expect(again.queryByRole("button", { name: "Line 1" })).not.toBeInTheDocument();
    expect((await stored(id)).lines).toHaveLength(0);
  });

  it("a new edit after an undo clears redo; a delete comes back in its place; an editor change is one step", async () => {
    const user = userEvent.setup();
    render(<App />);
    const { id, panel } = await openMap(user, { lines: [line("a", [[1, 1], [4, 1]]), line("b", [[1, 3], [4, 3]]), line("c", [[1, 5], [4, 5]])] });
    await user.click(await panel.findByRole("button", { name: "Line 2" }));
    await user.click(within(await panel.findByRole("group", { name: "Line 2 type" })).getByRole("button", { name: "Wall" }));
    await waitFor(async () => expect((await stored(id)).lines[1].segments).toEqual(["wall"]));
    await user.click(panel.getByRole("button", { name: "Actions for Line 2" }));
    await user.click(panel.getByRole("menuitem", { name: "Delete" }));
    await waitFor(async () => expect((await stored(id)).lines.map((l) => l.id)).toEqual(["a", "c"]));
    expect(panel.getByRole("button", { name: "Undo" })).toHaveAttribute("title", expect.stringMatching(/^Undo Delete Line/));

    await undoKey(user);
    await waitFor(async () => expect((await stored(id)).lines.map((l) => l.id)).toEqual(["a", "b", "c"]));
    expect((await stored(id)).lines[1].segments).toEqual(["wall"]);
    await undoKey(user);
    await waitFor(async () => expect((await stored(id)).lines[1].segments).toEqual(["plain"]));
    await waitFor(() => expect(panel.getByRole("button", { name: "Redo" })).toBeEnabled());

    // A new edit: redo has nothing left
    await user.click(panel.getByRole("button", { name: "Line 1" }));
    await user.click(within(await panel.findByRole("group", { name: "Line 1 type" })).getByRole("button", { name: "Door" }));
    await waitFor(async () => expect((await stored(id)).lines[0].segments).toEqual(["door"]));
    await waitFor(() => expect(panel.getByRole("button", { name: "Redo" })).toBeDisabled());
  });

  it("leaves changes made outside the Map panel alone, and skips a step whose item was changed elsewhere", async () => {
    identitySvg();
    const user = userEvent.setup();
    render(<App />);
    const { id, mapId, panel } = await openMap(user, { markers: [marker("k", "Inn", 2, 2)] });
    // The DM places a Marker and draws a Line
    await user.keyboard("p");
    await user.click(await panel.findByTestId("map-marker-surface"));
    await waitFor(async () => expect((await stored(id)).markers).toHaveLength(2));
    await user.click(panel.getByRole("button", { name: "Draw" }));
    const surface = await panel.findByTestId("map-draw");
    await user.pointer({ target: surface, keys: "[MouseLeft]", coords: { clientX: 82, clientY: 41 } });
    await user.pointer({ target: surface, keys: "[MouseLeft]", coords: { clientX: 158, clientY: 43 } });
    await user.keyboard("{Enter}");
    await waitFor(async () => expect((await stored(id)).lines).toHaveLength(1));
    const placed = (await stored(id)).markers[1];

    // Elsewhere (an Encounter, another tab): a linked Token is added and the placed Marker renamed
    await updateMap(mapId, (m) => ({
      ...m, tokens: [...m.tokens, { id: "enc", name: "Goblin", color: "#0f0", x: 3, y: 3, combatantId: "c1" }],
      markers: m.markers.map((k) => (k.id === placed.id ? { ...k, name: "Renamed elsewhere" } : k)),
    }));
    await panel.findByRole("button", { name: "Token Goblin" });

    await undoKey(user); // the Line goes; the Token stays
    await waitFor(async () => expect((await stored(id)).lines).toHaveLength(0));
    expect((await stored(id)).tokens.map((t) => t.id)).toEqual(["enc"]);
    await undoKey(user); // the Marker step no longer matches: skipped, the renamed Marker stays
    await waitFor(() => expect(panel.getByRole("button", { name: "Undo" })).toBeDisabled());
    const after = await stored(id);
    expect(after.markers.map((k) => k.name)).toEqual(["Inn", "Renamed elsewhere"]);
    expect(after.tokens.map((t) => t.id)).toEqual(["enc"]);
  });

  it("mid-Line, undo removes the last point and records nothing; Cmd+Z in a text field leaves the Map alone", async () => {
    identitySvg();
    const user = userEvent.setup();
    render(<App />);
    const { id, panel } = await openMap(user, { lines: [line("a", [[1, 1], [4, 1]])] });
    await user.click(await panel.findByRole("button", { name: "Line 1" }));
    await user.click(within(await panel.findByRole("group", { name: "Line 1 type" })).getByRole("button", { name: "Wall" }));
    await waitFor(async () => expect((await stored(id)).lines[0].segments).toEqual(["wall"]));

    const field = panel.getByLabelText("Token name");
    await user.type(field, "Orc");
    await undoKey(user);
    expect((await stored(id)).lines[0].segments).toEqual(["wall"]);

    await user.click(panel.getByRole("button", { name: "Draw" }));
    const surface = await panel.findByTestId("map-draw");
    for (const x of [82, 158, 240]) await user.pointer({ target: surface, keys: "[MouseLeft]", coords: { clientX: x, clientY: 200 } });
    expect(panel.getByRole("status", { name: "Drawing" })).toHaveTextContent("Drawing 3 points");
    expect(panel.getByRole("button", { name: "Undo" })).toHaveAttribute("title", expect.stringMatching(/last point/));
    await undoKey(user);
    expect(panel.getByRole("status", { name: "Drawing" })).toHaveTextContent("Drawing 2 points");
    await user.click(panel.getByRole("button", { name: "Undo" }));
    expect(panel.getByRole("status", { name: "Drawing" })).toHaveTextContent("Drawing 1 point");
    expect((await stored(id)).lines[0].segments).toEqual(["wall"]); // the Map was never touched

    await user.keyboard("{Escape}{Escape}"); // drop the draft, back to Select
    await undoKey(user); // now the Wall change is undone
    await waitFor(async () => expect((await stored(id)).lines[0].segments).toEqual(["plain"]));
  });

  it("undoes and redoes a cut (Subtract shape) and a Token move", async () => {
    const user = userEvent.setup();
    render(<App />);
    const room = { ...line("room", [[1, 1], [9, 1], [9, 9], [1, 9]], true), area: { kind: "Room", color: "#00f" } };
    const { id, panel } = await openMap(user, { lines: [room, line("pillar", [[3, 3], [5, 3], [5, 5], [3, 5]], true)] });
    await user.click(await panel.findByRole("button", { name: "Shape 1" }));
    await user.click(await panel.findByRole("button", { name: "Subtract shape" }));
    await user.click(panel.getByRole("button", { name: "Shape 2" }));
    await waitFor(async () => expect((await stored(id)).lines[0].area?.holes).toHaveLength(1));
    await waitFor(() => expect(panel.getByRole("button", { name: "Undo" })).toHaveAttribute("title", expect.stringMatching(/^Undo Cut Area/)));
    await user.click(panel.getByRole("button", { name: "Undo" }));
    await waitFor(async () => expect((await stored(id)).lines[0].area?.holes).toBeUndefined());
    await user.click(panel.getByRole("button", { name: "Redo" }));
    await waitFor(async () => expect((await stored(id)).lines[0].area?.holes).toHaveLength(1));

    await user.type(panel.getByLabelText("Token name"), "Orc{Enter}");
    const orc = await panel.findByRole("button", { name: "Token Orc" });
    const at = (await stored(id)).tokens[0];
    orc.focus();
    await user.keyboard("{ArrowRight}");
    await waitFor(async () => expect((await stored(id)).tokens[0].x).toBe(at.x + 1));
    await waitFor(() => expect(panel.getByRole("button", { name: "Undo" })).toHaveAttribute("title", expect.stringMatching(/^Undo Move Token/)));
    await undoKey(user);
    await waitFor(async () => expect((await stored(id)).tokens[0].x).toBe(at.x));
    await undoKey(user); // then the Token's adding
    await waitFor(async () => expect((await stored(id)).tokens).toHaveLength(0));
  });

  it("lists the undo keys in the shortcut help", async () => {
    const user = userEvent.setup();
    render(<App />);
    await openMap(user);
    await user.keyboard("?");
    const map = within(await screen.findByLabelText("Map shortcuts"));
    expect(map.getByText(/^Undo the last Map edit/)).toBeInTheDocument();
    expect(map.getByText("Redo")).toBeInTheDocument();
  });

  it("typing a name is one step; a colour drag is one step until the field blurs", async () => {
    const user = userEvent.setup();
    render(<App />);
    const forest = { ...line("f", [[1, 1], [5, 1], [5, 5], [1, 5]], true), area: { kind: "Forest", color: "#00f" } };
    const { id, panel } = await openMap(user, { lines: [forest] });
    await user.click(await panel.findByRole("button", { name: "Shape 1" }));
    await user.type(await panel.findByLabelText("Area name"), "Grove");
    await user.click(panel.getByRole("button", { name: "Undo" })); // blurs the field (committing it) before the click lands
    await waitFor(async () => expect((await stored(id)).lines[0].area?.name).toBe("Grove"));
    expect(panel.getByRole("button", { name: "Undo" })).toHaveAttribute("title", expect.stringMatching(/^Undo Edit Area/));
    await user.click(panel.getByRole("button", { name: "Undo" }));
    await waitFor(async () => expect((await stored(id)).lines[0].area?.name).toBeUndefined());
    await waitFor(() => expect(panel.getByRole("button", { name: "Undo" })).toBeDisabled()); // one step, all of it

    await user.type(panel.getByLabelText("Token name"), "Orc{Enter}");
    const colour = await panel.findByLabelText("Colour of Orc");
    const first = (await stored(id)).tokens[0].color;
    for (const c of ["#111111", "#222222", "#333333"]) {
      fireEvent.change(colour, { target: { value: c } });
      await waitFor(async () => expect((await stored(id)).tokens[0].color).toBe(c));
    }
    fireEvent.blur(colour);
    fireEvent.change(colour, { target: { value: "#444444" } }); // after the blur: a step of its own
    await waitFor(async () => expect((await stored(id)).tokens[0].color).toBe("#444444"));
    await user.click(panel.getByRole("button", { name: "Undo" }));
    await waitFor(async () => expect((await stored(id)).tokens[0].color).toBe("#333333"));
    await user.click(panel.getByRole("button", { name: "Undo" }));
    await waitFor(async () => expect((await stored(id)).tokens[0].color).toBe(first)); // the three-colour drag was one step
  });

  it("undoing a Party Token move into a linked Area puts the party location back too (unless it was moved elsewhere since)", async () => {
    const user = userEvent.setup();
    render(<App />);
    const { id, mapId, panel } = await openMap(user);
    const town = await createLocation(id, { name: "Town", notes: "" }), wood = await createLocation(id, { name: "Wood", notes: "" });
    await setPartyLocation(id, town.id);
    const area = { ...line("w", [[1, -2], [6, -2], [6, 4], [1, 4]], true), area: { kind: "Forest", color: "#0f0", locationId: wood.id } };
    await updateMap(mapId, (m) => ({ ...m, lines: [area], partyToken: { x: 0, y: 0 } }));
    const party = await panel.findByRole("button", { name: "Party token" });
    party.focus();
    await user.keyboard("{ArrowRight}");
    await waitFor(async () => expect((await getCampaign(id))?.partyLocationId).toBe(wood.id));
    await waitFor(() => expect(panel.getByRole("button", { name: "Undo" })).toHaveAttribute("title", expect.stringMatching(/^Undo Move Party Token/)));

    await user.click(panel.getByRole("button", { name: "Undo" }));
    await waitFor(async () => expect((await getCampaign(id))?.partyLocationId).toBe(town.id));
    expect((await stored(id)).partyToken).toEqual({ x: 0, y: 0 });
    await user.click(panel.getByRole("button", { name: "Redo" }));
    await waitFor(async () => expect((await getCampaign(id))?.partyLocationId).toBe(wood.id));
    expect((await stored(id)).partyToken).toEqual({ x: 1, y: 0 });

    await setPartyLocation(id, null); // moved elsewhere (the Locations panel)
    await user.click(panel.getByRole("button", { name: "Undo" }));
    await waitFor(async () => expect((await stored(id)).partyToken).toEqual({ x: 0, y: 0 }));
    expect((await getCampaign(id))?.partyLocationId).toBeUndefined();
  });

  it("undo selects what it touched, pans only when none of it is in view and never zooms", async () => {
    const user = userEvent.setup();
    render(<App />);
    const { id, mapId, panel } = await openMap(user, { markers: [marker("inn", "Inn", 2, 2), marker("far", "Far", 400, 300)] });
    await user.click(await panel.findByRole("button", { name: "Marker Inn" }));
    await user.keyboard("{Delete}");
    await waitFor(async () => expect((await stored(id)).markers.map((k) => k.id)).toEqual(["far"]));
    const view = readMapView(mapId);
    await undoKey(user);
    await waitFor(() => expect(panel.getByLabelText("Marker name")).toHaveValue("Inn")); // selected again
    expect(readMapView(mapId)).toEqual(view); // it was in view: no pan

    act(() => writeMapView(mapId, { centre: { x: 400, y: 300 }, pxPerSquare: 32 }));
    await user.click(await panel.findByRole("button", { name: "Marker Far" }));
    await user.keyboard("{Delete}");
    await waitFor(async () => expect((await stored(id)).markers.map((k) => k.id)).toEqual(["inn"]));
    expect(panel.queryByLabelText("Marker name")).not.toBeInTheDocument();
    act(() => writeMapView(mapId, { centre: { x: 0, y: 0 }, pxPerSquare: 64 }));
    await undoKey(user);
    await waitFor(() => expect(panel.getByLabelText("Marker name")).toHaveValue("Far"));
    await waitFor(() => expect(readMapView(mapId)).toEqual({ centre: { x: 400, y: 300 }, pxPerSquare: 64 }));

    await user.keyboard("{Meta>}{Shift>}z{/Shift}{/Meta}"); // redo the delete: nothing left to select
    await waitFor(() => expect(panel.queryByLabelText("Marker name")).not.toBeInTheDocument());
  });
});

