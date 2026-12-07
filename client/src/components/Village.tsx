// Liste des vivants et des morts, avec ce que CE téléphone a le droit de savoir.

import { ROLE_NAMES, type MeView, type PlayerView } from '@lg/shared';

export function Village({ view, me, bots = [] }: { view: PlayerView; me: MeView | null; bots?: string[] }) {
  const day = view.day;
  return (
    <section className="village">
      <h2>Le village</h2>
      <ul className="players">
        {view.players.map((p) => {
          const tags: string[] = [];
          if (me?.teammates.includes(p.id)) tags.push('loup');
          if (me?.lover?.id === p.id) tags.push('♥');
          if (day?.raven === p.id) tags.push('accusé par le corbeau');
          if (day?.gagged === p.id) tags.push('bâillonné');
          if (p.noVote) tags.push('ne vote plus');
          return (
            <li key={p.id} className={p.alive ? '' : 'dead'}>
              <span className="player-name">
                {p.name}
                {me?.id === p.id && <span className="muted"> (toi)</span>}
              </span>
              {bots.includes(p.id) && <span className="badge robot">robot</span>}
              {tags.map((t) => (
                <span key={t} className="badge info">
                  {t}
                </span>
              ))}
              {p.role && <span className="badge">{ROLE_NAMES[p.role]}</span>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
