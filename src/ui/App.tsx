// Screen flow: profiles → home → editor / raid → result, plus friends.
// The 3D canvas sits behind everything; the menus run the autopilot on it.
// Online raids get their seed and castle from the server and are checked
// there afterwards; offline raids run the same simulation locally.

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type * as THREE from 'three';
import { encodeInputs } from '../core/sim/input';
import { memberSeed } from '../core/rng';
import type { RaidSim } from '../core/sim/raidSim';
import { CLASS_IDS, type Castle, type ClassId } from '../core/types';
import { SAMPLES } from '../core/dungeon/samples';
import { RaidRunner, type RaidNet, type RaidResult } from '../app/raidRunner';
import { CampRunner, campKey } from '../app/campRunner';
import { HubRunner } from '../app/hubRunner';
import type { HubPlace } from '../core/dungeon/hub';
import { LeaderSync, MemberSync } from '../core/net/lockstep';
import { group } from '../meta/group';
import type { Difficulty } from '../core/dungeons';
import { store, type Profile } from '../meta/store';
import { online, type Ticket } from '../net/online';
import { findAtHome, settleLocally, type Reward } from '../meta/wallet';
import { applyHeroRaid } from '../meta/heroActions';
import { heroLevel, newHero, raidLoadouts, type HeroGains } from '../core/hero/hero';
import type { Loadout } from '../core/hero/hero';
import { applyLoot } from '../meta/town';
import type { MaterialDrops } from '../core/hero/weapons';
import { recordQuestEvent } from '../meta/quests';
import type { ActiveQuest } from '../core/quests';
import type { Dungeon } from '../core/dungeon/dungeon';
import { DungeonBuilder } from './DungeonBuilder';
import { builtBy, clearedBy, clearedKey, dungeonPlan, ownPlan } from '../meta/dungeons';
import { HomeScreen, type HomeTab } from './HomeScreen';
import { LoadingScreen } from './LoadingScreen';
import { prepareRaid } from '../game/raidArt';
import { ProfileScreen } from './ProfileScreen';
import { ResultCard, type ServerCheck } from './ResultCard';

export interface RaidPlan {
  mode: 'raid';
  castle: Castle;
  /** Shown on the result card. */
  title: string;
  /** A few words under the title: difficulty, who built it. */
  hint?: string;
  /** Where "back" goes after the raid. */
  returnTo: 'home' | 'builder';
  /** The dungeon being built, to come back to. */
  building?: Dungeon;
  /** Remember the best result under this key. */
  recordKey?: string;
  /** Practice with a ready-made hero instead of your own (alone, no group). */
  loadouts?: Loadout[];
  timeLimitSeconds?: number;
  /** Play it through the server when online. */
  online?: { ownerId?: string; dungeon?: { id: string; difficulty: Difficulty } };
}

/** Offline: a family dungeon follows its builder's level, the rest yours. */
function localMonsterLevel(plan: RaidPlan, profile: Profile): number {
  const mine = heroLevel(profile.hero);
  const owner = plan.castle.ownerId ? store.snapshot.profiles.find((p) => p.id === plan.castle.ownerId) : undefined;
  if (owner && owner.id !== profile.id) return heroLevel(owner.hero);
  return mine;
}

type Screen =
  | { kind: 'profiles' }
  | { kind: 'home' }
  | { kind: 'builder'; dungeon: Dungeon | null }
  | { kind: 'loading'; next: Extract<Screen, { kind: 'raid' }>; progress: number }
  | { kind: 'starting'; plan: RaidPlan }
  | { kind: 'start-failed'; plan: RaidPlan; message: string }
  | { kind: 'raid'; plan: RaidPlan; seed: number; ticket: Ticket | null; group?: RaidGroup }
  | { kind: 'result'; plan: RaidPlan; result: RaidResult; opened: boolean; check: ServerCheck; reward: Reward | null; gains: HeroGains | null; loot: MaterialDrops | null; merchant: { seed: number; raidId: string | null } | null; questsDone: ActiveQuest[] };

/** Everyone else in the raid: bots on this screen, or friends over the network. */
interface RaidGroup {
  /** Loadouts of heroes 1..4 (hero 0 is the leader). */
  party: Loadout[][];
  /** Every hero's name, in order. */
  names: string[];
  /** Heroes played by bots here. */
  botHeroes: number[];
  /** This screen's hero. */
  localHero: number;
  /** For a member: the leader's loadouts (hero 0). */
  leaderLoadouts?: Loadout[];
  net?: RaidNet;
  leaderName?: string;
}

