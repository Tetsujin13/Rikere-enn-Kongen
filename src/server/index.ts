// Entry for the server bundle (supabase/functions/_shared/game.js).
export { finishRaid, replay, RaidError, startRaid } from './raids';
export type { CastleRow, FinishRaidRequest, FinishRaidResponse, GameDb, PlayerRow, RaidDb, RaidMode, RaidRow, StartRaidRequest, StartRaidResponse } from './raids';
export { economyAction, EconomyError, settleRaid } from './economy';
export type { EconomyDb, EconomyPatch, EconomyRequest, EconomyRow, RaidSettlement } from './economy';
export { castleProblems, validationState } from '../core/building';
