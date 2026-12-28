// Create an Outfit: choose → get 3 outfits → compare → save.
import ForgottenNudge from '../components/ForgottenNudge.jsx';
import { useEffect, useRef, useState } from 'react';
import { useStore, findSavedOutfit, wornToday } from '../store.jsx';
import { useToast } from '../components/common.jsx';
import GarmentArt from '../components/GarmentArt.jsx';
import { StylistLoader } from '../components/Motion.jsx';
import { ContextPicker, OutfitCard, Compare, DEFAULT_CHOICE, contextOf, toSlots, freshen, startChoice } from '../components/Choose.jsx';
import { styleWithAI } from '../ai/stylist.js';
import { isAvailable, missingForOutfit } from '../ai/generator.js';
import { useClaudeStatus } from '../ai/claude.js';
import { CATEGORY_LABEL } from '../data/closet.js';
import { DemoPreviewButton } from '../components/DemoPreview.jsx';

export function MissingNotice({ missing, go, name }) {
  const { dispatch, hasDemo } = useStore();
  return (
    <div className="empty">
      <p className="h2" style={{ marginBottom: 8 }}>{name ? `${name}'s closet` : 'Your closet'} needs a few more pieces first.</p>
      <p className="small">To build a complete outfit, add at least: <b>{missing.join(', ')}</b>. Suggestions only ever use clothes that are really in the closet.</p>
      <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
        <button className="btn primary" onClick={() => go('#/closet')}>Add clothes</button>
        {!hasDemo && <DemoPreviewButton />}
      </div>
    </div>
  );
}

