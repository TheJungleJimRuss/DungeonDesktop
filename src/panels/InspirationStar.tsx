import { updatePartyMember, type PartyMember } from "../storage/party";

/** The bare ★ that toggles a party member's Inspiration: filled when they have it, hollow when not (shape, not colour
 *  alone). `word` adds the visible word "Inspiration" (the Player card); the accessible name is the same either way. */
export function InspirationStar({ m, word = false }: { m: PartyMember; word?: boolean }) {
  return (
    <button type="button" className="text-action glyph inspiration" aria-pressed={!!m.inspiration} aria-label={`Inspiration ${m.name}`}
      title="Inspiration" onClick={() => void updatePartyMember(m.id, { inspiration: !m.inspiration })}>
      <span aria-hidden="true">{m.inspiration ? "★" : "☆"}</span>{word && " Inspiration"}
    </button>
  );
}
