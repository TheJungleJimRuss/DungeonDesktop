/** Pure Encounter rules: numbering, initiative order, turns and rounds. No storage, no React. */
import type { AppliedCondition } from "./conditions";

export type CombatantKind = "party" | "monster" | "adhoc" | "lair";

export interface Combatant {
  id: string;
  kind: CombatantKind;
  name: string;
  /** Current HP (on a record from before HP tracking, the max). */
  hp: number;
  /** Maximum HP; absent on older records, where `hp` is the max. */
  maxHp?: number;
  /** Temporary HP, absorbed before HP; absent means 0. */
  tempHp?: number;
  /** Dexterity modifier added to the initiative roll (0 for party and ad-hoc). */
  dexMod: number;
  /** undefined until rolled or typed in. */
  initiative?: number;
  /** Source monster id (SRD id or `custom:<id>`), when it came from search. */
  monsterId?: string;
  /** Source Party member id, for kind "party" (the panel shows their sheet numbers). */
  partyId?: string;
  /** Conditions currently on this combatant (see ./conditions); absent means none. */
  conditions?: AppliedCondition[];
  /** Concentrating on a spell (spell name optional); absent when not concentrating. */
  concentrating?: { spell?: string };
  /** DC of the pending concentration save the DM was reminded of; cleared when dismissed. */
  concentrationCheckDc?: number;
  /** Legendary actions per round (3 for SRD creatures) and the uses left this round. */
  legendaryMax?: number;
  legendaryLeft?: number;
  /** For kind "lair": the round in which the DM used this lair action. */
  lairUsedRound?: number;
  /** Death saving throws for a party member at 0 HP; absent while above 0 HP. */
  deathSaves?: { successes: number; failures: number };
  /** A monster split out of its Monster group: it has its own initiative slot. Absent = grouped. */
  solo?: boolean;
}

export interface Encounter {
  id: string;
  campaignId: string;
  combatants: Combatant[];
  round: number;
  /** The combatant whose turn it is; undefined while the Encounter is empty. */
  activeId?: string;
  startedAt: number;
  /** The Map this Encounter is played on (a record in `maps`). Absent only on Encounters from before Maps. */
  mapId?: string;
  /** Where on the Map the fight is, in squares: the view centre when it started. New Combatant Tokens are placed from here. */
  spot?: { x: number; y: number };
  /** True once the DM has advanced a turn; before that the top of the order is always active. */
  started?: boolean;
  /** What happens at 0 HP: keep the combatant greyed out (default) or remove it. */
  defeatMode?: "grey" | "remove";
  /** Warnings from the last turn change (e.g. a condition ended); the DM dismisses them. */
  notices?: string[];
}

export type NewCombatant = Omit<Combatant, "id" | "initiative"> & { initiative?: number };

export const abilityMod = (score: number) => Math.floor((score - 10) / 2);

export function newEncounter(campaignId: string): Encounter {
  return { id: crypto.randomUUID(), campaignId, combatants: [], round: 1, startedAt: Date.now() };
}

// --- Monster groups and slots ---

/** The group a Combatant belongs to: its monster (id, or base name without " N"); undefined for non-monsters and split-out ones. */
export function groupKeyOf(c: Pick<Combatant, "kind" | "solo" | "monsterId" | "name">): string | undefined {
  if (c.kind !== "monster" || c.solo) return undefined;
  return c.monsterId ? `id:${c.monsterId}` : `name:${c.name.replace(/ \d+$/, "")}`;
}

/** One place in the Initiative Order: a lone Combatant or a Monster group (members in order). */
export interface Slot { members: Combatant[]; /** More than one member sharing the slot. */ grouped: boolean; /** The group's name without its number, e.g. "Goblin". */ name: string }

