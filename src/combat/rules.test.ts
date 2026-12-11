import { abilityMod, addCombatant, advanceTurn, applyDamage, applyHealing, isBloodied, isDefeated, maxHpOf, newEncounter, rewindTurn, setDefeatMode, setInitiative, setMaxHp, setTempHp, moveTie, canMoveTie, type Encounter } from "./rules";

const mk = (): Encounter => newEncounter("c1");

describe("abilityMod", () => {
  it("uses floor((score-10)/2)", () => {
    expect([1, 8, 9, 10, 11, 14, 15, 20, 30].map(abilityMod)).toEqual([-5, -1, -1, 0, 0, 2, 2, 5, 10]);
  });
});

describe("addCombatant", () => {
  it("auto-numbers copies of one monster, even the first once a second arrives", () => {
    let e = mk();
    e = addCombatant(e, { kind: "monster", name: "Goblin", hp: 7, dexMod: 2 });
    expect(e.combatants.map((c) => c.name)).toEqual(["Goblin"]);
    e = addCombatant(e, { kind: "monster", name: "Goblin", hp: 7, dexMod: 2 });
    expect(e.combatants.map((c) => c.name)).toEqual(["Goblin 1", "Goblin 2"]);
    e = addCombatant(e, { kind: "monster", name: "Goblin", hp: 7, dexMod: 2 });
    expect(e.combatants.map((c) => c.name)).toEqual(["Goblin 1", "Goblin 2", "Goblin 3"]);
    e = addCombatant(e, { kind: "monster", name: "Owlbear", hp: 59, dexMod: 1 });
    expect(e.combatants[3].name).toBe("Owlbear");
  });
});

describe("initiative order", () => {
  const three = () => {
    let e = mk();
    for (const n of ["A", "B", "C"]) e = addCombatant(e, { kind: "adhoc", name: n, hp: 5, dexMod: 0 });
    return e;
  };
  it("sorts by initiative descending, unrolled last, ties keep their order", () => {
    let e = three();
    const [a, b, c] = e.combatants.map((x) => x.id);
    e = setInitiative(e, a, 10);
    e = setInitiative(e, c, 15);
    expect(e.combatants.map((x) => x.name)).toEqual(["C", "A", "B"]);
    e = setInitiative(e, b, 10);
    expect(e.combatants.map((x) => x.name)).toEqual(["C", "A", "B"]);
  });
  it("tie-break moves a combatant past an equal one only", () => {
    let e = three();
    const [a, b, c] = e.combatants.map((x) => x.id);
    e = setInitiative(setInitiative(setInitiative(e, a, 10), b, 10), c, 5);
    e = moveTie(e, b, "up");
    expect(e.combatants.map((x) => x.name)).toEqual(["B", "A", "C"]);
    expect(moveTie(e, c, "up").combatants.map((x) => x.name)).toEqual(["B", "A", "C"]);
    expect(moveTie(e, b, "up").combatants.map((x) => x.name)).toEqual(["B", "A", "C"]);
  });
});

describe("turns", () => {
  const ready = () => {
    let e = mk();
    for (const [n, i] of [["A", 20], ["B", 10], ["C", 5]] as const) {
      e = addCombatant(e, { kind: "adhoc", name: n, hp: 5, dexMod: 0 });
      e = setInitiative(e, e.combatants.find((c) => c.name === n)!.id, i);
    }
    return e;
  };
  it("starts on the first combatant in round 1 and advances through rounds", () => {
    let e = ready();
    expect(e.round).toBe(1);
    expect(e.combatants.find((c) => c.id === e.activeId)?.name).toBe("A");
    e = advanceTurn(advanceTurn(e));
    expect(e.combatants.find((c) => c.id === e.activeId)?.name).toBe("C");
    e = advanceTurn(e);
    expect([e.round, e.combatants.find((c) => c.id === e.activeId)?.name]).toEqual([2, "A"]);
  });
  it("rewinds, stopping at the very start", () => {
    let e = advanceTurn(advanceTurn(advanceTurn(ready())));
    e = rewindTurn(e);
    expect([e.round, e.combatants.find((c) => c.id === e.activeId)?.name]).toEqual([1, "C"]);
    e = rewindTurn(rewindTurn(rewindTurn(e)));
    expect([e.round, e.combatants.find((c) => c.id === e.activeId)?.name]).toEqual([1, "A"]);
  });
  it("keeps the active combatant when the order changes", () => {
    let e = advanceTurn(ready());
    const b = e.activeId;
    e = setInitiative(e, e.combatants[2].id, 30);
    expect(e.activeId).toBe(b);
  });
});