export default function Create({ go, autoRun = false }) {
  const { state, dispatch, owned, profile, personal, brain } = useStore();
  const toast = useToast();
  const ai = useClaudeStatus();
  const [choice, setChoice] = useState(() => freshen(state.draft.choice) || startChoice());
  const [anchorId, setAnchorId] = useState('');
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState(null);       // { ctx, outfits, note, error, missing, unavailable }
  const [comparing, setComparing] = useState(false);
  const [saved, setSaved] = useState({});     // index → outfit id
  const [formOpen, setFormOpen] = useState(true);
  const resultsRef = useRef(null);
  const child = profile.kind === 'child';

  // Outfits show as soon as the page opens (when the closet has enough); change the details any time for new ones.
  useEffect(() => {
    if (autoRun) window.history.replaceState(null, '', '#/create');
    if (autoRun || !missingForOutfit(owned).length) run();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const anchorChoices = owned.filter(isAvailable);
  const anchor = anchorChoices.find((g) => g.id === anchorId) || null;

  async function run() {
    const ctx = { ...contextOf(choice), personal: personal.rated ? personal : null, brain: brain?.ready ? brain : null };
    setBusy(true); setRes(null); setComparing(false); setSaved({});
    try {
      const [r] = await Promise.all([styleWithAI({ ctx, pool: owned, anchor }), new Promise((ok) => setTimeout(ok, 650))]); // let the reveal animation breathe
      setRes({ ctx, ...r });
      if (r.outfits?.length) {
        setFormOpen(false);
        setTimeout(() => resultsRef.current?.scrollIntoView({ behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }), 60);
      }
    } catch (e) {
      setRes({ ctx, outfits: [], error: 'Something went wrong while building outfits. Please try again.' });
    } finally {
      setBusy(false);
    }
  }

  const savedOf = (i, r) => saved[i] || findSavedOutfit(state.outfits, toSlots(r.outfit), state.activeProfile)?.id;

  const skipRef = useRef(null); // the little brain: once per set, the shown outfits she passed over
  function noteSkips(i) {
    const list = res.outfits.slice(0, 3);
    if (skipRef.current === list || list.length < 2) return;
    skipRef.current = list;
    dispatch({ type: 'SKIP_OUTFITS', list: list.filter((_, j) => j !== i).map((r) => toSlots(r.outfit)) });
  }
  function save(i, favorite = false) {
    noteSkips(i);
    const r = res.outfits[i];
    const twin = findSavedOutfit(state.outfits, toSlots(r.outfit), state.activeProfile);
    if (twin) { setSaved((s) => ({ ...s, [i]: twin.id })); if (favorite && !twin.favorite) dispatch({ type: 'TOGGLE_FAVORITE', id: twin.id }); toast('Already in Saved Outfits'); return; }
    const id = 'o-' + Date.now().toString(36) + i;
    dispatch({ type: 'SAVE_OUTFIT', outfit: { id, name: r.name, slots: toSlots(r.outfit), context: res.ctx, stage: { mode: 'flatlay' }, favorite, why: r.why, source: r.source || 'rules' } });
    setSaved((s) => ({ ...s, [i]: id }));
    toast(favorite ? 'Saved as a favorite' : 'Saved to Saved Outfits');
  }

  function open(i) {
    const r = res.outfits[i];
    dispatch({ type: 'LOAD_DRAFT', draft: { slots: toSlots(r.outfit), name: r.name, context: res.ctx, choice } });
    go('#/builder');
  }

  const replace = (i, next) => setRes((x) => ({ ...x, outfits: x.outfits.map((o, k) => (k === i ? next : o)) }));

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <div className="label">{profile.name === 'Me' ? 'Your closet' : `${profile.name}'s closet`} · {owned.length} pieces</div>
          <h1 className="h1">Create an Outfit</h1>
        </div>
      </div>
      <ForgottenNudge go={go} />

      {!formOpen && res ? (
        <div className="ctx-summary" data-tour="create-form">
          <span className="small"><b>{res.ctx.occasionLabel}</b> · {res.ctx.weather} {res.ctx.tempC}°C{choice.style ? ` · ${choice.style}` : ''}{choice.prefs.length ? ` · ${choice.prefs.join(', ')}` : ''}{anchor ? ` · with the ${anchor.name}` : ''}</span>
          <span style={{ display: 'flex', gap: 8 }}>
            <button className="btn sm" onClick={() => setFormOpen(true)}>Change</button>
            <button className="btn sm accent" data-tour="create-go" onClick={run} disabled={busy}>{busy ? 'Styling…' : 'New ideas'}</button>
          </span>
        </div>
      ) : (
      <div className="create-form" data-tour="create-form">
        <ContextPicker value={choice} onChange={setChoice} />
        <div className="ctx-row"><span className="label">Wear this piece <span className="muted">(optional)</span></span>
          <div className="anchor-row">
            {anchor && <span className="mini" style={{ width: 40 }}><GarmentArt item={anchor} /></span>}
            <select className="select" value={anchorId} onChange={(e) => setAnchorId(e.target.value)} aria-label="Piece to include">
              <option value="">No, surprise me</option>
              {anchorChoices.map((g) => <option key={g.id} value={g.id}>{CATEGORY_LABEL[g.category]} · {g.name}</option>)}
            </select>
          </div></div>
        <div className="create-go">
          <button className="btn accent" data-tour="create-go" onClick={run} disabled={busy}>{busy ? 'Styling…' : res ? 'Get 3 new outfits' : 'Get 3 outfits'}</button>
          <span className="tiny">
            {ai.status === 'off' ? "Goyu's rulebook builds the outfits from your clothes' details, right here on your device, and its little brain leans toward what you like."
              : ai.status === 'ready' ? `${ai.name} picks the outfits from the details of your clothes (type, colors, fabric, warmth…), not by looking at your photos; the rules engine checks every one before you see it.`
              : ai.status === 'signin' ? 'Sign in (top right, free) to have Claude, the AI stylist, pick your outfits. Until then the rules engine builds them.'
              : 'The AI stylist is not available right now, so the rules engine builds the outfits.'}
          </span>
        </div>
      </div>
      )}
      {busy && <StylistLoader count={owned.filter(isAvailable).length} />}

      {res && !busy && (
        <>
          {res.missing?.length > 0 && <MissingNotice missing={res.missing} go={go} name={profile.name === 'Me' ? '' : profile.name} />}
          {res.unavailable && <div className="notice">The {res.unavailable.name} isn't available right now (marked as {res.unavailable.status}). Pick another piece, or mark it available in the closet.</div>}
          {res.error && <div className="notice warn">{res.error}</div>}
          {res.note && <div className="notice">{res.note}</div>}
          {res.ctx.personal && <p className="tiny">Personalized with {res.ctx.personal.rated} rated outfit{res.ctx.personal.rated > 1 ? 's' : ''} from your history.</p>}
          {res.outfits.length > 0 && (
            <>
              <div className="results-head" ref={resultsRef}>
                <h2 className="h2">{res.outfits.length === 1 ? 'Your outfit' : `${res.outfits.length} outfits for you`}</h2>
                {res.outfits.length > 1 && !comparing && <button className="btn sm" onClick={() => setComparing(!comparing)}>{comparing ? 'Back to cards' : `Compare ${res.outfits.length} side by side`}</button>}
              </div>
              {comparing ? (
                <Compare results={res.outfits} ctx={res.ctx} child={child} onClose={() => setComparing(false)}
                  savedIdx={Object.keys(saved).map(Number)} onPick={(i) => save(i, true)} />
              ) : (
                <div className="outfit-grid">
                  {res.outfits.map((r, i) => (
                    <OutfitCard key={i} index={i} result={r} ctx={res.ctx} pool={owned} child={child} woreToday={wornToday(state.history, toSlots(r.outfit), state.activeProfile)} saved={!!savedOf(i, r)} savedId={savedOf(i, r)}
                      onReplace={(n) => { replace(i, n); setSaved((s) => { const x = { ...s }; delete x[i]; return x; }); }}
                      onSave={() => save(i)} onOpen={() => open(i)}
                      onWore={() => { dispatch({ type: 'LOG_WEAR', entry: { slots: toSlots(r.outfit), context: res.ctx } }); toast('Added to Outfit History. Rate it there later.'); }} />
                  ))}
                </div>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