/** The list as slots, in order of first appearance. A group sits where its first member is. */
function slotsOfList(list: Combatant[]): Slot[] {
  const slots: Slot[] = [];
  const byKey = new Map<string, Slot>();
  for (const c of list) {
    const key = groupKeyOf(c);
    const found = key ? byKey.get(key) : undefined;
    if (found) { found.members.push(c); found.grouped = true; continue; }
    const slot: Slot = { members: [c], grouped: false, name: c.name.replace(/ \d+$/, "") };
    if (key) byKey.set(key, slot);
    slots.push(slot);
  }
  // A group's members list in number order (Goblin 1, 2, 3), even after a split-out copy rejoins.
  const num = (c: Combatant) => Number(/ (\d+)$/.exec(c.name)?.[1] ?? Infinity);
  for (const s of slots) if (s.grouped) s.members.sort((a, b) => num(a) - num(b));
  return slots;
}

/** The Initiative Order as slots. A slot's number is its first member's. */
export const slotsOf = (e: Encounter): Slot[] => slotsOfList(e.combatants);

/** The Combatant that stands for a slot (the active one): its first member that is still up, else its first. */
export const slotLead = (s: Slot): Combatant => s.members.find((m) => !isDefeated(m)) ?? s.members[0];

const slotIndexOf = (slots: Slot[], id: string | undefined) => slots.findIndex((s) => s.members.some((m) => m.id === id));

/** The slot holding this Combatant. */
export const slotOf = (e: Encounter, id: string | undefined): Slot | undefined => slotsOf(e).find((s) => s.members.some((m) => m.id === id));

/** The slot whose turn it is. */
export const activeSlot = (e: Encounter): Slot | undefined => slotOf(e, e.activeId);

/** True when this Combatant acts in the active turn (the active Combatant, or a member of its group). */
export const isInActiveSlot = (e: Encounter, id: string): boolean => !!activeSlot(e)?.members.some((m) => m.id === id);

/** Descending initiative by slot (a group counts as one, with its first member's number); unrolled last; ties and unrolled keep their order. Group members stay together and share that number. */
function sorted(list: Combatant[]): Combatant[] {
  const rank = (s: Slot) => s.members[0].initiative ?? -Infinity;
  return slotsOfList(list).map((s, i) => ({ s, i })).sort((a, b) => (rank(b.s) - rank(a.s)) || a.i - b.i)
    .flatMap(({ s }) => s.members.map((m) => (m.initiative === s.members[0].initiative ? m : { ...m, initiative: s.members[0].initiative })));
}

const withList = (e: Encounter, combatants: Combatant[]): Encounter => {
  const list = sorted(combatants);
  return { ...e, combatants: list, activeId: e.started ? (e.activeId ?? list[0]?.id) : (list.length ? slotLead(slotsOfList(list)[0]).id : undefined) };
};

/** Adds a combatant. Copies of one monster become "Goblin 1", "Goblin 2", ... (the first is renamed once a second arrives). */
export function addCombatant(e: Encounter, input: NewCombatant): Encounter {
  let list = e.combatants;
  let name = input.name;
  if (input.kind === "lair" && list.some((c) => c.kind === "lair" && c.monsterId === input.monsterId)) return e;
  if (input.kind === "monster") {
    const same = (n: string) => n === input.name || new RegExp(`^${input.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} \\d+$`).test(n);
    const copies = list.filter((c) => c.kind === "monster" && same(c.name));
    if (copies.length) {
      list = list.map((c) => (copies.includes(c) && c.name === input.name ? { ...c, name: `${input.name} 1` } : c));
      const max = Math.max(0, ...copies.map((c) => Number(c.name.slice(input.name.length + 1)) || 1));
      name = `${input.name} ${max + 1}`;
    }
  }
  const key = groupKeyOf({ ...input, name });
  const mate = key ? list.find((c) => groupKeyOf(c) === key) : undefined;
  return withList(e, [...list, { ...input, name, ...(mate ? { initiative: mate.initiative } : {}), maxHp: input.maxHp ?? input.hp, tempHp: input.tempHp ?? 0, id: crypto.randomUUID(), ...(input.legendaryMax ? { legendaryLeft: input.legendaryMax } : {}) }]);
}