describe("active combatant before turns start", () => {
  it("follows the top of the order until the DM advances", () => {
    let e = mk();
    e = addCombatant(e, { kind: "adhoc", name: "Slow", hp: 1, dexMod: 0 });
    e = setInitiative(e, e.combatants[0].id, 3);
    e = addCombatant(e, { kind: "adhoc", name: "Fast", hp: 1, dexMod: 0 });
    e = setInitiative(e, e.combatants[1].id, 18);
    expect(e.combatants.find((c) => c.id === e.activeId)?.name).toBe("Fast");
  });
});

describe("HP rules", () => {
  const one = (hp = 10) => addCombatant(mk(), { kind: "adhoc", name: "A", hp, dexMod: 0 });
  const get = (e: Encounter) => e.combatants[0];

  it("starts at full HP with no temporary HP", () => {
    expect(get(one())).toMatchObject({ hp: 10, maxHp: 10, tempHp: 0 });
  });
  it("damage is absorbed by temporary HP first, then HP, never below 0", () => {
    let e = setTempHp(one(), get(one()).id, 0);
    const id = get(e).id;
    e = setTempHp(e, id, 4);
    e = applyDamage(e, id, 3);
    expect(get(e)).toMatchObject({ hp: 10, tempHp: 1 });
    e = applyDamage(e, id, 4);
    expect(get(e)).toMatchObject({ hp: 7, tempHp: 0 });
    e = applyDamage(e, id, 99);
    expect(get(e).hp).toBe(0);
  });
  it("healing never exceeds max HP and leaves temporary HP alone", () => {
    let e = one();
    const id = get(e).id;
    e = applyDamage(e, id, 6);
    e = setTempHp(e, id, 3);
    e = applyHealing(e, id, 100);
    expect(get(e)).toMatchObject({ hp: 10, tempHp: 3 });
  });
  it("temporary HP replaces rather than stacks, and is never negative", () => {
    let e = one();
    const id = get(e).id;
    e = setTempHp(e, id, 5);
    e = setTempHp(e, id, 8);
    expect(get(e).tempHp).toBe(8);
    expect(get(setTempHp(e, id, -2)).tempHp).toBe(0);
  });
  it("bloodied at half HP or less, defeated at 0", () => {
    const c = (hp: number, maxHp: number) => ({ ...get(one()), hp, maxHp });
    expect(isBloodied(c(6, 10))).toBe(false);
    expect(isBloodied(c(5, 10))).toBe(true);
    expect(isBloodied(c(0, 10))).toBe(false);
    expect(isDefeated(c(0, 10))).toBe(true);
    expect(isDefeated(c(1, 10))).toBe(false);
    expect(isDefeated(c(0, 0))).toBe(false); // ad-hoc entry with no HP tracked
  });
  it("max HP override keeps a full combatant full and clamps a hurt one", () => {
    let e = one();
    const id = get(e).id;
    expect(get(setMaxHp(e, id, 20))).toMatchObject({ hp: 20, maxHp: 20 });
    e = applyDamage(e, id, 4);
    expect(get(setMaxHp(e, id, 20))).toMatchObject({ hp: 6, maxHp: 20 });
    expect(get(setMaxHp(e, id, 3))).toMatchObject({ hp: 3, maxHp: 3 });
  });
  it("defeat mode 'remove' drops a combatant that reaches 0, 'grey' keeps it", () => {
    let e = addCombatant(one(), { kind: "adhoc", name: "B", hp: 5, dexMod: 0 });
    const [a] = e.combatants;
    expect(applyDamage(e, a.id, 10).combatants).toHaveLength(2);
    e = setDefeatMode(e, "remove");
    expect(applyDamage(e, a.id, 10).combatants.map((c) => c.name)).toEqual(["B"]);
  });
  it("reads legacy records that only have hp", () => {
    const legacy = { id: "x", kind: "adhoc", name: "Old", hp: 9, dexMod: 0 } as const;
    expect(maxHpOf(legacy)).toBe(9);
    expect(isBloodied(legacy)).toBe(false);
    expect(isDefeated(legacy)).toBe(false);
  });
});

