// 🧋 "Treat the developer to a milk tea": a discreet tip jar, same idea as Tiffo's.
// On Home and in the footer it shows nothing until CONFIG.GCASH_QR or CONFIG.TIP_URL is set. In Settings it is always
// there (inSettings); until a way to pay is set, it says so plainly instead of showing a button that goes nowhere.
import { useState } from 'react';
import { CONFIG } from '../config.js';
import { useStore } from '../store.jsx';
import { Modal } from './common.jsx';

export const tipsOn = () => !!(CONFIG.GCASH_QR || CONFIG.TIP_URL);

export default function TipJar({ compact = false, inSettings = false }) {
  const { state } = useStore();
  const [qr, setQr] = useState(false);
  if (!tipsOn() && !inSettings) return null;
  // Honest "time saved" line: only counts things she actually did in Goyu.
  const outfits = state.outfits.filter((o) => !o.demo).length + state.plans.length + state.history.length;
  return (
    <section className={'tip-card' + (compact ? ' compact' : '')} aria-label="Support the developer">
      <div className="tip-row">
        <span className="tip-donut" aria-hidden="true">🧋</span>
        <div>
          <b>Has Goyu made getting dressed easier? Treat the developer to a milk tea</b>
          <div className="small">{outfits > 0 ? `You've saved, planned or worn ${outfits} outfit${outfits > 1 ? 's' : ''} with Goyu. ` : ''}Goyu is free, with no ads. A treat is completely optional, and always appreciated.</div>
        </div>
      </div>
      {!tipsOn() && <p className="tip-soon tiny">Ways to send a treat are coming soon. Thank you for thinking of it!</p>}
      <div className="tip-actions">
        {CONFIG.GCASH_QR && <button className="btn sm tip-gcash" onClick={() => setQr(true)}><span className="g" aria-hidden="true">G</span> GCash / QR Ph</button>}
        {CONFIG.TIP_URL && <a className="btn sm primary" href={CONFIG.TIP_URL} target="_blank" rel="noopener noreferrer">💳 Card / PayPal</a>}
      </div>
      {qr && (
        <Modal title="🧋 Treat the developer" onClose={() => setQr(false)}>
          <div className="tip-qr">
            <p className="small muted">{CONFIG.GCASH_NAME ? `GCash · ${CONFIG.GCASH_NAME}` : 'GCash · Maya · any PH bank'}</p>
            <img src={CONFIG.GCASH_QR} alt="GCash / QR Ph code for tips" />
            <p className="tiny">Scan with GCash, Maya or your bank app (QR Ph). Any amount is appreciated. Thank you!</p>
          </div>
        </Modal>
      )}
    </section>
  );
}