export function removeCombatant(e: Encounter, id: string): Encounter {
  const i = e.combatants.findIndex((c) => c.id === id);
  const combatants = e.combatants.filter((c) => c.id !== id);
  let activeId = e.activeId;
  if (activeId === id) {
    const slot = slotOf(e, id);
    const rest = slot?.members.filter((m) => m.id !== id) ?? [];
    activeId = rest.length ? slotLead({ ...slot!, members: rest }).id : combatants[i % (combatants.length || 1)]?.id;
  }
  return { ...e, combatants, activeId };
}

export function setInitiative(e: Encounter, id: string, initiative: number | undefined): Encounter {
  const key = groupKeyOf(e.combatants.find((c) => c.id === id) ?? { kind: "adhoc", name: "" });
  return withList(e, e.combatants.map((c) => (c.id === id || (key && groupKeyOf(c) === key) ? { ...c, initiative } : c)));
}

/** Splits a grouped monster out of its Monster group: it keeps its number but gets its own slot. The turn stays with the rest of the group. */
export function splitFromGroup(e: Encounter, id: string): Encounter {
  const slot = slotOf(e, id);
  if (!slot?.grouped) return e;
  let activeId = e.activeId;
  if (activeId === id) activeId = slotLead({ ...slot, members: slot.members.filter((m) => m.id !== id) }).id;
  return withList({ ...e, activeId }, e.combatants.map((c) => (c.id === id ? { ...c, solo: true } : c)));
}

/** The group a split-out monster would rejoin: the other copies still grouped (not split out). */
const groupMates = (e: Encounter, c: Combatant) => {
  const key = groupKeyOf({ ...c, solo: false });
  return key ? e.combatants.filter((o) => o.id !== c.id && groupKeyOf(o) === key) : [];
};

/** True for a split-out monster whose group still has at least one grouped copy (even a lone one). */
export function canRejoinGroup(e: Encounter, id: string): boolean {
  const c = e.combatants.find((x) => x.id === id);
  return !!c?.solo && groupMates(e, c).length > 0;
}

/** Puts a split-out monster back in its group, taking the group's number (with no group left it only clears the flag). */
export function rejoinGroup(e: Encounter, id: string): Encounter {
  const c = e.combatants.find((x) => x.id === id);
  if (!c?.solo) return e;
  const initiative = groupMates(e, c)[0]?.initiative ?? c.initiative;
  return withList(e, e.combatants.map((x) => {
    if (x.id !== id) return x;
    const { solo: _solo, ...rest } = x;
    return { ...rest, initiative };
  }));
}

/** True when the slot holding `id` can swap with its neighbouring slot: that one has the same rolled initiative. */
export function canMoveTie(e: Encounter, id: string, dir: "up" | "down"): boolean {
  const slots = slotsOf(e);
  const i = slotIndexOf(slots, id);
  const a = slots[i], b = slots[dir === "up" ? i - 1 : i + 1];
  const init = a?.members[0].initiative;
  return !!a && !!b && init !== undefined && init === b.members[0].initiative;
}

/** Manual tie-break: swaps the slot with its neighbouring slot only if that has the same initiative. */
export function moveTie(e: Encounter, id: string, dir: "up" | "down"): Encounter {
  if (!canMoveTie(e, id, dir)) return e;
  const slots = slotsOf(e);
  const i = slotIndexOf(slots, id);
  const j = dir === "up" ? i - 1 : i + 1;
  [slots[i], slots[j]] = [slots[j], slots[i]];
  return { ...e, combatants: slots.flatMap((s) => s.members) };
}

/** Defeated combatants are passed over, unless everyone is defeated (then plain order). A slot is passed over only when all its members are. */
const takesTurn = (e: Encounter) => (s: Slot) => s.members.some((c) => !isDefeated(c)) || e.combatants.every(isDefeated);