import { clearConcentration, dismissConcentrationCheck, setConcentration, concentrationDc, spendLegendary, markLairUsed, removeCombatant } from "./rules";

describe("concentration", () => {
  const withOne = (hp = 40) => {
    const e = addCombatant(mk(), { kind: "adhoc", name: "Mage", hp, dexMod: 0 });
    return { e, id: e.combatants[0].id };
  };
  it("concentrationDc is the higher of 10 or half the damage (rounded down)", () => {
    expect([1, 10, 20, 21, 22, 45].map(concentrationDc)).toEqual([10, 10, 10, 10, 11, 22]);
  });
  it("marks with an optional spell and clears", () => {
    let { e, id } = withOne();
    e = setConcentration(e, id, "Bless");
    expect(e.combatants[0].concentrating).toEqual({ spell: "Bless" });
    e = setConcentration(e, id);
    expect(e.combatants[0].concentrating).toEqual({});
    e = clearConcentration(e, id);
    expect(e.combatants[0].concentrating).toBeUndefined();
    expect(e.combatants[0].concentrationCheckDc).toBeUndefined();
  });
  it("damage to a concentrating combatant sets a check DC; the largest of several hits stands; dismissable", () => {
    let { e, id } = withOne();
    e = setConcentration(e, id, "Bless");
    e = applyDamage(e, id, 30);
    expect(e.combatants[0].concentrationCheckDc).toBe(15);
    e = applyDamage(e, id, 4);
    expect(e.combatants[0].concentrationCheckDc).toBe(15);
    e = dismissConcentrationCheck(e, id);
    expect(e.combatants[0].concentrationCheckDc).toBeUndefined();
    expect(e.combatants[0].concentrating).toEqual({ spell: "Bless" });
  });
  it("no reminder without concentration or without damage", () => {
    let { e, id } = withOne();
    expect(applyDamage(e, id, 8).combatants[0].concentrationCheckDc).toBeUndefined();
    e = setConcentration(e, id);
    expect(applyDamage(e, id, 0).combatants[0].concentrationCheckDc).toBeUndefined();
  });
});

describe("legendary actions", () => {
  const dragon = () => {
    let e = addCombatant(mk(), { kind: "monster", name: "Wyrm", hp: 100, dexMod: 0, legendaryMax: 3 });
    e = addCombatant(e, { kind: "adhoc", name: "Hero", hp: 10, dexMod: 0 });
    const [w, h] = [e.combatants[0].id, e.combatants[1].id];
    return { e: setInitiative(setInitiative(e, w, 5), h, 15), w, h };
  };
  it("starts full, spends, never below 0, and resets at the start of its own turn", () => {
    let { e, w } = dragon();
    expect(e.combatants.find((c) => c.id === w)!.legendaryLeft).toBe(3);
    e = spendLegendary(e, w, 2);
    expect(e.combatants.find((c) => c.id === w)!.legendaryLeft).toBe(1);
    e = spendLegendary(e, w, 5);
    expect(e.combatants.find((c) => c.id === w)!.legendaryLeft).toBe(0);
    e = advanceTurn(e); // Hero -> Wyrm: its turn starts
    expect(e.activeId).toBe(w);
    expect(e.combatants.find((c) => c.id === w)!.legendaryLeft).toBe(3);
  });
});

