// Screen flow: profiles → home → editor / raid → result, plus friends.
// The 3D canvas sits behind everything; the menus run the autopilot on it.
// Online raids get their seed and castle from the server and are checked
// there afterwards; offline raids run the same simulation locally.

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type * as THREE from 'three';
import { makeValidation } from '../core/building';
import { aiMonsterLevel, RULES } from '../core/rules';
import { encodeInputs } from '../core/sim/input';
import type { RaidSim } from '../core/sim/raidSim';
import type { Castle } from '../core/types';
import { DEMO_CASTLE } from '../core/castles/demo';
import { PreviewRunner, RaidRunner, type RaidResult } from '../app/raidRunner';
import { store, type Profile } from '../meta/store';
import { online, type Ticket } from '../net/online';
import { markTutorial, settleLocally, unlock, type Reward } from '../meta/wallet';
import { applyHeroRaid } from '../meta/heroActions';
import { heroLevel, raidLoadouts, type HeroGains } from '../core/hero/hero';
import { applyLoot } from '../meta/town';
import type { MaterialDrops } from '../core/hero/weapons';
import { TownScreen } from './TownScreen';
import { QuestScreen } from './QuestScreen';
import { recordQuestEvent } from '../meta/quests';
import type { ActiveQuest } from '../core/quests';
import { AI_PAID_TRIES } from '../core/economy';
import { HeroScreen } from './HeroScreen';
import { EditorScreen } from './EditorScreen';
import { HomeScreen } from './HomeScreen';
import { OnlineScreen } from './OnlineScreen';
import { ProfileScreen } from './ProfileScreen';
import { ResultCard, type ServerCheck } from './ResultCard';

export type RaidMode = 'raid' | 'test' | 'validate';

export interface RaidPlan {
  mode: RaidMode;
  castle: Castle;
  /** Shown on the result card. */
  title: string;
  startRoom?: number;
  /** Where "back" goes after the raid. */
  returnTo: 'home' | 'editor';
  /** Remember the best result under this key. */
  recordKey?: string;
  /** Play it through the server when online. */
  online?: { ownerId?: string; aiKey?: string; validate?: boolean };
}

/** Offline: AI castles follow your level, family castles their owner's, the rest yours. */
function localMonsterLevel(plan: RaidPlan, profile: Profile): number {
  const mine = heroLevel(profile.hero);
  const key = plan.recordKey ?? '';
  if (key.startsWith('ai:')) return aiMonsterLevel(mine, Number(key.split(':')[3] ?? 0));
  const owner = plan.castle.ownerId ? store.snapshot.profiles.find((p) => p.id === plan.castle.ownerId) : undefined;
  if (owner && owner.id !== profile.id) return heroLevel(owner.hero);
  return mine;
}

type Screen =
  | { kind: 'profiles' }
  | { kind: 'home' }
  | { kind: 'friends' }
  | { kind: 'hero' }
  | { kind: 'town' }
  | { kind: 'quests' }
  | { kind: 'editor' }
  | { kind: 'starting'; plan: RaidPlan }
  | { kind: 'start-failed'; plan: RaidPlan; message: string }
  | { kind: 'raid'; plan: RaidPlan; seed: number; ticket: Ticket | null }
  | { kind: 'result'; plan: RaidPlan; result: RaidResult; validated: boolean; check: ServerCheck; reward: Reward | null; gains: HeroGains | null; loot: MaterialDrops | null; merchant: { seed: number; raidId: string | null } | null; questsDone: ActiveQuest[] };

/** `?bot` in the URL lets the autopilot play: a demo mode and a test hook. */
const BOT_MODE = new URLSearchParams(location.search).has('bot');

/** Placement ids of every normal monster the hero killed. */
export function killedPlacementIds(sim: RaidSim): Set<string> {
  return new Set(sim.monsters.filter((m) => m.mode === 'dead' && !m.reserve).map((m) => m.placementId));
}