export function advanceTurn(e: Encounter): Encounter {
  const slots = slotsOf(e);
  const n = slots.length;
  if (!n) return e;
  const ok = takesTurn(e);
  let i = Math.max(0, slotIndexOf(slots, e.activeId));
  let round = e.round;
  for (let step = 0; step < n; step++) {
    i += 1;
    if (i >= n) { i = 0; round += 1; }
    if (ok(slots[i])) break;
  }
  const next: Encounter = { ...e, started: true, activeId: slotLead(slots[i]).id, round };
  return slots[i].members.reduce((acc, m) => resetLegendary(acc, m.id), next);
}

export function rewindTurn(e: Encounter): Encounter {
  const slots = slotsOf(e);
  const n = slots.length;
  if (!n) return e;
  const ok = takesTurn(e);
  let i = Math.max(0, slotIndexOf(slots, e.activeId));
  let round = e.round;
  for (let step = 0; step < n; step++) {
    if (i > 0) i -= 1;
    else if (round > 1) { i = n - 1; round -= 1; }
    else return e; // nothing earlier in round 1
    if (ok(slots[i])) return { ...e, activeId: slotLead(slots[i]).id, round };
  }
  return e;
}

// --- HP and defeat ---

export const maxHpOf = (c: Pick<Combatant, "hp" | "maxHp">) => c.maxHp ?? c.hp;
export const tempHpOf = (c: Pick<Combatant, "tempHp">) => c.tempHp ?? 0;
/** Bloodied: at half max HP or less, but still standing. */
export const isBloodied = (c: Pick<Combatant, "hp" | "maxHp">) => c.hp > 0 && c.hp * 2 <= maxHpOf(c);
type HpView = Pick<Combatant, "hp" | "maxHp"> & Partial<Pick<Combatant, "kind" | "deathSaves">>;
const atZero = (c: HpView) => maxHpOf(c) > 0 && c.hp <= 0;
const saves = (c: HpView) => c.deathSaves ?? { successes: 0, failures: 0 };
/** Defeated: 0 HP. A party member at 0 HP is only defeated after three failed death saves.
 *  An entry with no HP tracked (max 0) is never defeated. */
export const isDefeated = (c: HpView) => atZero(c) && (c.kind !== "party" || saves(c).failures >= 3);
/** Stable: a party member at 0 HP with three successful death saves. */
export const isStable = (c: HpView) => atZero(c) && c.kind === "party" && saves(c).successes >= 3 && saves(c).failures < 3;
/** Dying: a party member at 0 HP still rolling death saves. */
export const isDying = (c: HpView) => atZero(c) && c.kind === "party" && !isDefeated(c) && !isStable(c);

/** Record one death saving throw for a dying party member (each count stops at 3). */
export function recordDeathSave(e: Encounter, id: string, result: "success" | "failure"): Encounter {
  return mapOne(e, id, (c) => {
    if (!isDying(c)) return c;
    const s = saves(c);
    return { ...c, deathSaves: result === "success" ? { ...s, successes: Math.min(3, s.successes + 1) } : { ...s, failures: Math.min(3, s.failures + 1) } };
  });
}

const mapOne = (e: Encounter, id: string, fn: (c: Combatant) => Combatant): Encounter =>
  ({ ...e, combatants: e.combatants.map((c) => (c.id === id ? fn(c) : c)) });

const whole = (n: number) => (Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0);