describe("lair actions", () => {
  it("adds one initiative-20 entry per source monster, usable and dismissable", () => {
    let e = addCombatant(mk(), { kind: "lair", name: "Lair: Wyrm", hp: 0, dexMod: 0, monsterId: "w", initiative: 20 });
    e = addCombatant(e, { kind: "lair", name: "Lair: Wyrm", hp: 0, dexMod: 0, monsterId: "w", initiative: 20 });
    e = addCombatant(e, { kind: "adhoc", name: "Hero", hp: 10, dexMod: 0, initiative: 25 });
    expect(e.combatants.map((c) => c.name)).toEqual(["Hero", "Lair: Wyrm"]);
    const id = e.combatants[1].id;
    expect(markLairUsed(e, id).combatants[1].lairUsedRound).toBe(1);
    expect(removeCombatant(e, id).combatants).toHaveLength(1);
  });
});

import { isDying, isStable, recordDeathSave } from "./rules";

describe("dying player characters", () => {
  const party = () => {
    let e = addCombatant(mk(), { kind: "party", name: "Brakka", hp: 10, dexMod: 0, initiative: 15 });
    e = addCombatant(e, { kind: "monster", name: "Goblin", hp: 7, dexMod: 2, initiative: 10 });
    return { e, pc: e.combatants[0].id, gob: e.combatants[1].id };
  };
  const pcOf = (e: Encounter) => e.combatants.find((c) => c.kind === "party")!;

  it("a PC at 0 HP is dying, not defeated", () => {
    const { e, pc } = party();
    const down = pcOf(applyDamage(e, pc, 20));
    expect(isDying(down)).toBe(true);
    expect(isDefeated(down)).toBe(false);
  });
  it("'remove' defeat mode never removes a dying PC", () => {
    const { e, pc } = party();
    const next = applyDamage(setDefeatMode(e, "remove"), pc, 20);
    expect(next.combatants.map((c) => c.name)).toContain("Brakka");
  });
  it("three successes make the PC stable; three failures kill them", () => {
    let { e, pc } = party();
    e = applyDamage(e, pc, 20);
    e = recordDeathSave(e, pc, "success");
    e = recordDeathSave(e, pc, "success");
    expect(isStable(pcOf(e))).toBe(false);
    e = recordDeathSave(e, pc, "success");
    expect(isStable(pcOf(e))).toBe(true);
    expect(isDying(pcOf(e))).toBe(false);

    let d = party().e; const id = d.combatants[0].id;
    d = applyDamage(d, id, 20);
    for (let i = 0; i < 3; i++) d = recordDeathSave(d, id, "failure");
    expect(isDefeated(pcOf(d))).toBe(true);
    expect(isDying(pcOf(d))).toBe(false);
  });
  it("damage while at 0 HP adds a failure; healing clears the saves", () => {
    let { e, pc } = party();
    e = applyDamage(e, pc, 20);
    e = applyDamage(e, pc, 3);
    expect(pcOf(e).deathSaves).toEqual({ successes: 0, failures: 1 });
    e = applyHealing(e, pc, 4);
    expect(pcOf(e).hp).toBe(4);
    expect(pcOf(e).deathSaves).toBeUndefined();
  });
  it("death saves do nothing to a PC with HP left", () => {
    const { e, pc } = party();
    expect(pcOf(recordDeathSave(e, pc, "failure")).deathSaves).toBeUndefined();
  });
});

