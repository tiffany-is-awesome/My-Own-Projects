// "How it's worn": the styling choices that fit these pieces (sleeves, tuck, jacket, trouser legs).
// Used in Family Looks and the outfit builder. Changing a choice changes the mannequin and the verdict.
import { stylingChoices } from '../data/styling.js';
import { stylingEffects } from '../ai/critic.js';

export default function HowWorn({ outfit, styling = {}, onChange, note, ctx }) {
  const choices = stylingChoices(outfit, styling);
  if (!choices.length) return null;
  // what these choices do to the rating, said plainly (the scores themselves may be hidden)
  const effects = ctx ? stylingEffects(outfit, styling, ctx) : [];
  return (
    <div className="styling-box">
      <span className="label">How it's worn</span>
      {choices.map((c) => (
        <div key={c.id} className="styling-row">
          <span className="small">{c.label}</span>
          <div className="chips">
            {c.options.map(([v, l]) => {
              const on = (styling[c.id] || c.options[0][0]) === v;
              return <button key={v} type="button" className={'chip' + (on ? ' on' : '')} aria-pressed={on} onClick={() => onChange({ ...styling, [c.id]: v })}>{l}</button>;
            })}
          </div>
        </div>
      ))}
      {effects.length > 0 && (
        <ul className="worn-effects" aria-live="polite">
          {effects.map((e, i) => <li key={i} className={e.delta > 0 ? 'up' : 'down'}><span aria-hidden="true">{e.delta > 0 ? '↑' : '↓'}</span> {e.text}</li>)}
        </ul>
      )}
      <p className="tiny">{note || 'Shown on the mannequin, followed in AI photos, and part of the verdict: tucking, rolling or buttoning can make an outfit better (or worse) for the day.'}</p>
    </div>
  );
}
