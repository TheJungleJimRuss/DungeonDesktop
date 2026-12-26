import { isOldShapeMap, stripLocationPosition } from "./maps";
import type { IDBPDatabase } from "idb";
import { normalizeDashboard } from "./dashboard";
import { withBlankFields, withoutBlankFields } from "../party/blankFields";
import { COLLECTIONS, getDb, type DungeonDB, type CampaignRecord, type CollectionName, type CollectionRecord } from "./db";

export const EXPORT_FORMAT = "dungeon-desktop-campaign";
export const EXPORT_VERSION = 1;

export interface CampaignExport {
  format: typeof EXPORT_FORMAT;
  version: number;
  exportedAt: number;
  campaign: CampaignRecord;
  collections: Record<CollectionName, CollectionRecord[]>;
}

export type ParseResult = { ok: true; data: CampaignExport } | { ok: false; error: string };

/** Builds the export document: the Campaign record plus every per-Campaign collection. */
export async function exportCampaign(id: string): Promise<CampaignExport | undefined> {
  return exportCampaignFrom(await getDb(), id);
}
/** The same from an already-open database (the old-Maps notice reads a database that has not been upgraded yet). */
export async function exportCampaignFrom(db: IDBPDatabase<DungeonDB>, id: string): Promise<CampaignExport | undefined> {
  const tx = db.transaction(["campaigns", ...COLLECTIONS], "readonly");
  const campaign = await tx.objectStore("campaigns").get(id);
  if (!campaign) return undefined;
  const collections = {} as Record<CollectionName, CollectionRecord[]>;
  for (const name of COLLECTIONS) collections[name] = await tx.objectStore(name).index("byCampaign").getAll(id);
  await tx.done;
  // Old Maps (from before spec 0009) may carry a background image, which does not survive JSON as bytes: it travels as a data URL.
  collections.maps = await Promise.all(collections.maps.map((r) => convertImage(r, (v) => (isStored(v) ? toDataUrl(v) : v))));
  collections.party = collections.party.map(withBlankFields);
  return { format: EXPORT_FORMAT, version: EXPORT_VERSION, exportedAt: Date.now(), campaign, collections };
}

// Old exports may carry `edges` and `battleMaps` collections: only COLLECTIONS names are read, so they are ignored (as is the `map` copy in a saved encounter, dropped on import).

