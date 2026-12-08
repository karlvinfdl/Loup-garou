// Réglages de l'organisateur (sur l'appareil narrateur, dans la salle d'attente).

import {
  ROLE_NAMES,
  SPECIAL_ROLES,
  type DebateMinutes,
  type GameOptions,
  type PlayerView,
  type RoleId,
} from '@lg/shared';
import { roomClient } from '../lib/room';
import { useAction } from '../lib/useAction';

const DEBATE_CHOICES: DebateMinutes[] = [1, 2, 3, 5];
const MAX_WOLVES = 5;

export function NarratorSettings({ view }: { view: PlayerView }) {
  const { error, busy, act } = useAction();
  const options = view.options;
  const composition = view.composition;
  const set = (patch: Partial<GameOptions>) => void act(() => roomClient.send('room:options', patch));

  const specials = options.specialRoles ?? composition?.specials ?? [];
  const wolves = options.wolves ?? composition?.wolves ?? 1;
  const toggleRole = (role: RoleId) =>
    set({ specialRoles: specials.includes(role) ? specials.filter((r) => r !== role) : [...specials, role] });

  return (
    <section className="settings">
      <h2>Réglages</h2>

      <div className="setting">
        <p className="label">
          Rôles spéciaux {options.specialRoles === null && <span className="muted">(automatique)</span>}
        </p>
        <div className="chips">
          {SPECIAL_ROLES.map((role) => (
            <button
              key={role}
              className={`chip ${specials.includes(role) ? 'on' : ''}`}
              aria-pressed={specials.includes(role)}
              disabled={busy}
              onClick={() => toggleRole(role)}
            >
              {ROLE_NAMES[role]}
            </button>
          ))}
        </div>
      </div>

      <div className="setting row-setting">
        <p className="label">
          Loups {options.wolves === null && <span className="muted">(auto)</span>}
        </p>
        <div className="stepper">
          <button disabled={busy || wolves <= 1} onClick={() => set({ wolves: wolves - 1 })} aria-label="Un loup de moins">
            −
          </button>
          <span className="value">{wolves}</span>
          <button disabled={busy || wolves >= MAX_WOLVES} onClick={() => set({ wolves: wolves + 1 })} aria-label="Un loup de plus">
            +
          </button>
        </div>
      </div>

      <Choice
        label="Cartes secrètes"
        value={options.secretCards}
        choices={[
          ['none', 'Aucune'],
          ['screen', 'Sur l’écran'],
        ]}
        onChange={(secretCards) => set({ secretCards })}
        disabled={busy}
      />
      <Choice
        label="Voyante"
        value={options.seerMode}
        choices={[
          ['phone', 'Voit sur son téléphone'],
          ['real', 'Ouvre les yeux en vrai'],
        ]}
        onChange={(seerMode) => set({ seerMode })}
        disabled={busy}
      />
      <Choice
        label="Expliquer les règles et les personnages"
        value={options.explainRules ? 'on' : 'off'}
        choices={[
          ['off', 'Non'],
          ['on', 'Oui, au début'],
        ]}
        onChange={(v) => set({ explainRules: v === 'on' })}
        disabled={busy}
      />
      <Choice
        label="Événements surprises (orage, fête, éclipse…)"
        value={options.events ? 'on' : 'off'}
        choices={[
          ['off', 'Non'],
          ['on', 'Oui'],
        ]}
        onChange={(v) => set({ events: v === 'on' })}
        disabled={busy}
      />
      <Choice
        label="Durée du débat"
        value={String(options.debateMinutes)}
        choices={DEBATE_CHOICES.map((m) => [String(m), `${m} min`] as const)}
        onChange={(m) => set({ debateMinutes: Number(m) as DebateMinutes })}
        disabled={busy}
      />

      {(options.specialRoles !== null || options.wolves !== null) && (
        <button className="link" disabled={busy} onClick={() => set({ specialRoles: null, wolves: null })}>
          Revenir à la composition automatique
        </button>
      )}
      {error && <p className="error">{error}</p>}
    </section>
  );
}

interface ChoiceProps<T extends string> {
  label: string;
  value: T;
  choices: ReadonlyArray<readonly [T, string]>;
  onChange: (value: T) => void;
  disabled: boolean;
}

function Choice<T extends string>({ label, value, choices, onChange, disabled }: ChoiceProps<T>) {
  return (
    <div className="setting">
      <p className="label">{label}</p>
      <div className="segmented" role="radiogroup" aria-label={label}>
        {choices.map(([v, text]) => (
          <button key={v} role="radio" aria-checked={v === value} className={v === value ? 'on' : ''} disabled={disabled} onClick={() => onChange(v)}>
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}
