// Settings → How Goyu styles: the rulebook (readable, chapter by chapter) and Goyu's little brain.
import { useState } from 'react';
import { useStore } from '../store.jsx';
import { CHAPTERS, RULES } from '../ai/rulebook.js';
import { describeBrain } from '../ai/taste.js';
import { ConfirmButton, useToast } from './common.jsx';

export default function HowGoyuStyles() {
  const { brain, dispatch, profile } = useStore();
  const toast = useToast();
  const [open, setOpen] = useState(null);
  const seen = describeBrain(brain);
  const who = profile?.name && profile.name !== 'Me' ? `${profile.name}'s` : 'your';
  return (
    <section className="settings-sec" id="how-goyu-styles">
      <h2 className="h2">How Goyu styles</h2>
      <p className="small">Goyu is free and works without any AI service. Two things on this device choose and rate your outfits:
        its <b>rulebook</b> ({RULES.length} stylist rules about color, shape, weather, occasion and finishing touches) and its <b>little brain</b>,
        which learns {who} taste from what you wear, rate, save and pass over. Nothing about your clothes or photos is sent anywhere to do this.</p>

      <h3 className="h3" style={{ marginTop: 16 }}>The little brain</h3>
      {brain?.ready ? (
        <>
          <p className="small">It has learned from <b>{brain.real}</b> of {who} outfits. It can only nudge a little: it chooses between good outfits, but the weather, the occasion and the rulebook always come first.</p>
          {seen.likes.length > 0 && <p className="small">Leaning toward: {seen.likes.join(', ')}.</p>}
          {seen.less.length > 0 && <p className="small">Leaning away from: {seen.less.join(', ')}.</p>}
          {!seen.likes.length && !seen.less.length && <p className="small">No clear leanings yet.</p>}
          <ConfirmButton className="btn sm" label="Reset the little brain" confirmLabel="Click again to forget what it learned" onConfirm={() => { dispatch({ type: 'RESET_BRAIN', profileId: profile.id }); toast('The little brain starts fresh'); }} />
        </>
      ) : (
        <p className="small">Still listening: it starts nudging after {brain?.needed || 4} outfits you've worn, rated or saved{brain?.real ? ` (${brain.real} so far)` : ''}. Until then the rulebook styles on its own.</p>
      )}

      <h3 className="h3" style={{ marginTop: 18 }}>The rulebook</h3>
      <div className="rulebook">
        {CHAPTERS.map((c) => {
          const rules = RULES.filter((r) => r.chapter === c.id);
          const isOpen = open === c.id;
          return (
            <div key={c.id} className={'rulebook-ch' + (isOpen ? ' open' : '')}>
              <button type="button" className="rulebook-head" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : c.id)}>
                <span><b>{c.title}</b> <span className="tiny">· {rules.length} rule{rules.length > 1 ? 's' : ''}</span></span>
                <span aria-hidden="true">{isOpen ? '−' : '+'}</span>
              </button>
              {isOpen && (
                <div className="rulebook-body">
                  {c.intro && <p className="tiny">{c.intro}</p>}
                  <ol>{rules.map((r) => <li key={r.id}><b>{r.title}.</b> <span className="small">{r.why}</span></li>)}</ol>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
