import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "./App";
import { createCampaign, getCampaign, setLastMode, setPartyLocation } from "./storage/campaigns";
import { getDb } from "./storage/db";
import { createLocation, deleteLocation } from "./storage/locations";
import { addPinnedNote, listPinnedNotes, removePinnedNote } from "./storage/notes";
import { exportCampaign, importCampaign } from "./storage/portability";

const hero = (campaignId: string, backstory: string) => ({ id: `${campaignId}-hero`, campaignId, name: "Blake", backstory });
const backstory = async (campaignId: string) => (await (await getDb()).get("party", `${campaignId}-hero`))?.backstory;
/** Puts the campaign's last update in the past, so a bump is visible. */
async function age(id: string, updatedAt = 5) {
  const db = await getDb();
  await db.put("campaigns", { ...(await db.get("campaigns", id))!, updatedAt });
}
const asFile = (data: unknown, name = "c.dungeon.json") => new File([JSON.stringify(data)], name, { type: "application/json" });
const updateFrom = async (user: ReturnType<typeof userEvent.setup>, ...files: File[]) => {
  await screen.findByRole("button", { name: /update campaigns from files/i });
  await user.upload(screen.getByLabelText(/update campaign files/i), files);
};
/** A campaign from before edits were tracked: its record has no marker and a stale updatedAt. */
async function untracked(name: string, story: string) {
  const db = await getDb();
  const id = `old-${name}`;
  await importCampaign({ ...(await exportCampaign((await createCampaign("tmp")).id))!, campaign: { id, name, createdAt: 1, updatedAt: 1 } });
  const data = (await exportCampaign(id))!;
  data.collections.party = [hero(id, story)];
  await importCampaign(data);
  expect((await db.get("campaigns", id))!.updatedAt).toBe(1);
  return id;
}

describe("Every edit counts towards the Campaign's last update", () => {
  it("covers direct writes, transactions, deletes, the party location and deleted Locations", async () => {
    const { id } = await createCampaign("C");
    const db = await getDb();
    const bumps = async (what: string, edit: () => Promise<unknown>) => {
      await age(id);
      await edit();
      expect((await getCampaign(id))!.updatedAt, what).toBeGreaterThan(5);
    };
    await bumps("add", () => db.add("party", hero(id, "a")));
    await bumps("put", () => db.put("party", hero(id, "b")));
    await bumps("delete", () => db.delete("party", `${id}-hero`));
    await bumps("transaction add", () => addPinnedNote(id, "note"));
    const [note] = await listPinnedNotes(id);
    await bumps("transaction delete", () => removePinnedNote(note.id));
    const inn = await createLocation(id, { name: "Inn", notes: "" } as never);
    await bumps("party location", () => setPartyLocation(id, inn.id));
    await bumps("delete Location", () => deleteLocation(inn.id));
  });

  it("ignores the last Mode, other Campaigns and failed writes", async () => {
    const { id } = await createCampaign("C");
    const other = await createCampaign("Other");
    const db = await getDb();
    await db.add("party", hero(other.id, "a"));
    await age(id);
    await age(other.id);
    await setLastMode(id, "combat");
    await db.put("party", hero(other.id, "b"));
    expect((await getCampaign(id))!.updatedAt).toBe(5);
    await age(other.id);
    await expect(db.add("party", hero(other.id, "dup"))).rejects.toThrow();
    expect((await getCampaign(other.id))!.updatedAt).toBe(5);
    expect(await backstory(other.id)).toBe("b");
  });
});