describe("turn order skips the defeated", () => {
  const three = () => {
    let e = mk();
    e = addCombatant(e, { kind: "monster", name: "A", hp: 5, dexMod: 0, initiative: 20 });
    e = addCombatant(e, { kind: "monster", name: "B", hp: 5, dexMod: 0, initiative: 15 });
    e = addCombatant(e, { kind: "party", name: "C", hp: 5, dexMod: 0, initiative: 10 });
    return e;
  };
  const active = (e: Encounter) => e.combatants.find((c) => c.id === e.activeId)!.name;
  const id = (e: Encounter, n: string) => e.combatants.find((c) => c.name === n)!.id;

  it("Next turn passes over a defeated monster but stops on a dying PC", () => {
    let e = three();
    e = applyDamage(e, id(e, "B"), 10);
    e = applyDamage(e, id(e, "C"), 10); // dying, still takes a turn for death saves
    e = advanceTurn(e);
    expect(active(e)).toBe("C");
    e = advanceTurn(e);
    expect([active(e), e.round]).toEqual(["A", 2]);
  });
  it("wraps into a new round when the last ones are defeated", () => {
    let e = three();
    e = applyDamage(e, id(e, "B"), 10);
    e = advanceTurn(e); // A -> C
    e = applyDamage(e, id(e, "A"), 10);
    e = advanceTurn(e); // C -> (A, B defeated) -> C, next round
    expect([active(e), e.round]).toEqual(["C", 2]);
  });
  it("Previous turn also skips the defeated", () => {
    let e = three();
    e = advanceTurn(advanceTurn(e)); // C, round 1
    e = applyDamage(e, id(e, "B"), 10);
    e = rewindTurn(e);
    expect(active(e)).toBe("A");
  });
  it("falls back to plain order when everyone is defeated", () => {
    let e = three();
    for (const n of ["A", "B"]) e = applyDamage(e, id(e, n), 10);
    const c = id(e, "C");
    e = applyDamage(e, c, 10);
    for (let i = 0; i < 3; i++) e = recordDeathSave(e, c, "failure");
    expect(active(advanceTurn(e))).toBe("B");
  });
});

import { activeSlot, groupKeyOf, isInActiveSlot, slotsOf, spendLegendary as spendLeg } from "./rules";
import { addCondition } from "./conditions";
import { advanceTurnWithConditions } from "./conditions";

