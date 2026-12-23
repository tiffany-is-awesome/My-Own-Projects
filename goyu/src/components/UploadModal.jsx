import { useEffect, useRef, useState } from 'react';
import CameraCapture, { usesNativeCamera } from './CameraCapture.jsx';
import { Modal, useToast } from './common.jsx';
import { useStore } from '../store.jsx';
import { fingerprint } from '../photos.js';
import GarmentArt from './GarmentArt.jsx';
import { processUpload } from '../ai/tagger.js';
import { PHOTO_TIPS } from '../ai/photocheck.js';
import { tagGarment } from '../ai/stylist.js';
import ItemForm, { blankItem } from './ItemForm.jsx';
import { autofill, nameFor } from '../data/autofill.js';

const STEPS = ['Reading photo', 'Removing background', 'Reading colors', 'Tagging (category, fabric, season)'];

/** Makes a "messy" demo photo: a sweater lying on a bed sheet. */
async function samplePhoto() {
  const c = document.createElement('canvas');
  c.width = 600; c.height = 700;
  const x = c.getContext('2d');
  x.fillStyle = '#CDBFA8'; x.fillRect(0, 0, 600, 700);
  for (let i = 0; i < 2500; i++) { x.fillStyle = `rgba(${150 + Math.random() * 60},${130 + Math.random() * 50},${100 + Math.random() * 40},.18)`; x.fillRect(Math.random() * 600, Math.random() * 700, 3, 3); }
  x.translate(60, 70); x.scale(2.4, 2.4);
  x.fillStyle = '#2F6B4A';
  x.fill(new Path2D('M64 46 L86 38 Q100 50 114 38 L136 46 L156 74 L170 186 L150 190 L138 104 L138 210 L62 210 L62 104 L50 190 L30 186 L44 74 Z'));
  x.strokeStyle = 'rgba(0,0,0,.18)'; x.lineWidth = 1.5;
  for (let i = 0; i < 6; i++) { x.beginPath(); x.moveTo(78 + i * 9, 70); x.quadraticCurveTo(82 + i * 9, 140, 76 + i * 9, 205); x.stroke(); }
  const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9));
  return new File([blob], 'green-knit-sweater-on-bed.jpg', { type: 'image/jpeg' });
}

