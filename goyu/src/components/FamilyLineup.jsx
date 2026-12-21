// The whole family side by side on one floor: each person on a mannequin sized by their height, in their outfit and
// styling. Tap a person to change their outfit.
import Worn from './Worn.jsx';
import { photoOf } from './GarmentArt.jsx';
import { usePhotos } from '../data/photos.js';
import { sizeOf } from '../data/body.js';
import { verdictOf } from '../ai/critic.js';

export default function FamilyLineup({ members, onPick, picked, compact = false, extra = null }) {
  const photos = usePhotos();
  return (
    <div className={'lineup' + (compact ? ' compact' : '')} role={onPick ? 'group' : undefined} aria-label="The family together">
      {members.map((m) => {
        const v = m.critique ? verdictOf(m.critique) : null;
        const pieces = Object.values(m.outfit || {}).filter(Boolean).map((g) => g.id).join(',');
        const inner = (
          <>
            <div className="lineup-stage">
              <Worn outfit={m.outfit} size={sizeOf(m.profile)} child={m.profile.kind === 'child'} styling={m.styling || {}} photoFor={(it) => photoOf(it, photos).src} />
            </div>
            <span className="lineup-name">{m.profile.name}</span>
            {!compact && v && <span className={'lineup-verdict ' + v.tone}>{v.label}</span>}
          </>
        );
        return onPick
          ? <button key={m.profile.id} type="button" data-pieces={pieces} className={'lineup-fig' + (picked === m.profile.id ? ' on' : '')} onClick={() => onPick(m.profile.id)} aria-label={`Change ${m.profile.name}'s outfit`}>{inner}</button>
          : <div key={m.profile.id} data-pieces={pieces} className="lineup-fig">{inner}</div>;
      })}
      {extra}
    </div>
  );
}

/** An empty mannequin with a button: someone who still needs clothes, or "+ Add someone". */
export function GhostFigure({ name, action, onClick }) {
  return (
    <div className="lineup-fig ghost">
      <div className="lineup-stage"><Worn outfit={{}} photoFor={() => null} /><button type="button" className="btn sm ghost-action" onClick={onClick}>{action}</button></div>
      <span className="lineup-name">{name}</span>
    </div>
  );
}