describe("monster groups", () => {
  const gob = { kind: "monster", name: "Goblin", hp: 7, dexMod: 2, monsterId: "goblin" } as const;
  const names = (e: Encounter) => e.combatants.map((c) => c.name);
  const id = (e: Encounter, n: string) => e.combatants.find((c) => c.name === n)!.id;
  const active = (e: Encounter) => e.combatants.find((c) => c.id === e.activeId)!.name;
  const pack = () => {
    let e = mk();
    e = addCombatant(e, gob);
    e = addCombatant(e, gob);
    e = addCombatant(e, { kind: "party", name: "Ana", hp: 9, dexMod: 0, initiative: 10 });
    return e;
  };

  it("groups copies of a monster by id; party, adhoc, lair, other monsters and solo never group", () => {
    const e = addCombatant(pack(), { kind: "monster", name: "Goblin Boss", hp: 21, dexMod: 1, monsterId: "goblin-boss" });
    expect(slotsOf(e).map((s) => s.members.map((m) => m.name))).toEqual([["Ana"], ["Goblin 1", "Goblin 2"], ["Goblin Boss"]]);
    expect(slotsOf(e)[1].grouped).toBe(true);
    expect(slotsOf(e)[2].grouped).toBe(false);
    expect(groupKeyOf({ kind: "party", name: "Ana", solo: undefined })).toBeUndefined();
    expect(groupKeyOf({ kind: "adhoc", name: "Rat 1" })).toBeUndefined();
    expect(groupKeyOf({ kind: "monster", name: "Goblin 1", monsterId: "goblin", solo: true })).toBeUndefined();
    const solo = { ...e, combatants: e.combatants.map((c) => (c.name === "Goblin 2" ? { ...c, solo: true } : c)) };
    expect(slotsOf(solo).filter((s) => s.grouped)).toHaveLength(0);
  });
  it("groups by base name when there is no monster id", () => {
    let e = mk();
    for (let i = 0; i < 2; i++) e = addCombatant(e, { kind: "monster", name: "Rat", hp: 2, dexMod: 0 });
    expect(slotsOf(e)).toHaveLength(1);
  });
  it("setting one member's initiative sets the group, and a new copy joins the number", () => {
    let e = pack();
    e = setInitiative(e, id(e, "Goblin 1"), 15);
    expect(e.combatants.filter((c) => c.name.startsWith("Goblin")).map((c) => c.initiative)).toEqual([15, 15]);
    e = addCombatant(e, gob);
    expect(e.combatants.filter((c) => c.name.startsWith("Goblin")).map((c) => c.initiative)).toEqual([15, 15, 15]);
    expect(e.combatants.find((c) => c.name === "Ana")!.initiative).toBe(10);
  });
  it("a new copy of an unrolled group stays unrolled", () => {
    const e = addCombatant(pack(), gob);
    expect(e.combatants.filter((c) => c.name.startsWith("Goblin")).every((c) => c.initiative === undefined)).toBe(true);
  });
  it("keeps members adjacent when sorting", () => {
    let e = pack();
    e = setInitiative(e, id(e, "Goblin 2"), 12);
    e = addCombatant(e, { kind: "party", name: "Bo", hp: 9, dexMod: 0, initiative: 12 });
    expect(names(e)).toEqual(["Goblin 1", "Goblin 2", "Bo", "Ana"]);
  });
  it("old records with unequal numbers use the first member's number", () => {
    const e = { ...pack(), combatants: pack().combatants.map((c) => (c.name === "Goblin 1" ? { ...c, initiative: 5 } : c.name === "Goblin 2" ? { ...c, initiative: 18 } : c)), started: true };
    const g = slotsOf(e)[1];
    expect(g.members[0].initiative).toBe(5);
    expect(names(setInitiative(e, e.combatants[2].id, 10))).toEqual(["Ana", "Goblin 1", "Goblin 2"]);
  });
  it("Next turn passes the group in one step; the whole group is active", () => {
    let e = pack();
    e = setInitiative(e, id(e, "Goblin 1"), 15);
    expect(active(e)).toBe("Goblin 1");
    expect(isInActiveSlot(e, id(e, "Goblin 2"))).toBe(true);
    expect(isInActiveSlot(e, id(e, "Ana"))).toBe(false);
    e = advanceTurn(e);
    expect([active(e), e.round]).toEqual(["Ana", 1]);
    expect(activeSlot(e)!.members).toHaveLength(1);
    e = advanceTurn(e);
    expect([active(e), e.round]).toEqual(["Goblin 1", 2]);
    e = rewindTurn(e);
    expect([active(e), e.round]).toEqual(["Ana", 1]);
    e = rewindTurn(e);
    expect(active(e)).toBe("Goblin 1");
  });
  it("skips a group whose members are all defeated, and points at the first member still up", () => {
    let e = pack();
    e = setInitiative(e, id(e, "Goblin 1"), 15);
    e = applyDamage(e, id(e, "Goblin 1"), 99);
    e = advanceTurn(advanceTurn(e)); // Ana, then back round 2 to the group (Goblin 2 is up)
    expect([active(e), e.round]).toEqual(["Goblin 2", 2]);
    e = applyDamage(e, id(e, "Goblin 2"), 99);
    e = advanceTurn(e);
    expect([active(e), e.round]).toEqual(["Ana", 2]);
    e = advanceTurn(e);
    expect([active(e), e.round]).toEqual(["Ana", 3]);
  });
  it("removing the active lead hands the turn to the rest of its group", () => {
    let e = pack();
    e = setInitiative(e, id(e, "Goblin 1"), 15);
    e = advanceTurn(advanceTurn(e)); // round 2, group
    e = removeCombatant(e, id(e, "Goblin 1"));
    expect(active(e)).toBe("Goblin 2");
  });
  it("tie-break moves a whole group as one slot", () => {
    let e = pack();
    e = setInitiative(e, id(e, "Goblin 1"), 10);
    expect(names(e)).toEqual(["Ana", "Goblin 1", "Goblin 2"]);
    e = moveTie(e, id(e, "Goblin 2"), "up");
    expect(names(e)).toEqual(["Goblin 1", "Goblin 2", "Ana"]);
    expect(names(moveTie(e, id(e, "Goblin 1"), "up"))).toEqual(["Goblin 1", "Goblin 2", "Ana"]);
  });
  it("refills legendary uses and counts conditions down for every member of the slot", () => {
    let e = mk();
    const boss = { kind: "monster", name: "Dragon", hp: 9, dexMod: 0, monsterId: "dragon", legendaryMax: 3, initiative: 5 } as const;
    e = addCombatant(e, boss);
    e = addCombatant(e, boss);
    e = addCombatant(e, { kind: "party", name: "Ana", hp: 9, dexMod: 0, initiative: 10 });
    for (const n of ["Dragon 1", "Dragon 2"]) {
      e = spendLeg(e, id(e, n), 2);
      e = addCondition(e, id(e, n), { id: "prone", rounds: 1, timing: "start" });
      e = addCondition(e, id(e, n), { id: "stunned", rounds: 1, timing: "end" });
    }
    e = advanceTurnWithConditions(e); // Ana -> Dragons: start conditions end on both
    expect(e.combatants.filter((c) => c.name.startsWith("Dragon")).map((c) => [c.legendaryLeft, c.conditions!.map((x) => x.id)])).toEqual([[3, ["stunned"]], [3, ["stunned"]]]);
    expect(e.notices).toHaveLength(2);
    e = advanceTurnWithConditions(e); // Dragons end their turn: stunned ends on both
    expect(e.combatants.filter((c) => c.name.startsWith("Dragon")).every((c) => c.conditions!.length === 0)).toBe(true);
  });
});

