// Entry for the server bundle (supabase/functions/_shared/game.js).
export { finishRaid, replay, RaidError, startRaid } from './raids';
export type { CastleRow, FinishRaidRequest, FinishRaidResponse, PlayerRow, RaidDb, RaidMode, RaidRow, StartRaidRequest, StartRaidResponse } from './raids';
export { castleProblems, validationState } from '../core/building';
