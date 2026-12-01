import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "./App";
import { listCampaigns } from "./storage";
import { listMaps, updateMap, type MapLine } from "./storage/maps";
import { addPartyMember } from "./storage/party";
import { setMonsterSource } from "./srd/monsters";
import { FIXTURE_MONSTERS } from "./srd/fixtures";
import { INK } from "./theme/inks";

type User = ReturnType<typeof userEvent.setup>;
type Q = ReturnType<typeof within>;

async function openCampaign(user: User) {
  await user.type(await screen.findByRole("textbox", { name: /new campaign name/i }), "Alpha");
  await user.click(screen.getByRole("button", { name: /create campaign/i }));
  await screen.findByText("Alpha");
  await user.click(within(screen.getByRole("listitem", { name: "Alpha" })).getByRole("button", { name: /open/i }));
  await screen.findByRole("heading", { name: /dashboard/i });
  return (await listCampaigns())[0].id;
}
async function openMap(user: User, lines: MapLine[] = []) {
  const id = await openCampaign(user);
  await user.keyboard("{Alt>}2{/Alt}");
  const panel = within(await screen.findByRole("region", { name: "Map" }));
  await user.click(await panel.findByRole("button", { name: "New map" }));
  await panel.findByRole("button", { name: "Grid" });
  if (lines.length) await updateMap((await listMaps(id))[0].id, (m) => ({ ...m, lines }));
  return { id, panel };
}
const stored = async (id: string) => (await listMaps(id))[0];
const shape = (id: string): MapLine => ({ id, closed: true, points: [{ x: 2, y: 2 }, { x: 5, y: 2 }, { x: 5, y: 5 }, { x: 2, y: 5 }], segments: ["plain", "plain", "plain", "plain"] });
const setText = (el: HTMLElement, v: string) => { fireEvent.change(el, { target: { value: v } }); fireEvent.blur(el); };
const pressed = (q: Q) => q.getAllByRole("button", { name: /^Ink: / }).filter((b: HTMLElement) => b.getAttribute("aria-pressed") === "true").map((b: HTMLElement) => b.getAttribute("aria-label"));

/** jsdom has no SVG transform: use the identity, so client pixels are canvas pixels. Restored after each test. */
const proto = SVGSVGElement.prototype as unknown as Record<string, unknown>;
const saved = { ctm: proto.getScreenCTM, pt: proto.createSVGPoint };
afterEach(() => { proto.getScreenCTM = saved.ctm; proto.createSVGPoint = saved.pt; setMonsterSource(null); });
beforeEach(() => localStorage.clear());