import { canRejoinGroup, rejoinGroup, splitFromGroup } from "./rules";

describe("splitting out of a monster group", () => {
  const gob = { kind: "monster", name: "Goblin", hp: 7, dexMod: 2, monsterId: "goblin" } as const;
  const id = (e: Encounter, n: string) => e.combatants.find((c) => c.name === n)!.id;
  const active = (e: Encounter) => e.combatants.find((c) => c.id === e.activeId)!.name;
  const trio = () => {
    let e = mk();
    for (let i = 0; i < 3; i++) e = addCombatant(e, gob);
    e = addCombatant(e, { kind: "party", name: "Ana", hp: 9, dexMod: 0, initiative: 10 });
    return setInitiative(e, id(e, "Goblin 1"), 15);
  };
  const shape = (e: Encounter) => slotsOf(e).map((s) => s.members.map((m) => m.name));

  it("a split member keeps its number, becomes its own slot and can change it alone", () => {
    let e = trio();
    e = splitFromGroup(e, id(e, "Goblin 2"));
    expect(shape(e)).toEqual([["Goblin 1", "Goblin 3"], ["Goblin 2"], ["Ana"]]);
    expect(e.combatants.find((c) => c.name === "Goblin 2")).toMatchObject({ solo: true, initiative: 15 });
    const g2 = id(e, "Goblin 2");
    e = setInitiative(e, g2, 5);
    expect(shape(e)).toEqual([["Goblin 1", "Goblin 3"], ["Ana"], ["Goblin 2"]]);
    expect(e.combatants.filter((c) => c.name !== "Goblin 2" && c.name !== "Ana").map((c) => c.initiative)).toEqual([15, 15]);
  });
  it("splitting the active lead leaves the turn with the rest of the group", () => {
    let e: Encounter = { ...trio(), started: true };
    expect(active(e)).toBe("Goblin 1");
    e = splitFromGroup(e, id(e, "Goblin 1"));
    expect(active(e)).toBe("Goblin 2");
    expect(shape(e)).toEqual([["Goblin 1"], ["Goblin 2", "Goblin 3"], ["Ana"]]);
  });
  it("splitting a member of a group of two leaves two ordinary slots", () => {
    let e = addCombatant(addCombatant(mk(), gob), gob);
    e = splitFromGroup(e, id(e, "Goblin 1"));
    expect(slotsOf(e).every((s) => !s.grouped)).toBe(true);
  });
  it("rejoin takes the group's number and clears solo", () => {
    let e = trio();
    e = splitFromGroup(e, id(e, "Goblin 2"));
    e = setInitiative(e, id(e, "Goblin 2"), 5);
    expect(canRejoinGroup(e, id(e, "Goblin 2"))).toBe(true);
    e = rejoinGroup(e, id(e, "Goblin 2"));
    expect(e.combatants.find((c) => c.name === "Goblin 2")!.solo).toBeUndefined();
    expect(shape(e)).toEqual([["Goblin 1", "Goblin 2", "Goblin 3"], ["Ana"]]); // members list in number order
    expect(e.combatants.filter((c) => c.name.startsWith("Goblin")).map((c) => c.initiative)).toEqual([15, 15, 15]);
  });
  it("rejoin is offered while one other copy is grouped, and not when none is", () => {
    let e = addCombatant(addCombatant(mk(), gob), gob);
    e = splitFromGroup(e, id(e, "Goblin 1"));
    expect(canRejoinGroup(e, id(e, "Goblin 1"))).toBe(true);
    expect(canRejoinGroup(e, id(e, "Goblin 2"))).toBe(false); // not solo
    e = removeCombatant(e, id(e, "Goblin 2"));
    expect(canRejoinGroup(e, id(e, "Goblin 1"))).toBe(false);
    expect(rejoinGroup(e, id(e, "Goblin 1")).combatants[0].solo).toBeUndefined();
  });
  it("splitting a non-grouped combatant does nothing", () => {
    const e = trio();
    expect(splitFromGroup(e, id(e, "Ana"))).toBe(e);
  });
  it("removal down to one member makes an ordinary slot", () => {
    let e = trio();
    e = removeCombatant(removeCombatant(e, id(e, "Goblin 2")), id(e, "Goblin 3"));
    expect(slotsOf(e).every((s) => !s.grouped)).toBe(true);
  });
  it("remove at 0 HP drops a member from its group", () => {
    let e = setDefeatMode(trio(), "remove");
    e = applyDamage(e, id(e, "Goblin 2"), 99);
    expect(shape(e)).toEqual([["Goblin 1", "Goblin 3"], ["Ana"]]);
  });
  it("Move up and down move a tied group as one slot past a split-out copy", () => {
    let e = trio();
    e = splitFromGroup(e, id(e, "Goblin 3"));
    expect(shape(e)).toEqual([["Goblin 1", "Goblin 2"], ["Goblin 3"], ["Ana"]]);
    e = moveTie(e, id(e, "Goblin 2"), "down");
    expect(shape(e)).toEqual([["Goblin 3"], ["Goblin 1", "Goblin 2"], ["Ana"]]);
  });
});