const localSeed = () => (Date.now() & 0x7fffffff) >>> 0;

export function App({ gl, canvas }: { gl: THREE.WebGLRenderer; canvas: HTMLCanvasElement }) {
  const save = useSyncExternalStore(
    (l) => store.subscribe(l),
    () => store.snapshot,
  );
  const net = useSyncExternalStore(
    (l) => online.subscribe(l),
    () => online.status,
  );
  const profile = save.profiles.find((p) => p.id === save.activeId) ?? null;
  const [screen, setScreen] = useState<Screen>(profile ? { kind: 'home' } : { kind: 'profiles' });
  const runner = useRef<RaidRunner | null>(null);
  const preview = useRef<PreviewRunner | null>(null);

  // Connect with saved settings at start.
  useEffect(() => {
    void online.autoConnect();
  }, []);
  // Make sure the active player exists online.
  const activeId = profile?.id;
  useEffect(() => {
    if (net.kind !== 'on' || !activeId) return;
    const p = store.snapshot.profiles.find((x) => x.id === activeId);
    if (p)
      online
        .economy(p, { action: 'state' })
        .then(() => online.town(p, { action: 'state' }))
        .catch(() => undefined);
  }, [net.kind, activeId]);

  // Attract mode behind the menus.
  const wantPreview = screen.kind === 'profiles' || screen.kind === 'home' || screen.kind === 'friends' || screen.kind === 'hero' || screen.kind === 'town' || screen.kind === 'quests';
  useEffect(() => {
    if (!wantPreview) return;
    const p = new PreviewRunner(gl, () => DEMO_CASTLE);
    preview.current = p;
    return () => {
      p.stop();
      preview.current = null;
    };
  }, [wantPreview, gl]);

  const startRaid = useCallback(
    async (plan: RaidPlan, forceLocal = false) => {
      if (!profile) return;
      if (forceLocal || !online.on || !plan.online || plan.mode === 'test') {
        setScreen({ kind: 'raid', plan, seed: localSeed(), ticket: null });
        return;
      }
      setScreen({ kind: 'starting', plan });
      try {
        const playerId = await online.ensurePlayer(profile);
        if (plan.online.validate) await online.pushCastle({ ...profile, remoteId: playerId, castle: plan.castle });
        const ticket = await online.startRaid({ playerId, ...plan.online, hero: store.snapshot.profiles.find((p) => p.id === profile.id)?.hero ?? profile.hero });
        setScreen({ kind: 'raid', plan: { ...plan, castle: ticket.castle }, seed: ticket.seed, ticket });
      } catch (e) {
        setScreen({ kind: 'start-failed', plan, message: e instanceof Error ? e.message : String(e) });
      }
    },
    [profile],
  );

  // The raid itself.
  useEffect(() => {
    if (screen.kind !== 'raid' || !profile) return;
    const { plan, seed, ticket } = screen;
    const r = new RaidRunner(gl, canvas, {
      castle: plan.castle,
      seed,
      profile: profile.type,
      classId: profile.classId,
      loadouts: ticket?.loadouts ?? raidLoadouts(profile.hero),
      monsterLevel: plan.castle.monsterLevel ?? localMonsterLevel(plan, profile),
      ...(plan.startRoom !== undefined ? { startRoom: plan.startRoom } : {}),
      ...(plan.mode === 'validate' ? { timeLimitSeconds: RULES.validationTimeLimitSeconds } : {}),
      bot: BOT_MODE,
      onEnd: (result) => {
        let validated = false;
        if (plan.mode === 'validate' && result.outcome.reachedTreasure) {
          const fresh = store.snapshot.profiles.find((p) => p.id === profile.id)?.castle;
          // Only accept if the castle wasn't edited meanwhile.
          if (fresh && fresh.version === plan.castle.version) {
            const validation = makeValidation(fresh, result.outcome.timeMs, killedPlacementIds(result.sim));
            store.update(profile.id, (p) => ({ ...p, castle: { ...p.castle, validation } }));
            validated = true;
          }
        }
        let reward: Reward | null = null;
        let gains: HeroGains | null = null;
        let loot: MaterialDrops | null = null;
        if (plan.mode === 'raid') {
          const o = result.outcome;
          loot = applyLoot(profile, o, seed, heroLevel(store.snapshot.profiles.find((p) => p.id === profile.id)?.hero ?? profile.hero));
          const key = plan.recordKey ?? '';
          const practice = !(key.startsWith('ai:') || key.startsWith('castle:')) || (key.startsWith('ai:') && (profile.records?.[key]?.tries ?? 0) >= AI_PAID_TRIES);
          gains = applyHeroRaid(profile, o, seed, practice, o.specsUsed);
        }
        if (plan.mode === 'raid' && plan.recordKey) {
          const o = result.outcome;
          if (!ticket) reward = settleLocally(profile, plan.recordKey, o);
          store.recordRaid(profile.id, plan.recordKey, o.stars, o.timeMs, o.reachedTreasure);
          if (o.reachedTreasure) markTutorial(profile, 'raid');
        }
        if (validated) markTutorial(profile, 'validate');
        // Quests.
        const questsDone: ActiveQuest[] = [];
        if (validated) questsDone.push(...recordQuestEvent(profile, { kind: 'validate' }));
        if (plan.mode === 'raid') {
          const o = result.outcome;
          const key = plan.recordKey ?? '';
          questsDone.push(
            ...recordQuestEvent(profile, {
              kind: 'raid',
              won: o.reachedTreasure,
              stars: o.stars,
              deaths: o.deaths,
              classId: o.classId,
              killedTypes: o.killedTypes,
              bossKilled: o.bossKilled,
              chestsOpened: o.chestsOpened,
              friend: key.startsWith('castle:'),
              ai: key.startsWith('ai:'),
              roomGold: o.roomGold,
              merchantMet: o.merchantMet,
            }),
          );
          if (gains && gains.levelAfter > gains.levelBefore) questsDone.push(...recordQuestEvent(profile, { kind: 'level', level: gains.levelAfter }));
        }
        runner.current = null;
        const merchant = plan.mode === 'raid' && result.outcome.merchantMet ? { seed, raidId: ticket?.raidId ?? null } : null;
        setScreen({ kind: 'result', plan, result, validated, reward, gains, loot, merchant, questsDone, check: ticket ? { kind: 'checking' } : { kind: 'offline' } });
        if (ticket) {
          online.finishRaid(ticket.raidId, encodeInputs(result.inputs)).then(
            (res) => {
              const same = !!res.outcome && res.outcome.timeMs === result.outcome.timeMs && res.outcome.stars === result.outcome.stars;
              const reward: Reward | null = res.settlement ? { gold: res.settlement.gold, plunder: res.settlement.plunder, crowns: res.settlement.crowns, practice: res.settlement.practice } : null;
              setScreen((s) => (s.kind === 'result' && s.result === result ? { ...s, reward, check: same ? { kind: 'ok', gold: res.gold } : { kind: 'mismatch' } } : s));
              online.economy(profile, { action: 'state' }).catch(() => undefined);
            },
            (e: unknown) => {
              const message = e instanceof Error ? e.message : String(e);
              setScreen((s) => (s.kind === 'result' && s.result === result ? { ...s, check: { kind: 'failed', message } } : s));
            },
          );
        }
      },
    });
    runner.current = r;
    const giveUp = () => {
      r.stop();
      runner.current = null;
      // Tell the server the raid was abandoned (an empty replay never finishes).
      if (ticket) online.finishRaid(ticket.raidId, encodeInputs([])).catch(() => undefined);
      setScreen(plan.returnTo === 'editor' ? { kind: 'editor' } : { kind: 'home' });
    };
    const btn = document.getElementById('btn-restart');
    btn?.addEventListener('click', giveUp);
    return () => {
      btn?.removeEventListener('click', giveUp);
      r.stop();
      if (runner.current === r) runner.current = null;
    };
    // The raid restarts only when a new raid screen (new seed) is set.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen.kind === 'raid' ? screen.seed : -1, screen.kind === 'raid' ? screen.ticket?.raidId : null]);

  useEffect(() => {
    const onResize = () => {
      runner.current?.resize();
      preview.current?.resize();
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  if (!profile || screen.kind === 'profiles') {
    return <ProfileScreen onDone={() => setScreen({ kind: 'home' })} canCancel={!!profile} />;
  }

  const back = (plan: RaidPlan) => setScreen(plan.returnTo === 'editor' ? { kind: 'editor' } : { kind: 'home' });

  switch (screen.kind) {
    case 'home':
      return (
        <HomeScreen
          profile={profile}
          onEdit={() => setScreen({ kind: 'editor' })}
          onRaid={(p) => void startRaid(p)}
          onProfiles={() => setScreen({ kind: 'profiles' })}
          onFriends={() => setScreen({ kind: 'friends' })}
          onHero={() => setScreen({ kind: 'hero' })}
          onTown={() => setScreen({ kind: 'town' })}
          onQuests={() => setScreen({ kind: 'quests' })}
        />
      );
    case 'quests':
      return <QuestScreen profile={profile} onClose={() => setScreen({ kind: 'home' })} />;
    case 'town':
      return <TownScreen profile={profile} onClose={() => setScreen({ kind: 'home' })} />;
    case 'hero':
      return <HeroScreen profile={profile} onClose={() => setScreen({ kind: 'home' })} />;
    case 'friends':
      return <OnlineScreen profile={profile} onClose={() => setScreen({ kind: 'home' })} />;
    case 'editor':
      return (
        <EditorScreen
          key={profile.id}
          castle={profile.castle}
          unlocked={new Set(profile.unlocks)}
          gold={profile.gold}
          heroLevel={heroLevel(profile.hero)}
          onUnlock={(id) => unlock(profile, id)}
          onSave={(c) => {
            store.update(profile.id, (p) => ({ ...p, castle: c }));
            markTutorial(profile, 'build');
            if (online.on) online.pushCastle({ ...profile, castle: c }).catch(() => undefined);
          }}
          onTest={(c, startRoom) => void startRaid({ mode: 'test', castle: c, title: `Test av ${c.name}`, startRoom, returnTo: 'editor' })}
          onValidate={(c) =>
            void startRaid({ mode: 'validate', castle: { ...c, validation: null }, title: `Validering av ${c.name}`, returnTo: 'editor', online: { validate: true } })
          }
          onClose={() => setScreen({ kind: 'home' })}
        />
      );
    case 'starting':
      return (
        <div className="screen-center">
          <div className="card">
            <h2>Gjør klar raidet …</h2>
            <p>{screen.plan.title}</p>
          </div>
        </div>
      );
    case 'start-failed':
      return (
        <div className="screen-center">
          <div className="card">
            <h2>Fikk ikke startet raidet</h2>
            <p>{screen.message}</p>
            <button className="primary" onClick={() => void startRaid(screen.plan, true)}>
              Spill uten nett
            </button>
            <button className="secondary" onClick={() => back(screen.plan)}>
              Tilbake
            </button>
          </div>
        </div>
      );
    case 'raid':
      return null;
    case 'result':
      return (
        <ResultCard
          plan={screen.plan}
          result={screen.result}
          validated={screen.validated}
          check={screen.check}
          reward={screen.reward}
          gains={screen.gains}
          loot={screen.loot}
          merchant={screen.merchant}
          profile={profile}
          questsDone={screen.questsDone}
          onAgain={() => void startRaid(screen.plan)}
          onBack={() => back(screen.plan)}
        />
      );
  }
}
