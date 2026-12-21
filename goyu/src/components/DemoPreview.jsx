// An optional peek at what Goyu does, using sample clothes. Nothing is added to anyone's closet.
import { useState } from 'react';
import { Modal } from './common.jsx';
import GarmentArt, { photoOf } from './GarmentArt.jsx';
import Stage from './Stage.jsx';
import { usePhotos } from '../data/photos.js';
import { DEMO_CLOSET, DEMO_OUTFITS } from '../data/closet.js';

const byId = Object.fromEntries(DEMO_CLOSET.map((g) => [g.id, g]));

export function DemoPreviewButton({ className = 'btn' }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className={className} onClick={() => setOpen(true)}>Take a quick look <span className="optional">optional</span></button>
      {open && <DemoPreview onClose={() => setOpen(false)} />}
    </>
  );
}

export default function DemoPreview({ onClose }) {
  const photos = usePhotos();
  const sample = DEMO_OUTFITS[0];
  const outfit = Object.fromEntries(Object.entries(sample.slots).map(([k, id]) => [k, id ? byId[id] : null]));
  const pieces = DEMO_CLOSET.slice(0, 8);
  const anyAi = pieces.some((g) => photoOf(g, photos).ai);
  return (
    <Modal title="A quick look at Goyu" onClose={onClose} wide>
      <div className="demo-preview">
        <p className="small" style={{ marginTop: 0 }}>This is how Goyu works, shown with <b>sample clothes</b>. They're only a preview: nothing here is added to your closet, and your closet stays empty until you add your own clothes.</p>
        <div className="demo-preview-grid">
          <div>
            <span className="label">1 · Your clothes, catalogued</span>
            <div className="demo-pieces">{pieces.map((g) => <div key={g.id} className="demo-piece"><GarmentArt item={g} /><span className="tiny">{g.name}</span></div>)}</div>
          </div>
          <div>
            <span className="label">2 · Outfits made from them</span>
            <div className="demo-outfit"><Stage outfit={outfit} mode="mannequin" compact /></div>
            <span className="tiny">{sample.name}</span>
          </div>
        </div>
        <div className="demo-note small">
          <b>About the sample photos:</b> {anyAi
            ? 'the sample pieces use AI-made product photos (marked "AI photo") or drawings made from each piece\'s details. Your own clothes will show your own photos.'
            : 'the sample pieces are drawn from each piece\'s details (color, fabric, shape). Your own clothes will show your own photos.'}
        </div>
        <p className="tiny">Prefer to try everything with sample clothes first? You can add the demo closet any time from Closet → Organize, and remove it in one tap.</p>
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}><button className="btn accent" onClick={onClose}>Got it</button></div>
      </div>
    </Modal>
  );
}