describe("Update campaigns from files never drops newer edits silently", () => {
  it("skips a file saved before the last party edit", async () => {
    const user = userEvent.setup();
    const { id } = await createCampaign("Mine");
    const db = await getDb();
    await db.add("party", hero(id, "old story"));
    const file = (await exportCampaign(id))!;
    await new Promise((r) => setTimeout(r, 5));
    await db.put("party", hero(id, "new story"));
    render(<App />);
    await updateFrom(user, asFile(file));
    expect(await screen.findByText(/Already up to date: 1/)).toHaveTextContent("Mine");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(await backstory(id)).toBe("new story");
  });

  it("asks when it can't tell whether the edits are newer: keep, then replace", async () => {
    const user = userEvent.setup();
    const id = await untracked("Old", "my story");
    const file = (await exportCampaign(id))!;
    file.collections.party = [hero(id, "file story")];
    render(<App />);

    await updateFrom(user, asFile(file));
    const dialog = await screen.findByRole("dialog", { name: /replace "Old"/i });
    expect(await backstory(id)).toBe("my story"); // nothing happens before the answer
    await user.click(within(dialog).getByRole("button", { name: /keep/i }));
    expect(await screen.findByText(/Kept as it was: Old/)).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(await backstory(id)).toBe("my story");

    await updateFrom(user, asFile(file));
    await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: /^replace/i }));
    expect(await screen.findByText(/Updated 1: Old/)).toBeInTheDocument();
    await waitFor(async () => expect(await backstory(id)).toBe("file story"));
  });

  it("asks about each such campaign in turn", async () => {
    const user = userEvent.setup();
    const a = await untracked("Aaa", "a mine");
    const b = await untracked("Bbb", "b mine");
    const [fa, fb] = [(await exportCampaign(a))!, (await exportCampaign(b))!];
    fa.collections.party = [];
    fb.collections.party = [hero(b, "b file")];
    render(<App />);
    await updateFrom(user, asFile(fa, "a.json"), asFile(fb, "b.json"));
    await user.click(within(await screen.findByRole("dialog", { name: /"Aaa"/ })).getByRole("button", { name: /keep/i }));
    await user.click(within(await screen.findByRole("dialog", { name: /"Bbb"/ })).getByRole("button", { name: /^replace/i }));
    expect(await screen.findByText(/Updated 1: Bbb/)).toBeInTheDocument();
    expect(await backstory(a)).toBe("a mine");
    expect(await backstory(b)).toBe("b file");
  });

  it("does not ask when the file only adds to the campaign", async () => {
    const user = userEvent.setup();
    const id = await untracked("Old", "my story");
    const file = (await exportCampaign(id))!;
    file.collections.notes = [{ id: "n", campaignId: id, kind: "pinned", text: "x", order: 0 }];
    render(<App />);
    await updateFrom(user, asFile(file));
    expect(await screen.findByText(/Updated 1: Old/)).toBeInTheDocument();
    expect(await listPinnedNotes(id)).toHaveLength(1);
  });

  it("uses only the newest of several files for one campaign", async () => {
    const user = userEvent.setup();
    const { id } = await createCampaign("Mine");
    await (await getDb()).add("party", hero(id, "x"));
    const base = (await exportCampaign(id))!;
    const at = (exportedAt: number, story: string) => ({ ...base, exportedAt, collections: { ...base.collections, party: [hero(id, story)] } });
    render(<App />);
    const now = Date.now();
    await updateFrom(user, asFile(at(now + 2000, "newest"), "new.json"), asFile(at(now + 1000, "older"), "older.json"));
    expect(await screen.findByText(/Updated 1: Mine/)).toBeInTheDocument();
    expect(screen.getByText(/Skipped older.json/)).toBeInTheDocument();
    expect(await backstory(id)).toBe("newest");
  });
});

describe("Import campaign warns about what the file is missing", () => {
  const importFile = async (user: ReturnType<typeof userEvent.setup>, data: unknown) => {
    await screen.findByRole("button", { name: /import campaign/i });
    await user.upload(screen.getByLabelText(/import campaign file/i), asFile(data));
    return screen.findByRole("dialog");
  };

  it("says so when the campaign was changed after the file was saved", async () => {
    const user = userEvent.setup();
    const { id } = await createCampaign("Mine");
    const file = (await exportCampaign(id))!;
    await new Promise((r) => setTimeout(r, 5));
    await (await getDb()).add("party", hero(id, "new"));
    render(<App />);
    expect(await importFile(user, file)).toHaveTextContent(/file is older than your campaign.*will be lost/i);
  });

  it("says it can't tell for a campaign from before edits were tracked", async () => {
    const user = userEvent.setup();
    const id = await untracked("Old", "mine");
    const file = (await exportCampaign(id))!;
    file.collections.party = [];
    render(<App />);
    expect(await importFile(user, file)).toHaveTextContent(/details that are not in this file.*will be lost/i);
  });

  it("gives no such warning for a newer file", async () => {
    const user = userEvent.setup();
    const { id } = await createCampaign("Mine");
    const file = { ...(await exportCampaign(id))!, exportedAt: Date.now() + 1000 };
    render(<App />);
    expect(await importFile(user, file)).not.toHaveTextContent(/will be lost/i);
  });
});