interface StoredImage { type: string; data: ArrayBuffer; }
const isStored = (v: unknown): v is StoredImage => typeof v === "object" && v !== null && typeof (v as StoredImage).type === "string" && typeof (v as StoredImage).data?.byteLength === "number";
function toDataUrl(img: StoredImage): string {
  const bytes = new Uint8Array(img.data);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:${img.type};base64,${btoa(bin)}`;
}
/** Returns a copy of the row with the (old Map) background image converted by `convert` (rows without one come back as they are). */
async function convertImage(row: CollectionRecord, convert: (v: unknown) => Promise<unknown> | unknown): Promise<CollectionRecord> {
  const map = row as { background?: { image?: unknown } };
  const img = map.background?.image;
  if (img === undefined) return row;
  return { ...row, background: { ...map.background, image: await convert(img) } } as CollectionRecord;
}

const withoutKeys = (row: CollectionRecord, keys: string[]): CollectionRecord => Object.fromEntries(Object.entries(row).filter(([k]) => !keys.includes(k))) as CollectionRecord;
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Validates file text as a Campaign export. Never throws. */
export function parseCampaignFile(text: string): ParseResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: "This file is not valid JSON, so it cannot be imported." };
  }
  if (!isObject(raw) || raw.format !== EXPORT_FORMAT) {
    return { ok: false, error: "This file is not a Dungeon Desktop campaign export." };
  }
  if (raw.version !== EXPORT_VERSION) {
    return {
      ok: false,
      error: `Unsupported export version ${String(raw.version)}. This site can import version ${EXPORT_VERSION}.`,
    };
  }
  const c = raw.campaign;
  if (
    !isObject(c) ||
    typeof c.id !== "string" || !c.id ||
    typeof c.name !== "string" ||
    typeof c.createdAt !== "number" ||
    typeof c.updatedAt !== "number"
  ) {
    return { ok: false, error: "The campaign in this file is missing required details." };
  }
  const rawCollections = raw.collections ?? {};
  if (!isObject(rawCollections)) return { ok: false, error: "The collections in this file are malformed." };
  const collections = {} as Record<CollectionName, CollectionRecord[]>;
  for (const name of COLLECTIONS) {
    const rows = rawCollections[name] ?? [];
    if (!Array.isArray(rows)) return { ok: false, error: `The "${name}" data in this file is malformed.` };
    for (const row of rows) {
      if (!isObject(row) || typeof row.id !== "string" || !row.id || row.campaignId !== c.id) {
        return { ok: false, error: `The "${name}" data in this file is malformed.` };
      }
    }
    collections[name] = rows as CollectionRecord[];
  }
  const { dashboard: rawDashboard, ...rest } = c as unknown as CampaignRecord;
  // A damaged Dashboard never blocks an import; unknown panel ids are dropped when it is read.
  const dashboard = normalizeDashboard(rawDashboard);
  const campaign: CampaignRecord = dashboard ? { ...rest, dashboard } : rest;
  return { ok: true, data: { format: EXPORT_FORMAT, version: EXPORT_VERSION, exportedAt: Number(raw.exportedAt) || 0, campaign, collections } };
}

export async function campaignExists(id: string): Promise<boolean> {
  return (await (await getDb()).get("campaigns", id)) !== undefined;
}

/** The file's contents as they are stored: without blank sheet fields and the old Map data that is no longer used. */
function importable(data: CampaignExport): CampaignExport {
  const collections = { ...data.collections };
  // Maps from before the endless Map (spec 0009) are skipped, and so are the links to them: an Encounter's `mapId` and spot, and a saved encounter's `mapId`, Tokens and spot.
  const kept = (collections.maps ?? []).filter((m) => !isOldShapeMap(m));
  const skipped = new Set((collections.maps ?? []).filter(isOldShapeMap).map((m) => m.id));
  collections.maps = kept;
  collections.encounters = (collections.encounters ?? []).map((row) => (skipped.has(row.mapId as string) ? withoutKeys(row, ["mapId", "spot"]) : row));
  // Saved encounters used to carry a copy of their Battle Map; it is ignored now.
  collections.savedEncounters = (collections.savedEncounters ?? []).map(({ map: _map, ...row }) => (skipped.has(row.mapId as string) ? withoutKeys(row as CollectionRecord, ["mapId", "tokens", "spot"]) : row as CollectionRecord));
  // Older exports: Locations carried a map position.
  collections.locations = (collections.locations ?? []).map(stripLocationPosition);
  collections.party = (collections.party ?? []).map(withoutBlankFields);
  return { ...data, collections };
}

/** Same JSON value, whatever the order of the keys (undefined counts as absent, as it does in a file). */
function sameValue(a: unknown, b: unknown): boolean {
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => sameValue(v, b[i]));
  if (isObject(a) && isObject(b)) return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((k) => sameValue(a[k], b[k]));
  return a === b;
}

/**
 * What replacing the stored Campaign with a file would do to edits made here:
 * - "older": the Campaign was changed after the file was saved, so those changes would be lost.
 * - "unsure": the Campaign is from before edits were tracked, and it holds details the file does not.
 * - "safe": the file is newer, or nothing here would be lost.
 */
export type ReplaceRisk = "older" | "unsure" | "safe";

export async function replaceRisk(data: CampaignExport): Promise<ReplaceRisk> {
  const { campaign, exportedAt, collections } = importable(data);
  const stored = await exportCampaign(campaign.id);
  if (!stored) return "safe";
  stored.collections.party = stored.collections.party.map(withoutBlankFields);
  if (exportedAt <= stored.campaign.updatedAt) return "older";
  if (stored.campaign.editsTracked) return "safe";
  const { partyLocationId } = stored.campaign;
  if (partyLocationId && partyLocationId !== campaign.partyLocationId) return "unsure";
  const loses = COLLECTIONS.some((name) => {
    const inFile = new Map(collections[name].map((row) => [row.id, row]));
    return stored.collections[name].some((row) => !sameValue(row, inFile.get(row.id)));
  });
  return loses ? "unsure" : "safe";
}

/** Writes the Campaign, replacing any existing Campaign with the same id (and its collection rows). */
export async function importCampaign(file: CampaignExport): Promise<CampaignRecord> {
  const data = importable(file);
  const db = await getDb();
  const tx = db.transaction(["campaigns", ...COLLECTIONS], "readwrite");
  const id = data.campaign.id;
  // Refuse (before changing anything) to clobber rows that belong to a different Campaign.
  for (const name of COLLECTIONS) {
    const store = tx.objectStore(name);
    for (const row of data.collections[name]) {
      const existing = await store.get(row.id);
      if (existing && existing.campaignId !== id) throw new Error("A record in this file clashes with another campaign.");
    }
  }
  for (const name of COLLECTIONS) {
    const store = tx.objectStore(name);
    for (const key of await store.index("byCampaign").getAllKeys(id)) await store.delete(key);
    for (const row of data.collections[name]) await store.put(row);
  }
  await tx.objectStore("campaigns").put(data.campaign);
  await tx.done;
  return data.campaign;
}

export interface UpdateSummary {
  updated: string[];
  /** Existing campaigns whose file was not newer than the stored campaign. */
  upToDate: string[];
  /** Files with no matching campaign, or that could not be read: "file name: reason". */
  skipped: string[];
  /** Nothing written yet: the stored campaign holds details the file does not, and may be the newer one. The DM decides. */
  unsure: { existingName: string; fileName: string; data: CampaignExport }[];
}

/**
 * Updates existing Campaigns from exported JSON files. A file replaces the Campaign with the same id only
 * when it was exported after the Campaign was last updated; files with no matching Campaign are skipped.
 * With several files for one Campaign, only the newest counts.
 */
export async function updateCampaignsFromFiles(files: { name: string; text: string }[]): Promise<UpdateSummary> {
  const summary: UpdateSummary = { updated: [], upToDate: [], skipped: [], unsure: [] };
  const newest = new Map<string, { name: string; data: CampaignExport }>();
  for (const file of files) {
    const parsed = parseCampaignFile(file.text);
    if (!parsed.ok) {
      summary.skipped.push(`${file.name}: ${parsed.error}`);
      continue;
    }
    const { data } = parsed;
    const other = newest.get(data.campaign.id);
    const older = other && data.exportedAt <= other.data.exportedAt ? file : other;
    if (older) summary.skipped.push(`${older.name}: a newer file for this campaign was chosen too`);
    if (older !== file) newest.set(data.campaign.id, { name: file.name, data });
  }
  for (const { name, data } of newest.values()) {
    const existing = await (await getDb()).get("campaigns", data.campaign.id);
    if (!existing) {
      summary.skipped.push(`${name}: no campaign with this id exists here`);
      continue;
    }
    const risk = await replaceRisk(data);
    if (risk === "older") summary.upToDate.push(existing.name);
    else if (risk === "unsure") summary.unsure.push({ existingName: existing.name, fileName: name, data });
    else {
      try {
        summary.updated.push((await importCampaign(data)).name);
      } catch (e) {
        summary.skipped.push(`${name}: ${e instanceof Error ? e.message : "update failed"}`);
      }
    }
  }
  return summary;
}
