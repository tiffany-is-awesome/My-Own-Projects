// On each person's closet: their mannequin wearing their most recent outfit (last worn, else last planned or saved),
// sized by their height. From here: wear it again, or open it in the builder.
import Worn from './Worn.jsx';
import { photoOf } from './GarmentArt.jsx';
import { usePhotos } from '../data/photos.js';
import { sizeOf } from '../data/body.js';
import { useStore } from '../store.jsx';
import { useToast } from './common.jsx';

const nice = (d) => new Date(d + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
const hasPieces = (slots) => Object.values(slots || {}).some(Boolean);

export default function LatestLook({ profile, go }) {
  const { state, dispatch, resolve, outfitsOf, historyOf } = useStore();
  const photos = usePhotos();
  const toast = useToast();
  const today = new Date().toISOString().slice(0, 10);
  const me = profile.id === 'p-me' || profile.name === 'Me';
  const worn = historyOf(profile.id).filter((h) => hasPieces(h.slots)).sort((a, b) => (b.date || '').localeCompare(a.date || ''))[0];
  const planned = state.plans.filter((p) => p.profileId === profile.id && p.date >= today && hasPieces(p.slots)).sort((a, b) => a.date.localeCompare(b.date))[0];
  const saved = outfitsOf(profile.id).filter((o) => hasPieces(o.slots)).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))[0];
  const pick = worn ? { slots: worn.slots, title: 'Last worn', when: nice(worn.date), name: worn.name }
    : planned ? { slots: planned.slots, title: 'Next planned', when: nice(planned.date), name: planned.name }
    : saved ? { slots: saved.slots, title: 'Latest saved outfit', name: saved.name } : null;
  const outfit = pick ? resolve(pick.slots) : {};
  return (
    <section className="latest-look" aria-label={`${me ? 'Your' : `${profile.name}'s`} latest outfit`}>
      <div className="latest-fig">
        <div className="lineup-stage"><Worn outfit={outfit} size={sizeOf(profile)} child={profile.kind === 'child'} photoFor={(it) => photoOf(it, photos).src} /></div>
      </div>
      <div className="latest-text">
        {pick ? (
          <>
            <span className="label">{pick.title}{pick.when ? ` · ${pick.when}` : ''}</span>
            <b className="small">{pick.name || Object.values(outfit).filter(Boolean).map((g) => g.name).slice(0, 3).join(', ')}</b>
            <div className="latest-actions">
              <button className="btn sm" onClick={() => { dispatch({ type: 'LOG_WEAR', entry: { profileId: profile.id, slots: pick.slots } }); toast(`Logged: ${me ? 'you' : profile.name} wore it today`); }}>{worn ? 'Wear it again today' : 'Wear it today'}</button>
              <button className="btn sm ghost" onClick={() => { dispatch({ type: 'LOAD_DRAFT', draft: { slots: pick.slots, name: pick.name || '' } }); go('#/builder'); }}>Open in builder</button>
            </div>
          </>
        ) : (
          <>
            <span className="label">{me ? 'Your' : `${profile.name}'s`} mannequin</span>
            <span className="small">When {me ? 'you wear, plan or save' : `${profile.name} wears, plans or saves`} an outfit, the latest one is shown here.</span>
          </>
        )}
      </div>
    </section>
  );
}
