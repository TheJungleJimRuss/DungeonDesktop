import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "./App";
import { listCampaigns } from "./storage";
import { listMaps, updateMap, type MapLine, type MapMarker, type MapRecord, type MapToken } from "./storage/maps";

type User = ReturnType<typeof userEvent.setup>;

const area = (id: string, kind: string, x: number, locked = false): MapLine => ({
  id, closed: true, points: [{ x, y: 0 }, { x: x + 3, y: 0 }, { x: x + 3, y: 3 }, { x, y: 3 }], segments: ["plain", "plain", "plain", "plain"],
  area: { kind, color: "#0a0", ...(locked ? { locked: true } : {}) },
});
const marker = (id: string, name: string, x: number, y: number): MapMarker => ({ id, x, y, name, color: "#000", icon: "pin", note: "" });
const token = (id: string, name: string, x: number, y: number): MapToken => ({ id, name, color: "#f00", x, y });

async function openMap(user: User, seed: Partial<MapRecord>) {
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
  await updateMap(mapId, (m) => ({ ...m, ...seed })); // seeded straight into the database: not an undo step
  return { id, panel };
}
const stored = async (id: string) => (await listMaps(id))[0];
const shiftClick = async (user: User, el: Element) => { await user.keyboard("{Shift>}"); await user.click(el); await user.keyboard("{/Shift}"); };
const seed = () => ({
  lines: [area("a1", "Forest", 0), area("a2", "Lake", 4), area("a3", "Base", -6, true)],
  markers: [marker("k1", "Inn", 2, 5)], tokens: [token("t1", "Orc", -3, 5)], partyToken: { x: 5, y: 5 },
});

beforeEach(() => localStorage.clear());