describe("canMoveTie and a fallen active lead", () => {
  it("canMoveTie is true only toward a neighbour with the same rolled initiative", () => {
    let e = mk();
    for (const n of ["A", "B", "C"]) e = addCombatant(e, { kind: "adhoc", name: n, hp: 5, dexMod: 0 });
    const [a, b, c] = e.combatants.map((x) => x.id);
    e = setInitiative(setInitiative(setInitiative(e, a, 10), b, 10), c, 5);
    expect(canMoveTie(e, b, "up")).toBe(true);
    expect(canMoveTie(e, a, "up")).toBe(false);
    expect(canMoveTie(e, b, "down")).toBe(false);
    expect(canMoveTie(e, c, "up")).toBe(false);
    expect(canMoveTie(e, "nope", "up")).toBe(false);
  });
  it("damage that defeats the active lead moves the turn to the next member of its group", () => {
    let e = mk();
    e = addCombatant(e, { kind: "monster", name: "Goblin", hp: 7, dexMod: 2, monsterId: "goblin" });
    e = addCombatant(e, { kind: "monster", name: "Goblin", hp: 7, dexMod: 2, monsterId: "goblin" });
    const [g1, g2] = e.combatants.map((x) => x.id);
    expect(e.activeId).toBe(g1);
    e = applyDamage(e, g1, 99);
    expect(e.activeId).toBe(g2);
    // A lone defeated active stays put, and a defeated non-active member changes nothing.
    expect(applyDamage(e, g2, 99).activeId).toBe(g2);
  });
});
