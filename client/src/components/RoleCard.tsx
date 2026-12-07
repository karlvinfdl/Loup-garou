// Carte de rôle illustrée : dos, puis face avec le prénom en bandeau.
// Mode « maintenir » : la face n'est visible que pendant l'appui (personne ne la voit par-dessus l'épaule).

import { useState } from 'react';
import { getRole, type PlayerId, type RoleId } from '@lg/shared';
import { CARD_BACK, roleImage } from '../lib/assets';
import { CAMP_LABELS } from '../lib/labels';

interface Props {
  role: RoleId;
  name: string;
  playerId?: PlayerId;
  /** true : appuyer pour voir ; false : toujours face visible. */
  hold?: boolean;
  /** Appelé la première fois que la carte est retournée. */
  onSeen?: () => void;
  small?: boolean;
}

export function RoleCard({ role, name, playerId, hold = false, onSeen, small = false }: Props) {
  const [pressed, setPressed] = useState(false);
  const def = getRole(role);
  const flipped = !hold || pressed;

  const press = (down: boolean) => {
    if (!hold) return;
    setPressed(down);
    if (down) onSeen?.();
  };

  return (
    <div
      className={`flip-card ${flipped ? 'flipped' : ''} ${small ? 'small' : ''} camp-${def.camp}`}
      onPointerDown={(e) => {
        if (!hold) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        press(true);
      }}
      onPointerUp={() => press(false)}
      onPointerCancel={() => press(false)}
      onContextMenu={(e) => e.preventDefault()}
      role={hold ? 'button' : undefined}
      aria-label={hold ? 'Maintiens pour retourner ta carte' : `${name} : ${def.name}`}
    >
      <div className="flip-inner">
        <div className="flip-face flip-back">
          <img src={CARD_BACK} alt="" draggable={false} />
          {hold && <span className="hold-hint">Maintiens pour retourner ta carte</span>}
        </div>
        <div className="flip-face flip-front">
          <img src={roleImage(role, playerId)} alt="" draggable={false} />
          <div className="card-banner">
            <span className="card-name">{name}</span>
            <span className="card-role">{def.name}</span>
            {!small && <span className="card-camp">{CAMP_LABELS[def.camp]}</span>}
            {!small && <span className="card-power">{def.power}</span>}
          </div>
        </div>
      </div>
    </div>
  );
}
