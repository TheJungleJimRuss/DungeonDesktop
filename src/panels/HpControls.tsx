import { useEffect, useState } from "react";
import { loadMonsters } from "../srd/monsters";
import { CUSTOM_PREFIX, getCustomEntry, monsterFromEntry, useCustomEntries } from "../storage/customEntries";
import { getDb } from "../storage/db";
import { adjustDamage, DAMAGE_TYPES, memberDefenses, type Defenses } from "../combat/damageTypes";
import { requestRoll } from "../dice/roller";
import type { RowMenuItem } from "../ui/RowMenu";
import {
  applyDamage, applyHealing, isBloodied, isDefeated, isDying, isStable, maxHpOf, recordDeathSave, setDefeatMode, setMaxHp, setTempHp, tempHpOf,
  type Combatant, type Encounter,
} from "../combat/rules";

type Update = (fn: (e: Encounter) => Encounter) => void;

/** Hit-dice formula per monster id (SRD and custom), for "Roll HP". */
export function useHpRolls(campaignId: string): Record<string, string> {
  const [rolls, setRolls] = useState<Record<string, string>>({});
  const customs = useCustomEntries(campaignId);
  useEffect(() => {
    let live = true;
    void loadMonsters().then((srd) => {
      const all = [...srd, ...(customs ?? []).filter((e) => e.kind === "monster").map(monsterFromEntry)];
      if (live) setRolls(Object.fromEntries(all.filter((m) => m.hpRoll).map((m) => [m.id, m.hpRoll])));
    });
    return () => { live = false; };
  }, [customs]);
  return rolls;
}

/** Damage defenses of a combatant: monster stat block (SRD or custom) or Party sheet; none for ad-hoc. */
async function defensesOf(c: Combatant): Promise<Defenses> {
  const none: Defenses = { resistances: [], immunities: [], vulnerabilities: [] };
  try {
    if (c.monsterId) {
      const m = c.monsterId.startsWith(CUSTOM_PREFIX)
        ? await getCustomEntry(c.monsterId.slice(CUSTOM_PREFIX.length)).then((e) => (e && e.kind === "monster" ? monsterFromEntry(e) : undefined))
        : (await loadMonsters()).find((x) => x.id === c.monsterId);
      return m ? { resistances: m.resistances, immunities: m.immunities, vulnerabilities: m.vulnerabilities } : none;
    }
    if (c.partyId) {
      const m = (await (await getDb()).get("party", c.partyId)) as Parameters<typeof memberDefenses>[0] | undefined;
      return memberDefenses(m ?? {});
    }
  } catch { /* fall through: no adjustment */ }
  return none;
}

export const rowStateClass = (c: Combatant) =>
  isDefeated(c) ? " defeated" : isDying(c) ? " dying" : isBloodied(c) ? " bloodied" : "";

/** Death save marks: filled for each recorded save, hollow for the rest (●●○). Shape, not colour, carries the count. */
export const savePips = (n: number) => "●".repeat(Math.min(3, n)) + "○".repeat(Math.max(0, 3 - n));

/** HP state class for a bar coloured by state: down at 0 HP, bloodied at half or less, else ok. */
export const hpStateClass = (hp: number, max: number) => (max > 0 && hp <= 0 ? "down" : max > 0 && hp * 2 <= max ? "bloodied" : "ok");

/** An HP bar: jade for the party, rubric for everyone else (both Themes); a tick marks half HP (Bloodied).
 *  `byState` colours it by HP state instead (Player card). Decorative: the HP numbers are always written next to it. */
export function HpBar({ hp, max, party, byState = false }: { hp: number; max: number; party: boolean; byState?: boolean }) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (hp / max) * 100)) : 0;
  return (
    <span className={"hp-bar side-" + (party ? "party" : "monster") + (byState ? " " + hpStateClass(hp, max) : "")} aria-hidden="true">
      <span style={{ width: `${pct}%` }} />
    </span>
  );
}

/** The state word for a collapsed row: Dead / Defeated, Dying (with its death-save marks) or Bloodied. */
export function HpStateText({ c }: { c: Combatant }) {
  if (isDefeated(c)) return <> · {c.kind === "party" ? "Dead" : "Defeated"}</>;
  if (isDying(c)) {
    const s = c.deathSaves ?? { successes: 0, failures: 0 };
    return <> · Dying <span className="save-pips" aria-hidden="true">✓{savePips(s.successes)} ✗{savePips(s.failures)}</span></>;
  }
  if (isBloodied(c)) return <> · Bloodied</>;
  return null;
}

/** Death save tally and buttons for a party member at 0 HP. */
function DeathSaves({ c, update }: { c: Combatant; update: Update }) {
  const s = c.deathSaves ?? { successes: 0, failures: 0 };
  if (isStable(c)) return <span className="hp-flag stable-flag">Stable</span>;
  if (!isDying(c)) return null;
  const record = (r: "success" | "failure") => update((e) => recordDeathSave(e, c.id, r));
  return (
    <span className="death-saves row" role="group" aria-label={`Death saves ${c.name}`}>
      <span className="hp-flag dying-flag">Dying</span>
      <span className="save-tally" aria-label={`Death save successes ${c.name}`}>✓ <span className="save-pips" aria-hidden="true">{savePips(s.successes)}</span><span className="visually-hidden">{s.successes}/3</span></span>
      <span className="save-tally" aria-label={`Death save failures ${c.name}`}>✗ <span className="save-pips" aria-hidden="true">{savePips(s.failures)}</span><span className="visually-hidden">{s.failures}/3</span></span>
      <button className="text-action" aria-label={`Death save success ${c.name}`} onClick={() => record("success")}>Success</button>
      <button className="text-action" aria-label={`Death save failure ${c.name}`} onClick={() => record("failure")}>Failure</button>
    </span>
  );
}

