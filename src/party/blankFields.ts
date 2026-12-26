/** Exported files list every character sheet field, blank when unset; reading a file turns those blanks back into "unset". */
import type { PartyMember } from "../storage/party";
import type { CollectionRecord } from "../storage/db";
import { SKILLS } from "./sheet";

type OptionalKeys<T> = { [K in keyof T]-?: undefined extends T[K] ? K : never }[keyof T];
/** The sheet's own bookkeeping, where "absent" has a meaning of its own; exported only when present. */
type Bookkeeping = "manual" | "autoAdded" | "autoFeatures" | "autoProficiencies";

const NO_SKILLS = Object.fromEntries(SKILLS.map((s) => [s.key, ""]));

/** One blank per optional field: the compiler asks for a new one when PartyMember gains a field. */
const BLANKS: Record<Exclude<OptionalKeys<PartyMember>, Bookkeeping>, unknown> = {
  playerName: "", race: "", speciesId: "", subspecies: "", subspeciesId: "", classId: "", subclass: "", subclassId: "",
  background: "", backgroundId: "", alignment: "",
  // null, not 0: no XP and 0 XP differ, and no current HP means full. Unset abilities read as 10s.
  xp: null, currentHp: null, abilities: null,
  inspiration: false, speed: "", hitDice: "", saveProficiencies: [], skills: NO_SKILLS,
  spellcastingAbility: "", spellSlotsMax: [], spellSlotsUsed: [], spells: [], attacks: [],
  features: [], proficiencies: [], languages: [], equipment: [], coins: {}, personality: "", backstory: "",
  damageResistances: [], damageImmunities: [], damageVulnerabilities: [],
};

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isBlank = (v: unknown, blank: unknown) =>
  v === undefined || v === null || v === "" || (v === false && blank === false) || (typeof v === "object" && Object.keys(v).length === 0);

/** The stored member with every unset sheet field added as a blank. */
export function withBlankFields<T extends CollectionRecord>(row: T): T {
  const out: Record<string, unknown> = { ...row };
  for (const [key, blank] of Object.entries(BLANKS)) if (out[key] === undefined) out[key] = structuredClone(blank);
  if (isObject(out.skills)) out.skills = { ...NO_SKILLS, ...Object.fromEntries(Object.entries(out.skills).filter(([, v]) => v !== undefined)) };
  return out as unknown as T;
}

/** The member as it is stored: blank sheet fields (and blank skills) are left out. */
export function withoutBlankFields<T extends CollectionRecord>(row: T): T {
  const out: Record<string, unknown> = { ...row };
  if (isObject(out.skills)) out.skills = Object.fromEntries(Object.entries(out.skills).filter(([, v]) => v));
  for (const [key, blank] of Object.entries(BLANKS)) if (key in out && isBlank(out[key], blank)) delete out[key];
  return out as unknown as T;
}
