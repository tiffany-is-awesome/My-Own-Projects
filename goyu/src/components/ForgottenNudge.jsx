// "Haven't worn in a while": one forgotten piece at a time, with a one-tap way to build an outfit around it.
// Shown only once something has been logged as worn (otherwise every piece would look "forgotten").
// "Not today" hides it until tomorrow; the next day may suggest a different piece.
import { useMemo, useState } from 'react';
import { useStore } from '../store.jsx';
import GarmentArt from './GarmentArt.jsx';
import { forgottenPieces } from '../ai/insights.js';

const KEY = 'goyu.nudge';
const todayStr = () => new Date().toISOString().slice(0, 10);
const readSkip = () => { try { const v = JSON.parse(localStorage.getItem(KEY) || 'null'); return v?.date === todayStr() ? v : null; } catch { return null; } };

export default function ForgottenNudge({ go }) {
  const { owned, profile, historyOf } = useStore();
  const history = useMemo(() => historyOf(profile.id), [historyOf, profile.id]);
  const [skip, setSkip] = useState(readSkip);
  const pick = useMemo(() => {
    if (!history.length) return null;
    const list = forgottenPieces(owned, history).slice(0, 3);
    if (!list.length) return null;
    // rotate daily between the three longest-forgotten pieces
    const day = Math.floor(Date.now() / 86400000);
    return list[day % list.length];
  }, [owned, history]);
  if (!pick || skip) return null;
  const when = pick.daysSince !== null ? `Last worn ${pick.daysSince} days ago` : profile.name === 'Me' ? "You haven't worn it yet" : `${profile.name} hasn't worn it yet`;
  function notToday() {
    const v = { date: todayStr() };
    try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* private mode: hide for this visit only */ }
    setSkip(v);
  }
  return (
    <div className="nudge" role="note" aria-label="Haven't worn in a while">
      <span className="nudge-art"><GarmentArt item={pick.item} /></span>
      <div className="nudge-text">
        <span className="label">Haven't worn in a while</span>
        <b>{pick.item.name}</b>
        <span className="tiny muted">{when}</span>
      </div>
      <div className="nudge-actions">
        <button className="btn sm accent" onClick={() => go('#/style/' + encodeURIComponent(pick.item.id))}>Style it</button>
        <button className="btn sm ghost" onClick={notToday}>Not today</button>
      </div>
    </div>
  );
}
