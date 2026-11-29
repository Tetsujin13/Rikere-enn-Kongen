// Friends and online play: connect to the server, share your friend code,
// add friends, and see (and react to) who raided whom.

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { formatClock } from '../game/hud';
import type { Profile } from '../meta/store';
import { loadConfig, online, type Friend, type LogEntry } from '../net/online';
import { PHRASES, REACTION_EMOJI } from '../net/phrases';

export function OnlineScreen({ profile, onClose }: { profile: Profile; onClose: () => void }) {
  const status = useSyncExternalStore(
    (l) => online.subscribe(l),
    () => online.status,
  );
  const saved = loadConfig();
  const [url, setUrl] = useState(saved?.url ?? '');
  const [key, setKey] = useState(saved?.anonKey ?? '');
  const [code, setCode] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [friends, setFriends] = useState<Friend[]>([]);
  const [log, setLog] = useState<LogEntry[]>([]);
  const [email, setEmail] = useState('');
  const [reacting, setReacting] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!online.on) return;
    try {
      await online.ensurePlayer(profile);
      const [f, l] = await Promise.all([online.friends(profile), online.raidLog(profile)]);
      setFriends(f);
      setLog(l);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
    }
  }, [profile]);

  useEffect(() => {
    void refresh();
  }, [refresh, status.kind]);

  const connected = status.kind === 'on';

  return (
    <div className="home">
      <header className="home-head">
        <h1>Venner</h1>
        <div className="home-head-right">
          <button className="chip" onClick={onClose}>
            ← Hjem
          </button>
        </div>
      </header>

      <div className="home-grid">
        {!connected && (
          <section className="panel wide">
            <h2>Koble til nettet</h2>
            <p className="dim">
              For å raide venners slott trengs en server. Den som setter opp spillet lager et gratis Supabase-prosjekt (se docs/SUPABASE.md i kodelageret) og
              limer inn adressen og den offentlige nøkkelen her. Alle i familien og vennegjengen bruker de samme to.
            </p>
            <p className="pick-label">Prosjektadresse</p>
            <input className="text-input" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://xxxx.supabase.co" />
            <p className="pick-label">Offentlig nøkkel (anon key)</p>
            <input className="text-input" value={key} onChange={(e) => setKey(e.target.value)} placeholder="eyJhbGciOi…" />
            <button
              className="primary"
              disabled={!url.trim() || !key.trim() || status.kind === 'connecting'}
              onClick={() => {
                setMessage(null);
                online.connect({ url, anonKey: key }).catch(() => undefined);
              }}
            >
              {status.kind === 'connecting' ? 'Kobler til …' : 'Koble til'}
            </button>
            {status.kind === 'error' && <p className="check bad">{status.message}</p>}
            <p className="dim small">Uten nett kan du fortsatt spille AI-slott og slottene til andre spillere på denne enheten.</p>
          </section>
        )}

        {connected && (
          <>
            <section className="panel">
              <h2>Din vennekode</h2>
              <div className="friend-code">{profile.friendCode ?? '……'}</div>
              <p className="dim small">Gi koden til noen du kjenner. Når en av dere legger den inn, kan dere raide hverandres slott.</p>
              <p className="pick-label">Legg til en venn</p>
              <div className="row-input">
                <input className="text-input" value={code} maxLength={6} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="ABC123" />
                <button
                  className="go"
                  disabled={code.trim().length < 6}
                  onClick={() => {
                    setMessage(null);
                    online.addFriend(profile, code).then(
                      (name) => {
                        setMessage(`${name} er nå vennen din!`);
                        setCode('');
                        void refresh();
                      },
                      (e: unknown) => setMessage(e instanceof Error ? e.message : String(e)),
                    );
                  }}
                >
                  Legg til
                </button>
              </div>
              {message && <p className="check">{message}</p>}
            </section>

            <section className="panel">
              <h2>Vennene dine</h2>
              {friends.length === 0 && <p className="dim small">Ingen ennå.</p>}
              <ul className="friend-list">
                {friends.map((f) => (
                  <li key={f.id}>
                    <b>{f.name}</b>
                    <button
                      className="link"
                      onClick={() => {
                        if (window.confirm(`Fjerne ${f.name} som venn?`)) online.removeFriend(profile, f.id).then(refresh, () => undefined);
                      }}
                    >
                      fjern
                    </button>
                  </li>
                ))}
              </ul>
            </section>

            <section className="panel wide">
              <h2>Raidlogg</h2>
              {log.length === 0 && <p className="dim small">Ingen raid ennå. Raid en venn – eller vent på at noen raider deg.</p>}
              <ul className="raid-log">
                {log.map((e) => {
                  const myReaction = e.reactions.find((r) => r.fromMe);
                  const theirs = e.reactions.filter((r) => !r.fromMe);
                  return (
                    <li key={e.id}>
                      <div className="log-main">
                        <span>
                          {e.mine ? (
                            <>
                              Du raidet <b>{e.castleName}</b> ({e.otherName})
                            </>
                          ) : (
                            <>
                              <b>{e.otherName}</b> raidet slottet ditt
                            </>
                          )}
                        </span>
                        <span className="log-stars">{'★'.repeat(e.stars) + '☆'.repeat(3 - e.stars)}</span>
                        <span className="dim small">
                          {formatClock(e.timeMs)} · {new Date(e.at).toLocaleDateString('nb-NO', { day: 'numeric', month: 'short' })}
                        </span>
                      </div>
                      {theirs.map((r, i) => (
                        <div key={i} className="log-reaction">
                          {r.emoji} {r.phrase !== null ? `«${PHRASES[r.phrase] ?? ''}»` : ''}
                        </div>
                      ))}
                      {myReaction ? (
                        <div className="log-reaction mine">
                          Du: {myReaction.emoji} {myReaction.phrase !== null ? `«${PHRASES[myReaction.phrase] ?? ''}»` : ''}
                        </div>
                      ) : reacting === e.id ? (
                        <ReactionPicker
                          onPick={(emoji, phrase) => {
                            setReacting(null);
                            online.react(profile, e.id, emoji, phrase).then(refresh, (err: unknown) => setMessage(err instanceof Error ? err.message : String(err)));
                          }}
                          onCancel={() => setReacting(null)}
                        />
                      ) : (
                        <button className="link" onClick={() => setReacting(e.id)}>
                          Reager
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>

            <section className="panel wide">
              <h2>Kontoen</h2>
              <p className="dim small">
                {status.email
                  ? `Koblet til ${status.email}.`
                  : 'Du spiller med en anonym konto på denne enheten. Legg inn en e-post for å kunne logge inn igjen hvis enheten byttes. (Valgfritt – be en voksen gjøre det.)'}
              </p>
              {!status.email && (
                <div className="row-input">
                  <input className="text-input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="voksen@epost.no" />
                  <button
                    className="go"
                    disabled={!email.includes('@')}
                    onClick={() =>
                      online.linkEmail(email).then(
                        () => setMessage('Sjekk e-posten for å bekrefte.'),
                        (e: unknown) => setMessage(e instanceof Error ? e.message : String(e)),
                      )
                    }
                  >
                    Lagre
                  </button>
                </div>
              )}
              <button
                className="secondary"
                onClick={() => {
                  if (window.confirm('Koble fra nettet på denne enheten? Slottene og spillerne her blir liggende.')) void online.disconnect();
                }}
              >
                Koble fra
              </button>
            </section>
          </>
        )}
      </div>
    </div>
  );
}

function ReactionPicker({ onPick, onCancel }: { onPick: (emoji: string, phrase: number | null) => void; onCancel: () => void }) {
  const [emoji, setEmoji] = useState<string | null>(null);
  return (
    <div className="reaction-picker">
      <div className="emoji-row">
        {REACTION_EMOJI.map((e) => (
          <button key={e} className={emoji === e ? 'on' : ''} onClick={() => setEmoji(e)}>
            {e}
          </button>
        ))}
      </div>
      {emoji && (
        <div className="phrase-list">
          <button onClick={() => onPick(emoji, null)}>Bare {emoji}</button>
          {PHRASES.map((p, i) => (
            <button key={i} onClick={() => onPick(emoji, i)}>
              {p}
            </button>
          ))}
        </div>
      )}
      <button className="link" onClick={onCancel}>
        Avbryt
      </button>
    </div>
  );
}
