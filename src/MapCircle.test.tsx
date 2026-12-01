import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "./App";
import { listCampaigns } from "./storage";
import { listMaps, updateMap, type MapLine } from "./storage/maps";
import { circleOutline, newCircle } from "./map/circle";

type User = ReturnType<typeof userEvent.setup>;

async function openMap(user: User, lines: MapLine[] = []) {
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
  if (lines.length) await updateMap((await listMaps(id))[0].id, (m) => ({ ...m, lines }));
  return { id, panel };
}
/** jsdom has no SVG transform: use the identity, so client pixels are canvas units (40 per square at battle scale). Restored after each test. */
const proto = SVGSVGElement.prototype as unknown as Record<string, unknown>;
const saved = { ctm: proto.getScreenCTM, pt: proto.createSVGPoint };
const identitySvg = () => {
  proto.getScreenCTM = () => ({ inverse: () => ({}) });
  proto.createSVGPoint = () => ({ x: 0, y: 0, matrixTransform() { return { x: this.x, y: this.y }; } });
};
afterEach(() => { proto.getScreenCTM = saved.ctm; proto.createSVGPoint = saved.pt; });
beforeEach(() => localStorage.clear());
const stored = async (id: string) => (await listMaps(id))[0];
const pressed = (panel: ReturnType<typeof within>, name: string) => panel.getByRole("button", { name }).getAttribute("aria-pressed");

