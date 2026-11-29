// Reactions are preset emoji and phrases only (no free text), so the game is
// safe for kids. Indices are stored in the database: only add at the end.

export const REACTION_EMOJI = ['😂', '😮', '😡', '👑', '💩', '🔥', '🛡️', '👏'] as const;
export type ReactionEmoji = (typeof REACTION_EMOJI)[number];

export const PHRASES = [
  'Flaks!',
  'Det der var urettferdig!',
  'Hevnen blir søt.',
  'Snørrlingene mine var trøtte.',
  'Godt spilt!',
  'Kom tilbake hvis du tør!',
  'Jeg lot deg vinne.',
  'Trollet mitt trenger ferie.',
  'Takk for gullet … eller ikke.',
  'Respekt.',
  'Vent til du ser det nye slottet mitt.',
  'Kongen hadde ikke klart det.',
] as const;
