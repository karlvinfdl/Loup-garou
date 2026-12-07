// Grille de gros boutons pour choisir un joueur.

import type { PlayerId, PublicPlayer } from '@lg/shared';

interface Props {
  players: PublicPlayer[];
  /** Joueurs qu'on peut choisir. */
  choices: PlayerId[];
  selected: PlayerId[];
  onPick: (id: PlayerId) => void;
  disabled?: boolean;
  /** Petite ligne sous un prénom (ex. « Léa, Tom » pour les choix des autres loups). */
  notes?: Record<PlayerId, string>;
  danger?: boolean;
}

export function PlayerPicker({ players, choices, selected, onPick, disabled, notes = {}, danger }: Props) {
  const list = choices.map((id) => players.find((p) => p.id === id)).filter((p): p is PublicPlayer => !!p);
  return (
    <ul className={`picker ${danger ? 'danger' : ''}`}>
      {list.map((p) => {
        const isSelected = selected.includes(p.id);
        return (
          <li key={p.id}>
            <button
              className={isSelected ? 'selected' : ''}
              aria-pressed={isSelected}
              disabled={disabled}
              onClick={() => onPick(p.id)}
            >
              <span className="player-name">{p.name}</span>
              {notes[p.id] && <span className="pick-note">{notes[p.id]}</span>}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export const nameOf = (players: PublicPlayer[], id: PlayerId | null | undefined): string =>
  (id && players.find((p) => p.id === id)?.name) || '?';