export default function UploadModal({ onClose, onSaved, ownerName, ownerId, startWithCamera = false }) {
  const { state } = useStore();
  const toast = useToast();
  const [phase, setPhase] = useState('pick'); // pick | working | review
  const [queue, setQueue] = useState([]);     // [{ key, file, state: 'waiting'|'working'|'done'|'failed', step, item, taggedBy, error }]
  const [sel, setSel] = useState(0);
  const [drag, setDrag] = useState(false);
  const [error, setError] = useState('');
  const inputRef = useRef();
  const cameraRef = useRef();
  const [camera, setCamera] = useState(() => startWithCamera && !usesNativeCamera());
  const openCamera = () => (usesNativeCamera() ? cameraRef.current?.click() : setCamera(true));
  // "Take a photo" on Home: on a phone, go straight to its camera (if the browser allows it from here; otherwise the
  // button inside does it)
  useEffect(() => { if (startWithCamera && usesNativeCamera()) cameraRef.current?.click(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const patch = (key, p) => setQueue((q) => q.map((x) => (x.key === key ? { ...x, ...p } : x)));
  // what's worth flagging about a photo: the on-device check, plus the AI's (if it ran). Kept on the job, not the piece.
  const AI_PROBLEM = { blurry: 'blurry', 'too dark': 'dark', 'washed out': 'bright', 'cut off': 'cutoff', 'several items': 'several' };
  function issuesFor(device = [], item) {
    const ids = new Set(device.map((i) => i.id));
    const out = [...device];
    const ai = item?.aiPhoto;
    if (ai && !ai.isClothing) out.unshift({ id: 'notclothing', ...PHOTO_TIPS.notclothing });
    if (ai?.problem && AI_PROBLEM[ai.problem] && !ids.has(AI_PROBLEM[ai.problem])) out.push({ id: AI_PROBLEM[ai.problem], ...PHOTO_TIPS[AI_PROBLEM[ai.problem]] });
    return out;
  }
  const clean = (it) => { const { photoIssues: _p, aiPhoto: _a, ...rest } = it; return rest; };

  async function runAll(fileList) {
    const files = [...(fileList || [])].filter((f) => f.type.startsWith('image/')).slice(0, 12);
    if (!files.length) { setError('Please choose one or more image files.'); return; }
    setError('');
    const jobs = files.map((file, i) => ({ key: Date.now() + '-' + i, file, state: 'waiting', step: 0 }));
    setQueue(jobs); setSel(0); setPhase('working');
    for (const job of jobs) await readOne(job);   // one at a time keeps the browser responsive and the AI within rate limits
    setPhase('review');
  }

  /** Retake: swap one photo for a new one and read it again, keeping the others. */
  async function retake(job, file) {
    if (!file) return;
    patch(job.key, { file, state: 'working', step: 0, issues: [], item: null, error: '', kept: false });
    await readOne({ ...job, file });
  }

  async function readOne(job) {
    {
      patch(job.key, { state: 'working' });
      try {
        const g0 = await processUpload(job.file, (label) => patch(job.key, { step: STEPS.indexOf(label) }));
        const device = g0.photoIssues || [];
        const g = clean(g0);
        g.id = 'u-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        g.status = 'available';
        if (g.cutout === 'kept-original') {
          // The cut-out failed, so the "image" is her whole original photo. Never send that without asking.
          patch(job.key, { state: 'done', item: g, taggedBy: '', needsConsent: true, issues: issuesFor(device) });
        } else {
          const blob = await (await fetch(g.image)).blob();
          const ai = await tagGarment(blob, g);
          // Gemini's reading wins; typical values for the type only fill what it left empty (often the occasions).
          if (ai?.garment) patch(job.key, { state: 'done', item: clean(autofill({ ...ai.garment, autoFields: [] })), taggedBy: ai.provider, sent: 'cut-out', issues: issuesFor(device, ai.garment) });
          else patch(job.key, { state: 'done', item: g, taggedBy: '', error: ai?.offline ? '' : ai?.error || '', issues: issuesFor(device) });
        }
      } catch {
        patch(job.key, { state: 'failed', error: 'This photo could not be read.' });
      }
    }
  }

  async function askWithFullPhoto(job) {
    patch(job.key, { asking: true });
    const blob = await (await fetch(job.item.image)).blob();
    const ai = await tagGarment(blob, job.item);
    if (ai?.garment) patch(job.key, { asking: false, needsConsent: false, item: clean(autofill({ ...ai.garment, cutout: 'kept-original', autoFields: [] })), taggedBy: ai.provider, sent: 'full photo', error: '', issues: issuesFor(job.issues || [], ai.garment) });
    else patch(job.key, { asking: false, error: ai?.error || 'Gemini is not available right now. Please fill in the details yourself.' });
  }

  function manual() {
    setQueue([{ key: 'manual', state: 'done', item: blankItem('top'), taggedBy: '', manual: true }]);
    setSel(0); setPhase('review');
  }

  const ready = queue.filter((x) => x.state === 'done' && x.item);
  const current = queue[sel];
  async function addAll() {
    // Nothing is required: a piece with no name gets one from its color and type.
    const items = ready.map((x) => ({ ...x.item, name: (x.item.name || '').trim() || nameFor(x.item) }));
    // The same photo twice (already in this closet, or picked twice now) is almost always an accident: skip it, and
    // offer "Add it anyway" for the rare real double (two identical shirts). Pieces added by hand are never skipped.
    const owner = ownerId || state.activeProfile;
    const fp = async (img) => (!img ? null : img.startsWith('wwphoto:') ? img.slice(8) : fingerprint(img).catch(() => null));
    const have = new Set((await Promise.all(state.garments.filter((g) => g.ownerId === owner && g.image).map((g) => fp(g.image)))).filter(Boolean));
    const keep = [], dup = [];
    for (const it of items) {
      const f = await fp(it.image);
      if (f && have.has(f)) dup.push(it);
      else { if (f) have.add(f); keep.push(it); }
    }
    if (keep.length) onSaved(keep); else onClose();
    if (dup.length) {
      const text = `${keep.length ? `Added ${keep.length}. ` : ''}Skipped ${dup.length} piece${dup.length > 1 ? 's' : ''} already in the closet (same photo).`;
      setTimeout(() => toast({ text, action: { label: 'Add it anyway', run: () => onSaved(dup) } }), 0);
    }
  }

  return (
    <Modal title={phase === 'review' ? (queue.length > 1 ? `Review ${ready.length} pieces` : 'Check the details') : 'Add pieces'} onClose={onClose} wide={phase !== 'pick'}>
      {phase === 'pick' && camera && <CameraCapture onDone={(files) => { setCamera(false); runAll(files); }} onCancel={() => setCamera(false)} />}
      {phase === 'pick' && !camera && (
        <>
          <p className="muted small" style={{ marginTop: 0 }}>Choose one photo or several at once (up to 12). Messy photos are fine: on a bed, a hanger or the floor. Each piece is cut out, its colors are measured, and the AI drafts the details for you to check.{ownerName && ownerName !== 'Me' ? <> These go into <b>{ownerName}</b>'s closet.</> : null}</p>
          <div
            className={'dropzone' + (drag ? ' drag' : '')}
            onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); runAll(e.dataTransfer.files); }}
          >
            <div className="label">Drop photos here</div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
              <button className="btn primary" onClick={() => inputRef.current.click()}>Choose photos</button>
              <button type="button" className="btn" onClick={openCamera}>📷 Take a photo</button>
            </div>
            <input ref={inputRef} type="file" accept="image/*" multiple hidden onChange={(e) => runAll(e.target.files)} />
            <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => runAll(e.target.files)} />
            <span className="tiny">Plain backgrounds give the cleanest cut-out.</span>
          </div>
          {error && <p className="small" style={{ color: 'var(--accent)' }}>{error}</p>}
          <div style={{ marginTop: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <button className="btn sm" onClick={manual}>Add without a photo</button>
            <button className="btn ghost sm" onClick={async () => runAll([await samplePhoto()])}>Test with a sample photo</button>
          </div>
        </>
      )}

      {phase === 'working' && (
        <>
          <span className="ai-badge">Reading {queue.length} photo{queue.length > 1 ? 's' : ''}</span>
          <div className="loading-bar"><i /></div>
          <ul className="steps">
            {queue.map((x, i) => (
              <li key={x.key} className={x.state === 'done' ? 'done' : x.state === 'working' ? 'now' : ''}>
                Photo {i + 1} · {x.state === 'working' ? (STEPS[x.step] || 'Asking the AI for details') : x.state === 'done' ? 'ready' : x.state === 'failed' ? 'could not be read' : 'waiting'}
              </li>
            ))}
          </ul>
          <p className="tiny"><b>On this device:</b> background removal, cropping and color reading. <b>Sent to Google Gemini</b> (through your Puter account, only if you've signed in to it): the cut-out of each piece, to suggest its details. If a cut-out fails, the photo is <b>not</b> sent unless you ask.</p>
        </>
      )}

      {phase === 'review' && current && (
        <div className="review">
          {queue.length > 1 && (
            <div className="review-list" role="tablist" aria-label="Uploaded pieces">
              {queue.map((x, i) => (
                <button key={x.key} role="tab" aria-selected={i === sel} className={'review-thumb' + (i === sel ? ' on' : '') + (x.state === 'failed' ? ' failed' : '')} onClick={() => setSel(i)} aria-label={`Piece ${i + 1}${x.issues?.length && !x.kept ? ': photo may need retaking' : ''}`}>
                  {x.item ? <GarmentArt item={x.item} /> : <span className="tiny">{x.state === 'working' ? '…' : 'Failed'}</span>}
                  {x.issues?.length > 0 && !x.kept && <span className="thumb-warn" aria-hidden="true">!</span>}
                </button>
              ))}
            </div>
          )}
          {current.state !== 'working' && current.issues?.length > 0 && !current.kept && (
            <div className="photo-check" role="alert">
              <b>This photo might need retaking</b>
              <ul>{current.issues.map((i) => <li key={i.id}><b>{/[?!.]$/.test(i.title) ? i.title : i.title + '.'}</b> {i.tip}</li>)}</ul>
              <div className="photo-check-actions">
                <label className="btn sm accent">📷 Retake or choose another photo
                  <input type="file" accept="image/*" hidden onChange={(e) => retake(current, e.target.files?.[0])} />
                </label>
                <button type="button" className="btn sm" onClick={() => patch(current.key, { kept: true })}>Keep it anyway</button>
                {current.issues.some((i) => i.id === 'notclothing' || i.id === 'nothing') && queue.length > 1 && <button type="button" className="btn sm ghost" onClick={() => { setQueue((q) => q.filter((x) => x.key !== current.key)); setSel(0); }}>Skip this one</button>}
              </div>
            </div>
          )}
          {current.state === 'working' ? (
            <div className="empty"><div className="loading-bar"><i /></div><p className="small">Reading the new photo…</p></div>
          ) : current.state === 'failed' ? (
            <div className="empty"><p className="small">{current.error} Try another photo, or add the piece without one.</p></div>
          ) : (
            <div className="confirm">
              <div>
                <div className="card-stage"><GarmentArt item={current.item} /></div>
                {current.item.image && <div className="swatches" style={{ marginTop: 10 }}><span className="swatch" style={{ background: current.item.colors[0].hex }} /> <span className="small">Color measured from your photo</span></div>}
                <p style={{ marginTop: 10 }}>
                  {current.manual ? <span className="tiny">Added by hand. Pick the type and color; the rest is filled in for you and is optional.</span>
                    : current.taggedBy ? <span className="ai-badge">Details suggested by {current.taggedBy}</span>
                    : <span className="tiny">The AI wasn't used, so only the color was measured. The type is a rough guess and the other details are placeholders: please check them.</span>}
                </p>
                {current.item.cutout === 'kept-original' && <p className="small" style={{ color: 'var(--warn)' }}>The piece couldn't be separated from the background, so your photo is kept exactly as taken. Please check the color, which may include some of the background. A plain, contrasting background gives a clean cut-out.</p>}
                {current.needsConsent && (
                  <div className="consent">
                    <p className="small">Your photo was <b>not</b> sent to the AI. You can ask Gemini to suggest the details from the <b>whole photo, including its background</b> (sent to Google through your Puter account), or fill them in yourself.</p>
                    <button className="btn sm" disabled={current.asking} onClick={() => askWithFullPhoto(current)}>{current.asking ? 'Asking Gemini…' : 'Ask Gemini using the whole photo'}</button>
                  </div>
                )}
                {current.sent && <p className="tiny">Sent to Gemini: the {current.sent}.</p>}
                {current.item.aiNote && <p className="small muted">“{current.item.aiNote}”</p>}
                {current.error && <p className="tiny" style={{ color: 'var(--warn)' }}>{current.error}</p>}
              </div>
              <div>
                <ItemForm item={current.item} onChange={(item) => patch(current.key, { item })} />
              </div>
            </div>
          )}
          <div style={{ display: 'flex', gap: 10, marginTop: 14, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
            {queue.length > 1 && current.state === 'done' && <button className="btn" onClick={() => { setQueue((q) => q.filter((x) => x.key !== current.key)); setSel(0); }}>Skip this one</button>}
            <button className="btn" onClick={() => setPhase('pick')}>Start over</button>
            <button className="btn primary" disabled={!ready.length} onClick={addAll}>
              {ready.length > 1 ? `Add all ${ready.length} to closet` : 'Add to closet'}
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}