/** Damage hits temporary HP first, then HP (floor 0). In "remove" mode a combatant that drops to 0 leaves the Encounter. */
export function applyDamage(e: Encounter, id: string, amount: number): Encounter {
  const dmg = whole(amount);
  const next = mapOne(e, id, (c) => {
    if (dmg > 0 && c.kind === "party" && atZero(c) && !isDefeated(c)) {
      const s = saves(c); // damage at 0 HP costs a death save (and a stable PC starts dying again)
      return { ...c, deathSaves: { successes: isStable(c) ? 0 : s.successes, failures: Math.min(3, s.failures + 1) } };
    }
    const absorbed = Math.min(tempHpOf(c), dmg);
    const dc = c.concentrating && dmg > 0 ? Math.max(concentrationDc(dmg), c.concentrationCheckDc ?? 0) : c.concentrationCheckDc;
    return { ...c, maxHp: maxHpOf(c), tempHp: tempHpOf(c) - absorbed, hp: Math.max(0, c.hp - (dmg - absorbed)), ...(dc ? { concentrationCheckDc: dc } : {}) };
  });
  const c = next.combatants.find((x) => x.id === id);
  if (!c || !isDefeated(c)) return next;
  if (e.defeatMode === "remove") return removeCombatant(next, id);
  // The active lead fell mid-turn: the slot's turn passes to its first member still up.
  if (next.activeId === id) {
    const lead = slotLead(slotOf(next, id)!);
    if (lead.id !== id && !isDefeated(lead)) return { ...next, activeId: lead.id };
  }
  return next;
}

/** Healing raises HP up to max HP and does not touch temporary HP. */
export function applyHealing(e: Encounter, id: string, amount: number): Encounter {
  return mapOne(e, id, ({ deathSaves, ...c }) => {
    const hp = Math.min(maxHpOf(c), c.hp + whole(amount));
    return { ...c, maxHp: maxHpOf(c), hp, ...(hp <= 0 && deathSaves ? { deathSaves } : {}) };
  });
}

/** Temporary HP replaces the current pool (they do not stack). */
export const setTempHp = (e: Encounter, id: string, amount: number): Encounter =>
  mapOne(e, id, (c) => ({ ...c, tempHp: whole(amount) }));

/** Override max HP (rolled hit dice or typed). A full combatant stays full; otherwise HP is clamped to the new max. */
export function setMaxHp(e: Encounter, id: string, max: number): Encounter {
  const m = whole(max);
  return mapOne(e, id, (c) => ({ ...c, maxHp: m, hp: c.hp >= maxHpOf(c) ? m : Math.min(c.hp, m) }));
}

export const setDefeatMode = (e: Encounter, mode: "grey" | "remove"): Encounter => ({ ...e, defeatMode: mode });

// --- Concentration, legendary and lair actions ---

/** Save DC for a concentration check: the higher of 10 or half the damage (rounded down). */
export const concentrationDc = (damage: number) => Math.max(10, Math.floor(damage / 2));

/** Mark a combatant as concentrating (spell name optional). */
export const setConcentration = (e: Encounter, id: string, spell?: string): Encounter =>
  mapOne(e, id, (c) => ({ ...c, concentrating: spell?.trim() ? { spell: spell.trim() } : {} }));

export const clearConcentration = (e: Encounter, id: string): Encounter =>
  mapOne(e, id, ({ concentrating: _a, concentrationCheckDc: _b, ...c }) => c);

/** Dismiss the pending save reminder but keep concentrating. */
export const dismissConcentrationCheck = (e: Encounter, id: string): Encounter =>
  mapOne(e, id, ({ concentrationCheckDc: _x, ...c }) => c);

/** Spend legendary action uses (never below 0). */
export const spendLegendary = (e: Encounter, id: string, uses = 1): Encounter =>
  mapOne(e, id, (c) => (c.legendaryMax ? { ...c, legendaryLeft: Math.max(0, (c.legendaryLeft ?? c.legendaryMax) - whole(uses)) } : c));

/** Legendary uses refill at the start of the creature's own turn. */
const resetLegendary = (e: Encounter, id: string | undefined): Encounter =>
  id ? mapOne(e, id, (c) => (c.legendaryMax ? { ...c, legendaryLeft: c.legendaryMax } : c)) : e;

/** The DM used this lair action in the current round. */
export const markLairUsed = (e: Encounter, id: string): Encounter => mapOne(e, id, (c) => ({ ...c, lairUsedRound: e.round }));