describe("Circles on a Map (spec 0017)", () => {
  it("the Circle button and the C key pick the Circle tool; Cmd+C still copies; the ? dialog lists C", async () => {
    const user = userEvent.setup();
    render(<App />);
    const { panel } = await openMap(user, [newCircle({ x: 2, y: 2, r: 1 })]);
    await user.click(panel.getByRole("button", { name: "Circle" }));
    expect(pressed(panel, "Circle")).toBe("true");
    expect(panel.getByRole("button", { name: "Circle" })).toHaveAttribute("aria-keyshortcuts", "C");
    await user.keyboard("v");
    expect(pressed(panel, "Select")).toBe("true");
    await user.keyboard("c");
    expect(pressed(panel, "Circle")).toBe("true");
    await user.keyboard("c"); // the key again goes back to Select, like the buttons
    expect(pressed(panel, "Select")).toBe("true");

    await user.click(await panel.findByRole("button", { name: "Circle 1" }));
    await user.keyboard("{Meta>}c{/Meta}");
    expect(pressed(panel, "Select")).toBe("true");
    expect(await panel.findByLabelText("Map clipboard")).toHaveTextContent(/^Copied/);

    await user.keyboard("{Escape}{Escape}?");
    const help = within(await screen.findByLabelText("Map shortcuts"));
    expect(help.getByText("Circle tool (drag from the centre)")).toBeInTheDocument();
  });

  it("a Circle record is drawn as a true <circle>, not a path of points", async () => {
    const user = userEvent.setup();
    render(<App />);
    const { panel } = await openMap(user, [newCircle({ x: 2, y: 3, r: 1.5 })]);
    const shape = await panel.findByRole("button", { name: "Circle 1" });
    const drawn = shape.querySelector("circle.map-plain")!;
    expect(drawn).not.toBeNull();
    expect([drawn.getAttribute("cx"), drawn.getAttribute("cy"), drawn.getAttribute("r")]).toEqual(["80", "120", "60"]);
    expect(shape.querySelectorAll("line.map-plain")).toHaveLength(0);
    expect(shape.querySelector("circle.map-hit")).not.toBeNull();
  });

  it("dragging from the centre saves an unsnapped Circle as one undo step and selects it; a tiny drag makes nothing", async () => {
    identitySvg();
    const user = userEvent.setup();
    render(<App />);
    const { id, panel } = await openMap(user);
    await user.keyboard("c");
    const surface = await panel.findByTestId("map-circle-surface");
    await user.pointer([
      { target: surface, keys: "[MouseLeft>]", coords: { clientX: 81, clientY: 82 } },
      { target: surface, coords: { clientX: 141, clientY: 82 } },
    ]);
    expect(panel.getByLabelText("Circle radius")).toHaveTextContent("8 ft"); // 1.5 squares = 7.5 ft, shown in whole ft
    await user.pointer({ target: surface, keys: "[/MouseLeft]", coords: { clientX: 201, clientY: 82 } });
    await waitFor(async () => expect((await stored(id)).lines).toHaveLength(1));
    const c = (await stored(id)).lines[0];
    expect(c).toMatchObject({ closed: true, circle: { x: 81 / 40, y: 82 / 40 } }); // the centre is where the press was, not snapped
    expect(c.circle!.r).toBeCloseTo(3, 9);
    expect(c.points).toHaveLength(64);
    await waitFor(() => expect(pressed(panel, "Select")).toBe("true"));
    expect(panel.getByRole("button", { name: "Circle 1" })).toHaveAttribute("aria-pressed", "true");
    expect(panel.getByRole("button", { name: "Undo" })).toHaveAttribute("title", expect.stringMatching(/^Undo Draw Circle/));

    await user.keyboard("c");
    const again = await panel.findByTestId("map-circle-surface");
    await user.pointer([
      { target: again, keys: "[MouseLeft>]", coords: { clientX: 300, clientY: 300 } },
      { target: again, keys: "[/MouseLeft]", coords: { clientX: 302, clientY: 300 } },
    ]);
    await new Promise((r) => setTimeout(r, 50));
    expect((await stored(id)).lines).toHaveLength(1);
    expect(pressed(panel, "Circle")).toBe("true");
  });
  it("a selected Circle has no point handles", async () => {
    const user = userEvent.setup();
    render(<App />);
    const { panel } = await openMap(user, [newCircle({ x: 2, y: 2, r: 1 })]);
    await user.click(await panel.findByRole("button", { name: "Circle 1" }));
    expect(panel.getByRole("button", { name: "Circle 1" })).toHaveAttribute("aria-pressed", "true");
    expect(panel.queryByRole("button", { name: /^Point \d+ of Circle 1$/ })).not.toBeInTheDocument();
  });

  it("a lone Circle shows a centre and a radius handle and no scale box; a multi-selection with a Circle shows the scale box", async () => {
    const user = userEvent.setup();
    render(<App />);
    const line: MapLine = { id: "l1", closed: false, points: [{ x: 5, y: 5 }, { x: 7, y: 5 }], segments: ["plain"] };
    const { panel } = await openMap(user, [newCircle({ x: 2, y: 2, r: 1 }), line]);
    await user.click(await panel.findByRole("button", { name: "Circle 1" }));
    expect(panel.getByRole("button", { name: "Move Circle 1 by its centre" })).toBeInTheDocument();
    expect(panel.getByRole("button", { name: "Resize Circle 1 by its radius" })).toBeInTheDocument();
    expect(panel.queryByRole("button", { name: /^Scale Circle 1 from/ })).not.toBeInTheDocument();
    await user.keyboard("{Shift>}");
    await user.click(panel.getByRole("button", { name: "Line 1" }));
    await user.keyboard("{/Shift}");
    await panel.findByLabelText("Selection summary");
    expect(panel.getAllByRole("button", { name: /^Scale selection from/ })).toHaveLength(4);
    expect(panel.queryByRole("button", { name: /by its (centre|radius)$/ })).not.toBeInTheDocument();
  });

  it("dragging the centre handle moves the Circle (radius kept) as one undo step 'Move Circle'; the radius handle resizes it", async () => {
    identitySvg();
    const user = userEvent.setup();
    render(<App />);
    const circle = newCircle({ x: 2, y: 2, r: 1 });
    const { id, panel } = await openMap(user, [circle]);
    await user.click(await panel.findByRole("button", { name: "Circle 1" }));
    const centre = panel.getByRole("button", { name: "Move Circle 1 by its centre" });
    await user.pointer([
      { target: centre, keys: "[MouseLeft>]", coords: { clientX: 80, clientY: 80 } },
      { target: centre, coords: { clientX: 110, clientY: 90 } },
      { target: centre, keys: "[/MouseLeft]", coords: { clientX: 130, clientY: 100 } },
    ]);
    await waitFor(async () => expect((await stored(id)).lines[0].circle).toEqual({ x: 3.25, y: 2.5, r: 1 }));
    expect((await stored(id)).lines[0].points).toEqual(circleOutline({ x: 3.25, y: 2.5, r: 1 }));
    expect(panel.getByRole("button", { name: "Undo" })).toHaveAttribute("title", expect.stringMatching(/^Undo Move Circle/));

    const radius = panel.getByRole("button", { name: "Resize Circle 1 by its radius" }); // now at (4.25, 2.5) squares
    await user.pointer([
      { target: radius, keys: "[MouseLeft>]", coords: { clientX: 170, clientY: 100 } },
      { target: radius, coords: { clientX: 210, clientY: 100 } },
    ]);
    expect(panel.getByLabelText("Circle radius")).toHaveTextContent("10 ft"); // 2 squares
    await user.pointer({ target: radius, keys: "[/MouseLeft]", coords: { clientX: 250, clientY: 100 } });
    await waitFor(async () => expect((await stored(id)).lines[0].circle).toEqual({ x: 3.25, y: 2.5, r: 3 }));
    expect(panel.queryByLabelText("Circle radius")).not.toBeInTheDocument();
    expect(panel.getByRole("button", { name: "Undo" })).toHaveAttribute("title", expect.stringMatching(/^Undo Resize Circle/));
    await user.keyboard("{Meta>}z{/Meta}");
    await waitFor(async () => expect((await stored(id)).lines[0].circle).toEqual({ x: 3.25, y: 2.5, r: 1 }));
    await user.keyboard("{Meta>}z{/Meta}");
    await waitFor(async () => expect((await stored(id)).lines[0]).toEqual(circle));
  });

  it("copy and paste keeps a Circle a Circle, its outline regenerated where it lands", async () => {
    const user = userEvent.setup();
    render(<App />);
    const { id, panel } = await openMap(user, [newCircle({ x: 2, y: 3, r: 1.5 }, "wall")]);
    await user.click(await panel.findByRole("button", { name: "Circle 1" }));
    await user.keyboard("{Meta>}c{/Meta}");
    await user.keyboard("{Meta>}v{/Meta}");
    await waitFor(async () => expect((await stored(id)).lines).toHaveLength(2));
    const pasted = (await stored(id)).lines[1];
    expect(pasted.circle).toEqual({ x: 0, y: 0, r: 1.5 }); // the pointer is off the Map: centred on the view centre
    expect(pasted.points).toEqual(circleOutline(pasted.circle!));
    expect(pasted.segments.every((k) => k === "wall")).toBe(true);
    const drawn = (await panel.findByRole("button", { name: "Circle 2" })).querySelector("circle.map-wall")!;
    expect(drawn.getAttribute("r")).toBe("60");
  });

  it("a nudge moves a Circle in a selection as a Circle; undo restores it exactly", async () => {
    const user = userEvent.setup();
    render(<App />);
    const circle = newCircle({ x: 2, y: 2, r: 1 });
    const line: MapLine = { id: "l1", closed: false, points: [{ x: 5, y: 5 }, { x: 7, y: 5 }], segments: ["plain"] };
    const { id, panel } = await openMap(user, [circle, line]);
    await user.click(await panel.findByRole("button", { name: "Circle 1" }));
    await user.keyboard("{Shift>}");
    await user.click(panel.getByRole("button", { name: "Line 1" }));
    await user.keyboard("{/Shift}");
    await panel.findByLabelText("Selection summary");
    await user.keyboard("{ArrowRight}");
    await waitFor(async () => expect((await stored(id)).lines[1].points[0]).toEqual({ x: 6, y: 5 }));
    const moved = (await stored(id)).lines[0];
    expect(moved.circle).toEqual({ x: 3, y: 2, r: 1 });
    expect(moved.points).toEqual(circleOutline(moved.circle!));
    await user.keyboard("{Meta>}z{/Meta}");
    await waitFor(async () => expect((await stored(id)).lines[0]).toEqual(circle));
  });

  it("the Line editor shows the radius and one plain/wall outline control that sets every segment, as one undo step", async () => {
    const user = userEvent.setup();
    render(<App />);
    const { id, panel } = await openMap(user, [newCircle({ x: 2, y: 2, r: 4 })]);
    await user.click(await panel.findByRole("button", { name: "Circle 1" }));
    const editor = within(panel.getByRole("group", { name: "Edit Circle 1" }));
    expect(editor.getByText("Radius 20 ft")).toBeInTheDocument();
    const outline = within(editor.getByRole("group", { name: "Circle 1 outline" }));
    expect(outline.getAllByRole("button").map((b) => b.textContent)).toEqual(["Plain", "Wall"]);
    expect(outline.getByRole("button", { name: "Plain" })).toHaveAttribute("aria-pressed", "true");
    expect(editor.queryByText("All segments")).not.toBeInTheDocument();
    expect(editor.queryByRole("button", { name: /route/i })).not.toBeInTheDocument();

    await user.click(outline.getByRole("button", { name: "Wall" }));
    await waitFor(async () => expect((await stored(id)).lines[0].segments.every((k) => k === "wall")).toBe(true));
    expect((await stored(id)).lines[0].segments).toHaveLength(64);
    expect(panel.getByRole("button", { name: "Circle 1" }).querySelector("circle.map-wall")).not.toBeNull();
    expect(outline.getByRole("button", { name: "Wall" })).toHaveAttribute("aria-pressed", "true");
    await user.keyboard("{Meta>}z{/Meta}");
    await waitFor(async () => expect((await stored(id)).lines[0].segments.every((k) => k === "plain")).toBe(true));
  });

  it("a click on a Circle's outline selects the whole Circle: no segment buttons, no per-segment controls", async () => {
    const user = userEvent.setup();
    render(<App />);
    const { panel } = await openMap(user, [newCircle({ x: 2, y: 2, r: 1 }, "wall")]);
    const circle = await panel.findByRole("button", { name: "Circle 1" });
    await user.click(circle.querySelector("circle.map-hit")!);
    expect(circle).toHaveAttribute("aria-pressed", "true");
    expect(panel.queryByRole("button", { name: /^Segment \d+ of Circle 1$/ })).not.toBeInTheDocument();
    expect(document.querySelectorAll(".map-seg-hit")).toHaveLength(0);
    await user.click(circle.querySelector("circle.map-hit")!); // again: still the whole outline
    const editor = within(panel.getByRole("group", { name: "Edit Circle 1" }));
    expect(editor.queryByText(/^Segment \d+$/)).not.toBeInTheDocument();
    expect(editor.getByRole("group", { name: "Circle 1 outline" })).toBeInTheDocument();
  });

  it("Turn into Shape makes an ordinary 32-point Shape with point handles, as one undo step; undo restores the Circle", async () => {
    const user = userEvent.setup();
    render(<App />);
    const circle = newCircle({ x: 2, y: 2, r: 2 }, "wall");
    const { id, panel } = await openMap(user, [circle]);
    await user.click(await panel.findByRole("button", { name: "Circle 1" }));
    await user.click(panel.getByRole("button", { name: "Actions for Circle 1" }));
    await user.click(panel.getByRole("menuitem", { name: "Turn into Shape" }));
    await waitFor(async () => expect((await stored(id)).lines[0].circle).toBeUndefined());
    const shape = (await stored(id)).lines[0];
    expect(shape).toMatchObject({ id: circle.id, closed: true });
    expect(shape.points).toHaveLength(32);
    expect(shape.segments).toEqual(Array(32).fill("wall"));
    expect(await panel.findByRole("button", { name: "Shape 1" })).toHaveAttribute("aria-pressed", "true");
    expect(panel.getAllByRole("button", { name: /^Point \d+ of Shape 1$/ })).toHaveLength(32);
    expect(within(panel.getByRole("group", { name: "Shape 1 type" })).getByRole("button", { name: "Door" })).toBeInTheDocument();
    expect(panel.getByRole("button", { name: "Undo" })).toHaveAttribute("title", expect.stringMatching(/^Undo Turn Circle into Shape/));
    await user.keyboard("{Meta>}z{/Meta}");
    await waitFor(async () => expect((await stored(id)).lines[0]).toEqual(circle));
    expect(await panel.findByRole("button", { name: "Circle 1" })).toBeInTheDocument();
  });

  describe("Circle Areas (ticket 05)", () => {
    const sq = (x: number, y: number, n: number) => [{ x, y }, { x: x + n, y }, { x: x + n, y: y + n }, { x, y: y + n }];
    const shape = (id: string, points: { x: number; y: number }[], extra: Partial<MapLine> = {}): MapLine =>
      ({ id, closed: true, points, segments: Array(points.length).fill("plain"), ...extra });
    const lake = () => ({ ...newCircle({ x: 2, y: 2, r: 2 }), area: { kind: "Lake", color: "#00f" } });
    const fillOf = (id: string) => document.querySelector(`[data-area="${id}"]`)!;
    const subtractWith = async (user: User, panel: ReturnType<typeof within>, target: string, cutter: string) => {
      await user.click(await panel.findByRole("button", { name: target }));
      await user.click(await panel.findByRole("button", { name: "Subtract shape" }));
      await user.click(panel.getByRole("button", { name: cutter }));
    };

    it("Make area keeps a Circle a Circle with a round <circle> fill; Unmake area gives the plain Circle back", async () => {
      const user = userEvent.setup();
      render(<App />);
      const circle = newCircle({ x: 2, y: 2, r: 2 });
      const { id, panel } = await openMap(user, [circle]);
      await user.click(await panel.findByRole("button", { name: "Circle 1" }));
      await user.click(panel.getByRole("button", { name: "Make area" }));
      await waitFor(async () => expect((await stored(id)).lines[0].area).toBeDefined());
      expect((await stored(id)).lines[0].circle).toEqual(circle.circle);
      await waitFor(() => expect(fillOf(circle.id)?.tagName.toLowerCase()).toBe("circle"));
      expect([fillOf(circle.id).getAttribute("cx"), fillOf(circle.id).getAttribute("r")]).toEqual(["80", "80"]);

      await user.click(panel.getByRole("button", { name: "Unmake area" }));
      await waitFor(async () => expect((await stored(id)).lines[0]).toEqual(circle));
      expect(fillOf(circle.id)).toBeNull();
      expect(panel.getByRole("button", { name: "Circle 1" }).querySelector("circle.map-plain")).not.toBeNull();
    });

    it("a cut fully inside makes a Hole and keeps the Circle: drawn as two arcs plus the Hole ring, even-odd, not a polygon", async () => {
      const user = userEvent.setup();
      render(<App />);
      const area = lake();
      const { id, panel } = await openMap(user, [area, shape("rock", sq(1.5, 1.5, 1))]);
      await subtractWith(user, panel, "Circle 1", "Shape 1");
      await waitFor(async () => expect((await stored(id)).lines[0].area?.holes).toHaveLength(1));
      const l = (await stored(id)).lines[0];
      expect(l.circle).toEqual(area.circle);
      expect(l.points).toEqual(area.points);
      expect((await stored(id)).lines[1]).toEqual(shape("rock", sq(1.5, 1.5, 1))); // the cutter stays
      await waitFor(() => expect(fillOf(area.id)?.tagName.toLowerCase()).toBe("path"));
      const d = fillOf(area.id).getAttribute("d")!;
      expect(fillOf(area.id)).toHaveAttribute("fill-rule", "evenodd");
      expect(d.match(/A/g)).toHaveLength(2); // the outline: two arcs
      expect(d.match(/L/g)).toHaveLength(3); // only the square Hole's ring has points, never the 64-point outline
    });

    it("a cut across the edge asks Cut notch? saying the Circle becomes a Shape; Yes saves an ordinary Shape outline", async () => {
      const user = userEvent.setup();
      render(<App />);
      const area = lake();
      const { id, panel } = await openMap(user, [area, shape("bite", sq(3.5, 1, 2))]);
      await subtractWith(user, panel, "Circle 1", "Shape 1");
      const ask = await panel.findByRole("group", { name: "Cut notch" });
      expect(ask).toHaveTextContent("Cut notch? The new outline of Lake is shown dashed. The Circle becomes a Shape.");
      await user.click(within(ask).getByRole("button", { name: "Yes" }));
      await waitFor(async () => expect((await stored(id)).lines[0].circle).toBeUndefined());
      const l = (await stored(id)).lines[0];
      expect(l.area).toEqual({ kind: "Lake", color: "#00f" });
      expect(l.points).not.toEqual(area.points);
      await waitFor(() => expect(fillOf(area.id)?.tagName.toLowerCase()).toBe("path"));
      expect(fillOf(area.id).getAttribute("d")).not.toMatch(/A/);
      expect(await panel.findByRole("button", { name: "Shape 1" })).toBeInTheDocument(); // now an ordinary Shape
    });

    it("a selected Circle Area shows its Hole point handles (not outline ones); dragging one saves the Hole and keeps the Circle", async () => {
      identitySvg();
      const user = userEvent.setup();
      render(<App />);
      const area = { ...lake(), area: { kind: "Lake", color: "#00f", holes: [sq(1.5, 1.5, 1)] } };
      const { id, panel } = await openMap(user, [area]);
      await user.click(await panel.findByRole("button", { name: "Circle 1" }));
      const handle = await panel.findByRole("button", { name: "Point 3 of Hole 1 of Lake" });
      expect(panel.queryByRole("button", { name: /^Point \d+ of (Lake|Circle 1)$/ })).not.toBeInTheDocument();
      await user.pointer([{ keys: "[MouseLeft>]", target: handle }, { target: handle, coords: { clientX: 120, clientY: 80 } }, { keys: "[/MouseLeft]", target: handle }]);
      await waitFor(async () => expect((await stored(id)).lines[0].area?.holes?.[0][2]).toEqual({ x: 3, y: 2 })); // snapped to the grid
      const after = (await stored(id)).lines[0];
      expect(after.circle).toEqual(area.circle);
      expect(after.points).toEqual(area.points);
      // A Hole dragged across the edge asks Cut notch?, and says the Circle becomes a Shape.
      await user.pointer([{ keys: "[MouseLeft>]", target: handle }, { target: handle, coords: { clientX: 200, clientY: 100 } }, { keys: "[/MouseLeft]", target: handle }]);
      expect(await panel.findByRole("group", { name: "Cut notch" })).toHaveTextContent("The Circle becomes a Shape.");
    });

    it("a Circle cuts a round Hole out of another Area and stays on the Map", async () => {
      const user = userEvent.setup();
      render(<App />);
      const cutter = newCircle({ x: 2, y: 2, r: 1 });
      const room = shape("room", sq(-1, -1, 6), { area: { kind: "Room", color: "#0f0" } });
      const { id, panel } = await openMap(user, [room, cutter]);
      await subtractWith(user, panel, "Shape 1", "Circle 1");
      await waitFor(async () => expect((await stored(id)).lines[0].area?.holes).toHaveLength(1));
      const after = await stored(id);
      expect(after.lines[0].area!.holes![0]).toHaveLength(64);
      expect(after.lines[0].points).toEqual(room.points);
      expect(after.lines[1]).toEqual(cutter);
    });
  });
});