export function DefeatModeToggle({ enc, update }: { enc: Encounter; update: Update }) {
  return (
    <label className="row">
      <input type="checkbox" checked={enc.defeatMode === "remove"}
        onChange={(e) => update((x) => setDefeatMode(x, e.target.checked ? "remove" : "grey"))} />
      Remove defeated combatants
    </label>
  );
}

function MaxHpInput({ c, onCommit }: { c: Combatant; onCommit: (n: number) => void }) {
  const [draft, setDraft] = useState(String(maxHpOf(c)));
  useEffect(() => setDraft(String(maxHpOf(c))), [c]);
  const commit = () => {
    const n = Number(draft);
    if (draft.trim() !== "" && Number.isFinite(n) && n !== maxHpOf(c)) onCommit(n);
  };
  return (
    <input className="init-input" type="number" min={0} aria-label={`Max HP ${c.name}`} value={draft}
      onChange={(e) => setDraft(e.target.value)} onBlur={commit}
      onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); commit(); } }} />
  );
}

/** The typed HP amount of one combatant. The tracker holds it above HpControls so its Row menu's Temp HP can use it. */
export interface AmountDraft { amount: string; setAmount: (v: string) => void; typed: number; valid: boolean }
export function useAmountDraft(): AmountDraft {
  const [amount, setAmount] = useState("");
  const typed = Number(amount);
  return { amount, setAmount, typed, valid: amount.trim() !== "" && Number.isFinite(typed) && typed > 0 };
}

/** Temp HP (from the typed amount) and Roll HP (when the monster has a hit-dice formula), as Row menu items. */
export function hpMenuItems(c: Combatant, update: Update, draft: AmountDraft, hpRoll?: string): RowMenuItem[] {
  const items: RowMenuItem[] = [{
    label: "Temp HP", disabled: !draft.valid,
    onSelect: () => { if (draft.valid) { update((e) => setTempHp(e, c.id, draft.typed)); draft.setAmount(""); } },
  }];
  if (hpRoll) items.push({ label: "Roll HP", onSelect: () => {
    const r = requestRoll(hpRoll);
    if (r.ok) update((e) => setMaxHp(e, c.id, Math.max(1, r.total)));
  } });
  return items;
}

/** HP readout and quick damage / healing entry for one combatant. Temp HP and Roll HP live in the row's Row menu
 *  (hpMenuItems), which shares the typed amount through `draft`. */
export function HpControls({ c, update, draft }: { c: Combatant; update: Update; draft: AmountDraft }) {
  const { amount, setAmount, typed, valid } = draft;
  const [dmgType, setDmgType] = useState("");
  const [note, setNote] = useState("");
  const apply = (fn: (e: Encounter, id: string, n: number) => Encounter, n: number) => update((e) => fn(e, c.id, n));
  const entered = (fn: typeof applyDamage) => { if (valid) { apply(fn, typed); setAmount(""); setNote(""); } };
  const dealDamage = async () => {
    if (!valid) return;
    const type = dmgType, n = typed;
    setAmount(""); setDmgType(""); setNote("");
    if (!type) { apply(applyDamage, n); return; }
    const r = adjustDamage(n, type, await defensesOf(c));
    setNote(r.reason ?? "");
    if (r.amount > 0) apply(applyDamage, r.amount);
  };
  const nudge = (d: number) => setAmount(String(Math.max(0, (Number.isFinite(typed) ? typed : 0) + d)));
  const temp = tempHpOf(c);
  return (
    <span className="hp-controls row">
      <span className="hp" aria-label={`HP ${c.name}`}>
        HP {c.hp}/{maxHpOf(c)}{temp > 0 && ` (+${temp} temp)`}
      </span>
      {isDefeated(c) && <span className="hp-flag defeated-flag">{c.kind === "party" ? "Dead" : "Defeated"}</span>}
      <DeathSaves c={c} update={update} />
      {isBloodied(c) && <span className="hp-flag bloodied-flag">Bloodied</span>}
      <input id={`amt-${c.id}`} className="init-input" type="number" min={1} placeholder="Amt" aria-label={`Amount ${c.name}`} value={amount}
        onChange={(e) => setAmount(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void dealDamage(); } }} />
      <button type="button" className="text-action glyph" aria-label={`Amount minus 5 ${c.name}`} onClick={() => nudge(-5)}>−5</button>
      <button type="button" className="text-action glyph" aria-label={`Amount plus 5 ${c.name}`} onClick={() => nudge(5)}>+5</button>
      <select className="init-input" aria-label={`Damage type ${c.name}`} value={dmgType} onChange={(e) => setDmgType(e.target.value)}>
        <option value="">—</option>
        {DAMAGE_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
      </select>
      <button className="text-action" disabled={!valid} onClick={() => void dealDamage()} aria-label={`Damage ${c.name}`}>Damage</button>
      <span className="muted" aria-hidden="true">·</span>
      <button className="text-action" disabled={!valid} onClick={() => entered(applyHealing)} aria-label={`Heal ${c.name}`}>Heal</button>
      <label className="muted">Max <MaxHpInput c={c} onCommit={(n) => apply(setMaxHp, n)} /></label>
      {note && <span className="muted" role="status">{note}</span>}
    </span>
  );
}