/** `?bot` in the URL lets the autopilot play: a demo mode and a test hook. */
const BOT_MODE = new URLSearchParams(location.search).has('bot');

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
  const [tab, setTab] = useState<HomeTab>('castle');
  /** Which part of a page the one you spoke to opens. */
  const [part, setPart] = useState<string | undefined>(undefined);
  const hub = useRef<HubRunner | null>(null);
  const runner = useRef<RaidRunner | null>(null);
  const camp = useRef<CampRunner | null>(null);
  const [campReady, setCampReady] = useState(false);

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

  // The camp behind the menus: your hero and whoever comes along.
  useSyncExternalStore(
    (l) => group.subscribe(l),
    () => group.snapshot,
  );
  const wantCamp = screen.kind === 'profiles' || screen.kind === 'result', wantHub = screen.kind === 'home' && !!profile;
  const companions = profile ? group.companionHeroes(profile) : [];
  const heroes = profile ? { mine: raidLoadouts(profile.hero), party: companions.map((c) => c.loadouts), names: [profile.name, ...companions.map((c) => c.name.replace(' (bot)', ''))] } : { mine: raidLoadouts(newHero('warrior')), party: [], names: [''] };
  const heroKey = campKey(heroes), hubKey = campKey(heroes, false);
  useEffect(() => {
    if (!wantCamp) return;
    const c = new CampRunner(gl, heroes, () => setCampReady(true));
    camp.current = c;
    return () => {
      c.stop();
      camp.current = null;
    };
    // The heroes are read when their key changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantCamp, heroKey, gl]);

  // Your own castle: you walk about in it, and it stands behind the pages.
  const strolling = tab === 'castle';
  useEffect(() => {
    if (!wantHub) return;
    setCampReady(false);
    const use = (p: HubPlace) => {
      setPart(p.tab);
      setTab(p.page);
    };
    const c = new HubRunner(gl, canvas, heroes, strolling, use, () => setCampReady(true), (gold) => { const p = store.snapshot.profiles.find((q) => q.id === profile?.id); return p ? findAtHome(p, gold) : 0; });
    hub.current = c;
    return () => {
      c.stop();
      hub.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantHub, hubKey, gl, canvas]);
  useEffect(() => hub.current?.setWalking(strolling), [strolling]);

  const startRaid = useCallback(
    async (plan: RaidPlan, forceLocal = false) => {
      if (!profile) return;
      // Bot companions (offline, or online without a real group): played on this screen.
      const companions = !plan.loadouts ? group.companionHeroes(profile) : [];
      const onlineGroup = online.on && !forceLocal && !!plan.online && group.partyActive(profile);
      const botGroup = (): RaidGroup | undefined =>
        companions.length > 0 ? { party: companions.map((c) => c.loadouts), names: [profile.name, ...companions.map((c) => c.name)], botHeroes: companions.map((_, i) => i + 1), localHero: 0 } : undefined;
      if (!onlineGroup && (forceLocal || !online.on || !plan.online || companions.length > 0)) {
        const g = botGroup();
        setScreen({ kind: 'loading', progress: 0, next: { kind: 'raid', plan, seed: localSeed(), ticket: null, ...(g ? { group: g } : {}) } });
        return;
      }
      if (onlineGroup && !group.isLeader(profile)) {
        setScreen({ kind: 'start-failed', plan, message: 'Det er gruppelederen som velger sted. Vent på at lederen starter, eller forlat gruppen.' });
        return;
      }
      setScreen({ kind: 'starting', plan });
      try {
        const playerId = await online.ensurePlayer(profile);
        const hero = store.snapshot.profiles.find((p) => p.id === profile.id)?.hero ?? profile.hero;
        const ticket = await online.startRaid({ playerId, ...plan.online, hero, ...(onlineGroup && group.partyId ? { partyId: group.partyId } : {}) });
        let g: RaidGroup | undefined;
        if (ticket.party && ticket.party.length > 0) {
          const names = [profile.name, ...ticket.party.map((p) => p.name)];
          const wire = group.raidWire();
          if (wire) {
            g = { party: ticket.party.map((p) => p.loadouts), names, botHeroes: [], localHero: 0, net: { role: 'leader', sync: new LeaderSync(wire, names.length) } };
            group.announceStart({ ticket, names, title: plan.title, ...(plan.recordKey ? { recordKey: plan.recordKey } : {}) });
          }
        }
        setScreen({ kind: 'loading', progress: 0, next: { kind: 'raid', plan: { ...plan, castle: ticket.castle }, seed: ticket.seed, ticket, ...(g ? { group: g } : {}) } });
      } catch (e) {
        setScreen({ kind: 'start-failed', plan, message: e instanceof Error ? e.message : String(e) });
      }
    },
    [profile],
  );

  // A group member: the leader started a raid, join it.
  useEffect(() => {
    if (!profile) return;
    return group.onStart((m) => {
      const ticket = m.ticket as Ticket;
      const idx = (ticket.party ?? []).findIndex((p) => p.playerId === profile.remoteId) + 1;
      if (idx <= 0 || !ticket.loadouts) return;
      const wire = group.raidWire();
      if (!wire) return;
      runner.current?.stop();
      const plan: RaidPlan = { mode: 'raid', castle: ticket.castle, title: m.title, returnTo: 'home', ...(m.recordKey ? { recordKey: m.recordKey } : {}) };
      setScreen({
        kind: 'raid',
        plan,
        seed: ticket.seed,
        ticket: null,
        group: { party: (ticket.party ?? []).map((p) => p.loadouts), names: m.names, botHeroes: [], localHero: idx, leaderLoadouts: ticket.loadouts, net: { role: 'member', sync: new MemberSync(wire, idx) }, leaderName: m.names[0] ?? 'Lederen' },
      });
    });
  }, [profile]);

  // Fetch the place and everyone in it, then go.
  const loadingRaid = screen.kind === 'loading' ? screen.next : null;
  useEffect(() => {
    if (!loadingRaid || !profile) return;
    let live = true;
    const everyone = [...(loadingRaid.plan.loadouts ?? raidLoadouts(profile.hero)), ...(loadingRaid.group?.party.flat() ?? []), ...(loadingRaid.group?.leaderLoadouts ?? [])];
    prepareRaid(loadingRaid.plan.castle, everyone, (f) => live && setScreen((s) => (s.kind === 'loading' && s.next === loadingRaid ? { ...s, progress: f } : s))).then(
      () => live && window.setTimeout(() => live && setScreen(loadingRaid), 60),
      (e: unknown) => live && setScreen({ kind: 'start-failed', plan: loadingRaid.plan, message: e instanceof Error ? e.message : String(e) }),
    );
    return () => {
      live = false;
    };
  }, [loadingRaid, profile]);

  // Test hook: ?raid=<place>&cls=<class> goes straight in with a practice hero.
  useEffect(() => {
    const q = new URLSearchParams(location.search), d = SAMPLES.find((s) => s.id === q.get('raid'));
    if (!d || !profile) return;
    void startRaid(dungeonPlan(d, (CLASS_IDS.find((c) => c === q.get('cls')) ?? 'warrior') as ClassId));
    // Once, at the start.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The raid itself.
  useEffect(() => {
    if (screen.kind !== 'raid' || !profile) return;
    const { plan, seed, ticket } = screen;
    const g = screen.group;
    const member = g?.net?.role === 'member';
    const r = new RaidRunner(gl, canvas, {
      castle: plan.castle,
      seed,
      profile: profile.type,
      classId: profile.classId,
      loadouts: plan.loadouts ?? g?.leaderLoadouts ?? ticket?.loadouts ?? raidLoadouts(profile.hero),
      ...(g ? { party: g.party, names: g.names, botHeroes: g.botHeroes, localHero: g.localHero, ...(g.net ? { net: g.net } : {}) } : {}),
      monsterLevel: plan.castle.monsterLevel ?? localMonsterLevel(plan, profile),
      ...(plan.timeLimitSeconds ? { timeLimitSeconds: plan.timeLimitSeconds } : {}),
      bot: BOT_MODE,
      onAbandon: () => {
        runner.current = null;
        setScreen({ kind: 'start-failed', plan, message: `${g?.leaderName ?? 'Lederen'} avbrøt raidet.` });
      },
      onEnd: (result) => {
        let reward: Reward | null = null;
        let gains: HeroGains | null = null;
        let loot: MaterialDrops | null = null;
        // A borrowed practice hero earns nothing for your own.
        const lent = !!plan.loadouts;
        const o = result.outcome, key = plan.recordKey ?? '';
        const paid = key.startsWith('dng:') || key.startsWith('bygd:');
        if (!lent) {
          if (paid) loot = applyLoot(profile, o, member ? memberSeed(seed, g?.localHero ?? 0) : seed, heroLevel(store.snapshot.profiles.find((p) => p.id === profile.id)?.hero ?? profile.hero));
          gains = applyHeroRaid(profile, o, seed, !paid, o.specsUsed);
        }
        if (key) {
          if (!ticket) reward = settleLocally(profile, key, o);
          store.recordRaid(profile.id, key, o.stars, o.timeMs, o.reachedTreasure);
        }
        const questsDone: ActiveQuest[] = [];
        // Your own dungeon, cleared as it stands: now the others may try.
        let opened = false;
        const built = plan.building ?? (key.startsWith('bygg:') ? builtBy(profile).find((d) => d.id === plan.castle.id) : undefined);
        if (built && o.reachedTreasure && builtBy(store.snapshot.profiles.find((p) => p.id === profile.id) ?? profile).some((d) => d.id === built.id)) {
          opened = !clearedBy(profile, built);
          store.recordRaid(profile.id, clearedKey(built), 1, o.timeMs, true);
          if (opened) questsDone.push(...recordQuestEvent(profile, { kind: 'validate' }));
        }
        if (!lent) {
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
              friend: key.startsWith('bygd:'),
              ai: key.startsWith('dng:'),
              roomGold: o.roomGold,
              merchantMet: o.merchantMet,
            }),
          );
          if (gains && gains.levelAfter > gains.levelBefore) questsDone.push(...recordQuestEvent(profile, { kind: 'level', level: gains.levelAfter }));
        }
        runner.current = null;
        const merchant = !lent && paid && result.outcome.merchantMet ? { seed, raidId: ticket?.raidId ?? null } : null;
        const check: ServerCheck = member ? { kind: 'group', leader: g?.leaderName ?? 'Lederen' } : ticket ? { kind: 'checking' } : { kind: 'offline' };
        setScreen({ kind: 'result', plan, result, opened, reward, gains, loot, merchant, questsDone, check });
        if (member) window.setTimeout(() => online.economy(profile, { action: 'state' }).catch(() => undefined), 4000);
        if (ticket) {
          online.finishRaid(ticket.raidId, encodeInputs(result.inputs), result.partyInputs?.map((x) => encodeInputs(x))).then(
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
      setScreen(plan.returnTo === 'builder' ? { kind: 'builder', dungeon: plan.building ?? null } : { kind: 'home' });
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
      camp.current?.resize();
      hub.current?.resize();
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  if (!profile || screen.kind === 'profiles') {
    return <ProfileScreen onDone={(fresh) => { if (fresh) { setPart('first'); setTab('hero'); } setScreen({ kind: 'home' }); }} canCancel={!!profile} />;
  }

  const back = (plan: RaidPlan) => setScreen(plan.returnTo === 'builder' ? { kind: 'builder', dungeon: plan.building ?? null } : { kind: 'home' });

  switch (screen.kind) {
    case 'home':
      return (
        <HomeScreen
          profile={profile}
          tab={tab}
          part={part}
          onTab={(t) => {
            setPart(undefined);
            setTab(t);
          }}
          ready={campReady}
          onBuild={(d) => setScreen({ kind: 'builder', dungeon: d })}
          onRaid={(p) => void startRaid(p)}
          onProfiles={() => setScreen({ kind: 'profiles' })}
        />
      );
    case 'builder':
      return (
        <DungeonBuilder
          initial={screen.dungeon}
          onSave={(d) => store.update(profile.id, (p) => ({ ...p, dungeons: [...(p.dungeons ?? []).filter((x) => (x as Dungeon).id !== d.id), d] }))}
          onTest={(d, cls) => void startRaid({ ...(cls ? dungeonPlan(d, cls, 'builder') : ownPlan(d, 'builder')), building: d })}
          onClose={() => setScreen({ kind: 'home' })}
        />
      );
    case 'loading':
      return <LoadingScreen plan={screen.next.plan} progress={screen.progress} />;
    case 'starting':
      return (
        <div className="screen-center">
          <div className="panel front-panel">
            <h2>Gjør klar raidet …</h2>
            <p>{screen.plan.title}</p>
          </div>
        </div>
      );
    case 'start-failed':
      return (
        <div className="screen-center">
          <div className="panel front-panel">
            <h2>Fikk ikke startet raidet</h2>
            <p>{screen.message}</p>
            <button className="btn go-in" onClick={() => void startRaid(screen.plan, true)}>
              Spill uten nett
            </button>
            <button className="btn dim" onClick={() => back(screen.plan)}>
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
          opened={screen.opened}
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
