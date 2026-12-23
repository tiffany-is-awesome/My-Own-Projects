// One packing list for trips and trip lookbooks: grouped by person (for a family trip), then by kind of piece,
// with ticks that are kept and an "X of Y packed" line. Each piece is listed once, however many days it's worn.
import GarmentArt from './GarmentArt.jsx';
import { slotOf } from '../data/closet.js';

const KINDS = [
  ['top', 'Tops & dresses'], ['mid', 'Vests'], ['bottom', 'Bottoms'], ['outer', 'Layers'], ['shoes', 'Shoes'], ['bag', 'Bags'], ['accessory', 'Accessories'],
];

/** Count how often each piece is used across a set of slot maps: [{ g, n }], each piece once. */
export function countPieces(slotMaps, get) {
  const counts = new Map();
  for (const s of slotMaps) for (const id of Object.values(s || {})) if (id) counts.set(id, (counts.get(id) || 0) + 1);
  return [...counts.entries()].map(([id, n]) => ({ g: get(id), n })).filter((x) => x.g);
}

/**
 * groups: [{ key, title?, items: [{ g, n }], packed: string[], onToggle(id) }]
 * unit: what n counts ('day' or 'look').
 */
export default function PackingList({ groups, unit = 'day', onClear }) {
  const all = groups.flatMap((gr) => gr.items.map((x) => ({ id: x.g.id, done: gr.packed.includes(x.g.id) })));
  if (!all.length) return null;
  const done = all.filter((x) => x.done).length;
  return (
    <div className="packing-list">
      <div className="pack-progress" aria-live="polite">
        <span className="small"><b>{done}</b> of {all.length} packed{done === all.length ? ' · all set!' : ''}</span>
        <span className="pack-bar" aria-hidden="true"><i style={{ width: `${Math.round((done / all.length) * 100)}%` }} /></span>
        {done > 0 && onClear && <button className="btn ghost sm" onClick={onClear}>Clear ticks</button>}
      </div>
      {groups.filter((gr) => gr.items.length).map((gr) => (
        <section key={gr.key} className="pack-person">
          {gr.title && <h4 className="pack-who">{gr.title} <span className="tiny muted">{gr.items.filter((x) => gr.packed.includes(x.g.id)).length}/{gr.items.length}</span></h4>}
          {KINDS.map(([k, label]) => {
            const items = gr.items.filter((x) => slotOf(x.g) === k).sort((a, b) => b.n - a.n);
            if (!items.length) return null;
            return (
              <div key={k} className="pack-kind">
                <div className="label">{label}</div>
                <ul className="packing">
                  {items.map(({ g, n }) => (
                    <li key={g.id}>
                      <label>
                        <input type="checkbox" checked={gr.packed.includes(g.id)} onChange={() => gr.onToggle(g.id)} />
                        <span className="pack-name"><span className="mini pack-art"><GarmentArt item={g} /></span>{g.name}</span>
                        <span className="tiny">{n} {unit}{n > 1 ? 's' : ''}</span>
                      </label>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </section>
      ))}
    </div>
  );
}
