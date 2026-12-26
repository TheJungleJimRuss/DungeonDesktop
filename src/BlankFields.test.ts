import { SKILLS } from "./party/sheet";
import { createCampaign } from "./storage/campaigns";
import { getDb } from "./storage/db";
import { addPartyMember, listParty } from "./storage/party";
import { exportCampaign, importCampaign, parseCampaignFile, replaceRisk } from "./storage/portability";

const quick = { name: "Drago", class: "Barbarian", level: 1, ac: 14, maxHp: 15, passivePerception: 10, notes: "" };
const fileOf = async (id: string) => JSON.parse(JSON.stringify(await exportCampaign(id)));
const parsed = (doc: unknown) => {
  const r = parseCampaignFile(JSON.stringify(doc));
  if (!r.ok) throw new Error(r.error);
  return r.data;
};

describe("Unset character sheet fields in the exported file", () => {
  it("are listed, but blank", async () => {
    const { id } = await createCampaign("C");
    await addPartyMember(id, quick);
    const [row] = (await fileOf(id)).collections.party;
    expect(row).toMatchObject({ ...quick, hitDice: "", speed: "", classId: "", personality: "", backstory: "", spells: [], attacks: [], languages: [],
      saveProficiencies: [], xp: null, currentHp: null, abilities: null, coins: {}, inspiration: false });
    expect(row.skills).toEqual(Object.fromEntries(SKILLS.map((s) => [s.key, ""])));
    expect(row).not.toHaveProperty("autoAdded");
  });

  it("keep the values that are set, with only the other skills blank", async () => {
    const { id } = await createCampaign("C");
    await addPartyMember(id, { ...quick, hitDice: "1d12", xp: 0, currentHp: 0, skills: { stealth: "expertise" } });
    const [row] = (await fileOf(id)).collections.party;
    expect(row).toMatchObject({ hitDice: "1d12", xp: 0, currentHp: 0 });
    expect(row.skills).toMatchObject({ stealth: "expertise", athletics: "" });
  });

  it("import as unset again, and filled-in ones import as typed", async () => {
    const { id } = await createCampaign("C");
    await addPartyMember(id, { ...quick, skills: { stealth: "expertise" } });
    const before = await listParty(id);
    const doc = await fileOf(id);
    await importCampaign(parsed(doc));
    expect(await listParty(id)).toEqual(before);

    Object.assign(doc.collections.party[0], { hitDice: "1d12" });
    doc.collections.party[0].skills.athletics = "proficient";
    await importCampaign(parsed(doc));
    expect((await listParty(id))[0]).toEqual({ ...before[0], hitDice: "1d12", skills: { stealth: "expertise", athletics: "proficient" } });
  });

  it("do not count as details an older file lacks", async () => {
    const { id } = await createCampaign("C");
    await addPartyMember(id, { ...quick, hitDice: "", equipment: [] });
    const doc = await fileOf(id);
    for (const [k, v] of Object.entries(doc.collections.party[0])) if (v === null || typeof v === "object" || v === "" || v === false) delete doc.collections.party[0][k];
    doc.collections.party[0].notes = "";
    const db = await getDb();
    const { editsTracked: _t, ...old } = (await db.get("campaigns", id))!;
    await db.put("campaigns", { ...old, updatedAt: 1 });
    expect(await replaceRisk(parsed(doc))).toBe("safe");
  });
});