describe("Ink palette on the Map", () => {
  it("a new Area is lapis; an Ink swatch stores its colour and shows as current; the free colour input still works", async () => {
    const user = userEvent.setup();
    render(<App />);
    const { id, panel } = await openMap(user, [shape("s")]);
    await user.click(await panel.findByRole("button", { name: "Shape 1" }));
    await user.click(await panel.findByRole("button", { name: "Make area" }));
    await waitFor(async () => expect((await stored(id)).lines[0].area?.color).toBe(INK.lapis));
    const editor = within(await panel.findByRole("group", { name: "Ink palette for the Area" }));
    expect(pressed(editor)).toEqual(["Ink: Lapis"]);

    await user.click(editor.getByRole("button", { name: "Ink: Jade" }));
    await waitFor(async () => expect((await stored(id)).lines[0].area?.color).toBe(INK.jade));
    await waitFor(() => expect(pressed(editor)).toEqual(["Ink: Jade"]));
    expect(panel.getByLabelText("Area color")).toHaveValue(INK.jade);

    setText(panel.getByLabelText("Area color"), "#00aa00");
    await waitFor(async () => expect((await stored(id)).lines[0].area?.color).toBe("#00aa00"));
    await waitFor(() => expect(pressed(editor)).toEqual([]));
  });

  it("a new Marker is ochre; an Ink swatch in its editor stores that colour", async () => {
    proto.getScreenCTM = () => ({ inverse: () => ({}) });
    proto.createSVGPoint = () => ({ x: 0, y: 0, matrixTransform() { return { x: this.x, y: this.y }; } });
    const user = userEvent.setup();
    render(<App />);
    const { id, panel } = await openMap(user);
    await user.click(panel.getByRole("button", { name: "Marker" }));
    fireEvent.click(await panel.findByTestId("map-marker-surface"), { clientX: 120, clientY: 80 });
    await panel.findByRole("button", { name: "Marker Marker 1" });
    await waitFor(async () => expect((await stored(id)).markers[0].color).toBe(INK.ochre));
    const editor = within(await panel.findByRole("group", { name: "Ink palette for the Marker" }));
    expect(pressed(editor)).toEqual(["Ink: Ochre"]);
    await user.click(editor.getByRole("button", { name: "Ink: Violet" }));
    await waitFor(async () => expect((await stored(id)).markers[0].color).toBe(INK.violet));
    await waitFor(() => expect(pressed(editor)).toEqual(["Ink: Violet"]));
  });

  it("a free Token is umber by default, takes the ink picked in the Add token form, and a row swatch recolours it", async () => {
    const user = userEvent.setup();
    render(<App />);
    const { id, panel } = await openMap(user);
    const form = within(panel.getByRole("form", { name: "Add token" }));
    expect(form.getByRole("group", { name: "Ink palette for the new Token" })).toBeInTheDocument();
    expect(pressed(form)).toEqual(["Ink: Umber"]);
    await user.type(form.getByLabelText("Token name"), "Rock");
    await user.click(form.getByRole("button", { name: /^add token$/i }));
    const rock = await panel.findByRole("button", { name: "Token Rock" });
    await waitFor(async () => expect((await stored(id)).tokens[0].color).toBe(INK.umber));

    await user.click(form.getByRole("button", { name: "Ink: Slate" }));
    expect(pressed(form)).toEqual(["Ink: Slate"]);
    expect(form.getByLabelText("Token colour")).toHaveValue(INK.slate);
    await user.type(form.getByLabelText("Token name"), "Log");
    await user.click(form.getByRole("button", { name: /^add token$/i }));
    await waitFor(async () => expect((await stored(id)).tokens.find((t) => t.name === "Log")?.color).toBe(INK.slate));

    // Only the selected Token's row offers swatches
    const row = within(panel.getByRole("listitem", { name: "Token row Rock" }));
    expect(row.queryByRole("group", { name: "Ink palette for Rock" })).toBeNull();
    await user.click(rock);
    const swatches = within(await row.findByRole("group", { name: "Ink palette for Rock" }));
    expect(within(panel.getByRole("listitem", { name: "Token row Log" })).queryByRole("button", { name: /^Ink: / })).toBeNull();
    expect(pressed(swatches)).toEqual(["Ink: Umber"]);
    await user.click(swatches.getByRole("button", { name: "Ink: Gold" }));
    await waitFor(async () => expect((await stored(id)).tokens.find((t) => t.name === "Rock")?.color).toBe(INK.gold));
    await waitFor(() => expect(pressed(swatches)).toEqual(["Ink: Gold"]));
  });

  it("Encounter Tokens are jade for the party, rubric for monsters and slate for ad-hoc; the Party Token is gold", async () => {
    setMonsterSource(async () => FIXTURE_MONSTERS);
    const user = userEvent.setup();
    render(<App />);
    const id = await openCampaign(user);
    await addPartyMember(id, { name: "Thia", class: "Rogue", level: 1, ac: 14, maxHp: 10, passivePerception: 12, notes: "" });
    await user.keyboard("{Alt>}1{/Alt}");
    await screen.findByRole("heading", { name: /^combat$/i });
    await user.click(await screen.findByRole("button", { name: /start encounter/i }));
    await screen.findByRole("option", { name: "Thia" });
    await user.selectOptions(screen.getByLabelText("Add Party member"), "Thia");
    const box = await screen.findByRole("searchbox", { name: /search monsters/i });
    await user.type(box, "goblin");
    await user.click(await screen.findByRole("button", { name: "Add Goblin Warrior" }));
    await user.type(await screen.findByLabelText("Ad-hoc name"), "Bandit");
    await user.type(screen.getByLabelText("Ad-hoc HP"), "10");
    await user.click(screen.getByRole("button", { name: /add ad-hoc/i }));
    const map = within(await screen.findByRole("region", { name: "Map" }));
    await user.click(map.getByRole("button", { name: /add tokens for all combatants/i }));
    await map.findByRole("button", { name: "Token Bandit" });
    await waitFor(async () => {
      const colour = Object.fromEntries((await stored(id)).tokens.map((t) => [t.name, t.color]));
      expect(colour).toEqual({ Thia: INK.jade, "Goblin Warrior": INK.rubric, Bandit: INK.slate });
    });

    await user.click(map.getByRole("button", { name: "Add party token" }));
    const party = await map.findByRole("button", { name: "Party token" });
    expect(party.querySelector("circle")).toHaveAttribute("fill", INK.gold);
  });
});
