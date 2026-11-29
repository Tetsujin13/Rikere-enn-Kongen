// Screen flow: profiles → home → editor / raid → result.
// The 3D canvas sits behind everything; the menus run the autopilot on it.

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type * as THREE from 'three';
import { makeValidation } from '../core/building';
import { RULES } from '../core/rules';
import type { RaidSim } from '../core/sim/raidSim';
import type { Castle } from '../core/types';
import { DEMO_CASTLE } from '../core/castles/demo';
import { PreviewRunner, RaidRunner, type RaidResult } from '../app/raidRunner';
import { store } from '../meta/store';
import { EditorScreen } from './EditorScreen';
import { HomeScreen } from './HomeScreen';
import { ProfileScreen } from './ProfileScreen';
import { ResultCard } from './ResultCard';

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
}

type Screen =
  | { kind: 'profiles' }
  | { kind: 'home' }
  | { kind: 'editor' }
  | { kind: 'raid'; plan: RaidPlan; seed: number }
  | { kind: 'result'; plan: RaidPlan; result: RaidResult; validated: boolean };

/** `?bot` in the URL lets the autopilot play: a demo mode and a test hook. */
const BOT_MODE = new URLSearchParams(location.search).has('bot');

/** Placement ids of every normal monster the hero killed. */
export function killedPlacementIds(sim: RaidSim): Set<string> {
  return new Set(sim.monsters.filter((m) => m.mode === 'dead' && !m.reserve).map((m) => m.placementId));
}

export function App({ gl, canvas }: { gl: THREE.WebGLRenderer; canvas: HTMLCanvasElement }) {
  const save = useSyncExternalStore(
    (l) => store.subscribe(l),
    () => store.snapshot,
  );
  const profile = save.profiles.find((p) => p.id === save.activeId) ?? null;
  const [screen, setScreen] = useState<Screen>(profile ? { kind: 'home' } : { kind: 'profiles' });
  const runner = useRef<RaidRunner | null>(null);
  const preview = useRef<PreviewRunner | null>(null);

  // Attract mode behind the menus.
  const wantPreview = screen.kind === 'profiles' || screen.kind === 'home';
  useEffect(() => {
    if (!wantPreview) return;
    const p = new PreviewRunner(gl, () => DEMO_CASTLE);
    preview.current = p;
    return () => {
      p.stop();
      preview.current = null;
    };
  }, [wantPreview, gl]);

  const startRaid = useCallback((plan: RaidPlan) => {
    setScreen({ kind: 'raid', plan, seed: (Date.now() & 0x7fffffff) >>> 0 });
  }, []);

  // The raid itself.
  useEffect(() => {
    if (screen.kind !== 'raid' || !profile) return;
    const { plan, seed } = screen;
    const r = new RaidRunner(gl, canvas, {
      castle: plan.castle,
      seed,
      profile: profile.type,
      classId: profile.classId,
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
        if (plan.mode === 'raid' && plan.recordKey) {
          const o = result.outcome;
          store.recordRaid(profile.id, plan.recordKey, o.stars, o.timeMs, o.reachedTreasure);
        }
        runner.current = null;
        setScreen({ kind: 'result', plan, result, validated });
      },
    });
    runner.current = r;
    const giveUp = () => {
      r.stop();
      runner.current = null;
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
  }, [screen.kind === 'raid' ? screen.seed : -1]);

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

  switch (screen.kind) {
    case 'home':
      return <HomeScreen profile={profile} onEdit={() => setScreen({ kind: 'editor' })} onRaid={startRaid} onProfiles={() => setScreen({ kind: 'profiles' })} />;
    case 'editor':
      return (
        <EditorScreen
          key={profile.id}
          castle={profile.castle}
          onSave={(c) => store.update(profile.id, (p) => ({ ...p, castle: c }))}
          onTest={(c, startRoom) => startRaid({ mode: 'test', castle: c, title: `Test av ${c.name}`, startRoom, returnTo: 'editor' })}
          onValidate={(c) => startRaid({ mode: 'validate', castle: { ...c, validation: null }, title: `Validering av ${c.name}`, returnTo: 'editor' })}
          onClose={() => setScreen({ kind: 'home' })}
        />
      );
    case 'raid':
      return null;
    case 'result':
      return (
        <ResultCard
          plan={screen.plan}
          result={screen.result}
          validated={screen.validated}
          onAgain={() => startRaid(screen.plan)}
          onBack={() => setScreen(screen.plan.returnTo === 'editor' ? { kind: 'editor' } : { kind: 'home' })}
        />
      );
  }
}
