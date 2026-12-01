import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "./App";
import { listCampaigns } from "./storage";
import { listMaps, updateMap, type MapLine } from "./storage/maps";

type User = ReturnType<typeof userEvent.setup>;
type P = [number, number];

const pts = (p: P[]) => p.map(([x, y]) => ({ x, y }));
const sq = (x: number, y: number, s: number): P[] => [[x, y], [x + s, y], [x + s, y + s], [x, y + s]];
const areaLine = (id: string, points: P[], holes?: P[][]): MapLine => ({
  id, closed: true, points: pts(points), segments: Array(points.length).fill("plain"),
  area: { kind: "Room", color: "#00f", ...(holes ? { holes: holes.map(pts) } : {}) },
});

async function openMap(user: User, lines: MapLine[]) {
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
  await updateMap((await listMaps(id))[0].id, (m) => ({ ...m, lines }));
  return { id, panel };
}
const stored = async (id: string) => (await listMaps(id))[0];

/** jsdom has no SVG transform: use the identity, so client pixels are canvas pixels (40 per square). Restored after each test. */
const proto = SVGSVGElement.prototype as unknown as Record<string, unknown>;
const saved = { ctm: proto.getScreenCTM, pt: proto.createSVGPoint };
beforeEach(() => {
  localStorage.clear();
  proto.getScreenCTM = () => ({ inverse: () => ({}) });
  proto.createSVGPoint = () => ({ x: 0, y: 0, matrixTransform() { return { x: this.x, y: this.y }; } });
});
afterEach(() => { proto.getScreenCTM = saved.ctm; proto.createSVGPoint = saved.pt; });
const at = (x: number, y: number) => ({ clientX: x * 40, clientY: y * 40 });
/** Presses a handle at square `from` and moves to square `to` (still pressed). */
const pressMove = (user: User, handle: HTMLElement, from: P, to: P) =>
  user.pointer([{ keys: "[MouseLeft>]", target: handle, coords: at(...from) }, { target: handle, coords: at(...to) }]);
const release = (user: User, handle: HTMLElement, to: P) => user.pointer({ keys: "[/MouseLeft]", target: handle, coords: at(...to) });
// A 4x4 room centred on (2, 2) with a Hole.
const room = () => areaLine("room", sq(0, 0, 4), [sq(1, 1, 1)]);

describe("Scale handles", () => {
  it("dragging a corner handle scales the Area and its Holes about the centre, saved on release", async () => {
    const user = userEvent.setup();
    render(<App />);
    const { id, panel } = await openMap(user, [room()]);
    await user.click(await panel.findByRole("button", { name: "Shape 1" }));
    const handle = await panel.findByRole("button", { name: "Scale Shape 1 from bottom-right corner" });
    expect(panel.getAllByRole("button", { name: /^Scale Shape 1 from / })).toHaveLength(4);
    await pressMove(user, handle, [6, 6], [10, 10]); // twice as far from the centre
    expect((await stored(id)).lines[0].points).toEqual(pts(sq(0, 0, 4))); // live only until release
    await release(user, handle, [10, 10]);
    await waitFor(async () => expect((await stored(id)).lines[0].points).toEqual(pts(sq(-2, -2, 8))));
    expect((await stored(id)).lines[0].area?.holes).toEqual([pts(sq(0, 0, 2))]);
    expect((await stored(id)).lines[0].area?.kind).toBe("Room");
  });

  it("Esc during a scale drag cancels it: nothing is saved and the Area stays selected", async () => {
    const user = userEvent.setup();
    render(<App />);
    const { id, panel } = await openMap(user, [room()]);
    const before = (await stored(id)).lines[0];
    await user.click(await panel.findByRole("button", { name: "Shape 1" }));
    const handle = await panel.findByRole("button", { name: "Scale Shape 1 from top-left corner" });
    await pressMove(user, handle, [-2, -2], [-6, -6]);
    await user.keyboard("{Escape}");
    await release(user, handle, [-6, -6]);
    await new Promise((r) => setTimeout(r, 50));
    expect((await stored(id)).lines[0]).toEqual(before);
    expect(panel.getByRole("group", { name: "Edit Shape 1" })).toBeInTheDocument();
  });

  it("shows no scale handles while Subtract shape waits", async () => {
    const user = userEvent.setup();
    render(<App />);
    const { panel } = await openMap(user, [room()]);
    await user.click(await panel.findByRole("button", { name: "Shape 1" }));
    expect(await panel.findByRole("button", { name: "Scale Shape 1 from top-right corner" })).toBeInTheDocument();
    await user.click(panel.getByRole("button", { name: "Subtract shape" }));
    expect(panel.queryByRole("button", { name: /^Scale Shape 1 from / })).not.toBeInTheDocument();
  });
});