describe("Map selection", () => {
  it("Shift-click adds and removes items; the summary counts them by kind and single editors hide", async () => {
    const user = userEvent.setup();
    render(<App />);
    const { panel } = await openMap(user, seed());
    await user.click(await panel.findByRole("button", { name: "Area Forest" }));
    expect(await panel.findByRole("group", { name: "Area of Shape 1" })).toBeInTheDocument(); // one click: the single editors, as before

    await shiftClick(user, panel.getByRole("button", { name: "Area Lake" }));
    await shiftClick(user, panel.getByRole("button", { name: "Marker Inn" }));
    expect(await panel.findByLabelText("Selection summary")).toHaveTextContent("3 selected (2 Areas, 1 Marker)");
    expect(panel.queryByRole("group", { name: /^Area of / })).not.toBeInTheDocument();
    expect(panel.queryByRole("group", { name: /^Edit / })).not.toBeInTheDocument();
    expect(panel.getByRole("button", { name: "Shape 2" })).toHaveAttribute("aria-pressed", "true");
    expect(panel.getByRole("button", { name: "Marker Inn" })).toHaveAttribute("aria-pressed", "true");

    await shiftClick(user, panel.getByRole("button", { name: "Token Orc" }));
    await shiftClick(user, panel.getByRole("button", { name: "Party token" }));
    expect(panel.getByLabelText("Selection summary")).toHaveTextContent("5 selected (2 Areas, 1 Marker, 1 Token, 1 Party Token)");

    await shiftClick(user, panel.getByRole("button", { name: "Area Lake" })); // again: removed
    expect(panel.getByLabelText("Selection summary")).toHaveTextContent("4 selected (1 Area, 1 Marker, 1 Token, 1 Party Token)");
    expect(panel.getByRole("button", { name: "Shape 2" })).toHaveAttribute("aria-pressed", "false");

    await shiftClick(user, panel.getByRole("button", { name: "Marker Inn" }));
    await shiftClick(user, panel.getByRole("button", { name: "Token Orc" }));
    await shiftClick(user, panel.getByRole("button", { name: "Party token" }));
    expect(panel.queryByLabelText("Selection summary")).not.toBeInTheDocument(); // back to one: its editor again
    expect(panel.getByRole("group", { name: "Area of Shape 1" })).toBeInTheDocument();
  });

  it("Shift-click adds a locked Area, which a plain click passes through", async () => {
    const user = userEvent.setup();
    render(<App />);
    const { panel } = await openMap(user, seed());
    await user.click(await panel.findByRole("button", { name: "Area Forest" }));
    await shiftClick(user, panel.getByRole("button", { name: "Area Base" }));
    expect(await panel.findByLabelText("Selection summary")).toHaveTextContent("2 selected (2 Areas)");
  });

  it("Delete removes the whole selection as one undo step; Esc drops the selection", async () => {
    const user = userEvent.setup();
    render(<App />);
    const { id, panel } = await openMap(user, seed());
    await user.click(await panel.findByRole("button", { name: "Area Forest" }));
    await shiftClick(user, panel.getByRole("button", { name: "Marker Inn" }));
    await shiftClick(user, panel.getByRole("button", { name: "Token Orc" }));
    await shiftClick(user, panel.getByRole("button", { name: "Party token" }));
    await panel.findByLabelText("Selection summary");
    await user.keyboard("{Delete}");
    await waitFor(async () => {
      const m = await stored(id);
      expect(m.lines.map((l) => l.id)).toEqual(["a2", "a3"]);
      expect(m.markers).toEqual([]);
      expect(m.tokens).toEqual([]);
      expect(m.partyToken).toBeUndefined();
    });
    expect(panel.queryByLabelText("Selection summary")).not.toBeInTheDocument();

    await user.keyboard("{Meta>}z{/Meta}"); // one step brings all four back, selected
    await waitFor(async () => {
      const m = await stored(id);
      expect(m.lines).toHaveLength(3);
      expect(m.markers).toHaveLength(1);
      expect(m.tokens).toHaveLength(1);
      expect(m.partyToken).toEqual({ x: 5, y: 5 });
    });
    expect(await panel.findByLabelText("Selection summary")).toHaveTextContent("4 selected (1 Area, 1 Marker, 1 Token, 1 Party Token)");

    await user.keyboard("{Escape}");
    expect(panel.queryByLabelText("Selection summary")).not.toBeInTheDocument();
    expect(panel.getByRole("button", { name: "Marker Inn" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("region", { name: "Map" })).toBeInTheDocument(); // Esc stayed in the Map
  });

  it("the selection's Row menu deletes it", async () => {
    const user = userEvent.setup();
    render(<App />);
    const { id, panel } = await openMap(user, seed());
    await user.click(await panel.findByRole("button", { name: "Area Forest" }));
    await shiftClick(user, panel.getByRole("button", { name: "Area Lake" }));
    await user.click(await panel.findByRole("button", { name: "Actions for selection" }));
    await user.click(panel.getByRole("menuitem", { name: "Delete" }));
    await waitFor(async () => expect((await stored(id)).lines.map((l) => l.id)).toEqual(["a3"]));
    await user.keyboard("{Meta>}z{/Meta}");
    await waitFor(async () => expect((await stored(id)).lines).toHaveLength(3));
    expect(await panel.findByLabelText("Selection summary")).toHaveTextContent("2 selected (2 Areas)");
  });

  it("a click on the Party Token selects it alone, and Delete removes it", async () => {
    const user = userEvent.setup();
    render(<App />);
    const { id, panel } = await openMap(user, seed());
    await user.click(await panel.findByRole("button", { name: "Marker Inn" }));
    await user.click(panel.getByRole("button", { name: "Party token" }));
    expect(panel.getByRole("button", { name: "Party token" })).toHaveAttribute("aria-pressed", "true");
    expect(panel.queryByLabelText("Marker name")).not.toBeInTheDocument();
    await user.keyboard("{Delete}");
    await waitFor(async () => expect((await stored(id)).partyToken).toBeUndefined());
  });

  it("arrow keys nudge the whole selection, each nudge one undo step; a lone Token still moves alone", async () => {
    const user = userEvent.setup();
    render(<App />);
    const { id, panel } = await openMap(user, seed());
    await user.click(await panel.findByRole("button", { name: "Area Forest" }));
    await shiftClick(user, panel.getByRole("button", { name: "Marker Inn" }));
    await shiftClick(user, panel.getByRole("button", { name: "Token Orc" }));
    await panel.findByLabelText("Selection summary");
    await user.keyboard("{ArrowRight}");
    await waitFor(async () => expect((await stored(id)).tokens[0]).toMatchObject({ x: -2, y: 5 }));
    await user.keyboard("{ArrowDown}");
    await waitFor(async () => {
      const m = await stored(id);
      expect(m.lines.find((l) => l.id === "a1")!.points[0]).toEqual({ x: 1, y: 1 }); // a Token in the selection: one square per nudge
      expect(m.markers[0]).toMatchObject({ x: 3, y: 6 });
      expect(m.tokens[0]).toMatchObject({ x: -2, y: 6 });
      expect(m.lines.find((l) => l.id === "a2")!.points[0]).toEqual({ x: 4, y: 0 }); // not selected: stays
      expect(m.partyToken).toEqual({ x: 5, y: 5 });
    });
    await user.keyboard("{Meta>}z{/Meta}"); // one nudge back
    await waitFor(async () => {
      const m = await stored(id);
      expect(m.lines.find((l) => l.id === "a1")!.points[0]).toEqual({ x: 1, y: 0 });
      expect(m.markers[0]).toMatchObject({ x: 3, y: 5 });
      expect(m.tokens[0]).toMatchObject({ x: -2, y: 5 });
    });
    expect(await panel.findByLabelText("Selection summary")).toHaveTextContent("3 selected (1 Area, 1 Marker, 1 Token)");

    await user.keyboard("{Escape}");
    panel.getByRole("button", { name: "Token Orc" }).focus(); // one Token: its own arrow keys, as before
    await user.keyboard("{ArrowLeft}");
    await waitFor(async () => expect((await stored(id)).tokens[0]).toMatchObject({ x: -3, y: 5 }));
    expect((await stored(id)).markers[0]).toMatchObject({ x: 3, y: 5 });
  });

  it("holding an arrow key keeps nudging the selection; the held press is one undo step", async () => {
    const user = userEvent.setup();
    render(<App />);
    const { id, panel } = await openMap(user, seed());
    await user.click(await panel.findByRole("button", { name: "Area Forest" }));
    await shiftClick(user, panel.getByRole("button", { name: "Token Orc" }));
    await panel.findByLabelText("Selection summary");
    const hold = async (to: number) => {
      fireEvent.keyDown(document.body, { key: "ArrowRight", code: "ArrowRight" });
      await waitFor(async () => expect((await stored(id)).tokens[0].x).toBe(to - 2));
      fireEvent.keyDown(document.body, { key: "ArrowRight", code: "ArrowRight", repeat: true });
      fireEvent.keyDown(document.body, { key: "ArrowRight", code: "ArrowRight", repeat: true });
      fireEvent.keyUp(document.body, { key: "ArrowRight", code: "ArrowRight" });
      await waitFor(async () => expect((await stored(id)).tokens[0].x).toBe(to));
    };
    await hold(0); // -3, then three squares right
    await hold(3); // a second held press: a step of its own
    expect((await stored(id)).lines.find((l) => l.id === "a1")!.points[0]).toEqual({ x: 6, y: 0 });
    await user.keyboard("{Meta>}z{/Meta}");
    await waitFor(async () => expect((await stored(id)).tokens[0].x).toBe(0));
    await user.keyboard("{Meta>}z{/Meta}");
    await waitFor(async () => expect((await stored(id)).tokens[0].x).toBe(-3));
    expect((await stored(id)).lines.find((l) => l.id === "a1")!.points[0]).toEqual({ x: 0, y: 0 });
  });

  it("Shift-click on empty Map keeps the selection; a plain click clears it", async () => {
    const user = userEvent.setup();
    render(<App />);
    const { panel } = await openMap(user, seed());
    await user.click(await panel.findByRole("button", { name: "Area Forest" }));
    await shiftClick(user, panel.getByRole("button", { name: "Marker Inn" }));
    await panel.findByLabelText("Selection summary");
    await shiftClick(user, panel.getByTestId("map-pan"));
    expect(panel.getByLabelText("Selection summary")).toHaveTextContent("2 selected (1 Area, 1 Marker)");
    await user.click(panel.getByTestId("map-pan"));
    expect(panel.queryByLabelText("Selection summary")).not.toBeInTheDocument();
    expect(panel.getByRole("button", { name: "Marker Inn" })).toHaveAttribute("aria-pressed", "false");
  });
});
