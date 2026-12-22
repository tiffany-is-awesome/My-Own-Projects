// Two places, both kept per family member (name badges at the top switch whose it is):
//   Closet  · Clothes (All clothes · Insights · Organize) · Outfits (Saved · Builder · Inspiration · Worn)
//   Travel  · Calendar (plan days and trips, packing lists) · Lookbooks
// Old addresses (#/saved, #/lookbooks, #/builder, #/inspiration, #/calendar, #/history, #/insights) open the right place.
import { useStore } from '../store.jsx';
import { FamilyStrip, closetTitle } from '../components/Members.jsx';
import Closet from './Closet.jsx';
import Saved from './Saved.jsx';
import Calendar from './Calendar.jsx';
import History from './History.jsx';
import Insights from './Insights.jsx';
import DressingRoom from './DressingRoom.jsx';
import Inspiration from './Inspiration.jsx';
import { LookbookList } from './Lookbooks.jsx';
import { ProfileManager, LocationManager, DemoCloset } from './Settings.jsx';
import ForgottenNudge from '../components/ForgottenNudge.jsx';
import LatestLook from '../components/LatestLook.jsx';

// route → [place, tab, sub]
export const HUB = {
  closet: ['closet', 'clothes', 'all'], insights: ['closet', 'clothes', 'insights'], organize: ['closet', 'clothes', 'organize'],
  saved: ['closet', 'outfits', 'saved'], builder: ['closet', 'outfits', 'builder'], dressing: ['closet', 'outfits', 'builder'],
  inspiration: ['closet', 'outfits', 'inspiration'], history: ['closet', 'outfits', 'worn'],
  travel: ['travel', 'calendar', null], calendar: ['travel', 'calendar', null], lookbooks: ['travel', 'lookbooks', null],
};

export default function ClosetHub({ go, route = 'closet', initial = '' }) {
  const { state, profile, owned, outfitsOf, historyOf } = useStore();
  const [place, tab, sub] = HUB[route] || HUB.closet;
  const today = new Date().toISOString().slice(0, 10);
  const mine = (x) => x.profileId === profile.id;
  const n = {
    clothes: owned.length,
    saved: outfitsOf(profile.id).length,
    inspiration: state.inspirations.filter(mine).length,
    worn: historyOf(profile.id).length,
    plan: state.plans.filter((p) => mine(p) && p.date >= today).length,
    trips: state.trips.filter((t) => mine(t) && t.end >= today).length,
    lookbooks: state.catalogs.filter((c) => !c.profileId || c.profileId === profile.id).length,
  };
  const TABS = place === 'closet'
    ? [['clothes', '#/closet', 'Clothes', n.clothes], ['outfits', '#/saved', 'Outfits', n.saved]]
    : [['calendar', '#/calendar', 'Calendar', n.plan || null], ['lookbooks', '#/lookbooks', 'Lookbooks', n.lookbooks]];
  const SUBS = {
    clothes: [['all', '#/closet', 'All clothes', n.clothes], ['insights', '#/insights', 'Insights'], ['organize', '#/organize', 'Organize']],
    outfits: [['saved', '#/saved', 'Saved', n.saved], ['builder', '#/builder', 'Builder'], ['inspiration', '#/inspiration', 'Inspiration', n.inspiration], ['worn', '#/history', 'Worn', n.worn]],
  };
  const who = profile.id === 'p-me' || profile.name === 'Me' ? 'My' : `${profile.name}'s`;
  return (
    <div className={'page closet-hub ' + place}>
      <div className="hub-head">
        <div className="label">{place === 'closet' ? (profile.kind === 'child' ? 'Child\'s wardrobe' : 'Wardrobe') : 'Plans & trips'}{state.profiles.length > 1 ? ` · ${state.profiles.length} family members` : ''}</div>
        <h1 className="h1">{place === 'closet' ? closetTitle(profile) : `${who} Travel`}</h1>
      </div>
      <FamilyStrip />
      <div className="hub-tabs" role="tablist" aria-label={place === 'closet' ? 'In this closet' : 'Travel'}>
        {TABS.map(([id, href, label, count]) => (
          <a key={id} href={href} role="tab" aria-selected={tab === id} data-tab={id} className={'hub-tab' + (tab === id ? ' on' : '')}>
            {label}{count != null && <span className="hub-count">{count}</span>}
          </a>
        ))}
      </div>
      {SUBS[tab] && (
        <div className="hub-sub chips" role="tablist" aria-label={TABS.find((t) => t[0] === tab)[2]}>
          {SUBS[tab].map(([id, href, label, count]) => (
            <a key={id} href={href} role="tab" aria-selected={sub === id} data-sub={id} className={'chip' + (sub === id ? ' on' : '')}>{label}{count != null ? ` ${count}` : ''}</a>
          ))}
        </div>
      )}
      {sub === 'all' && owned.length > 0 && <ForgottenNudge go={go} />}
      {sub === 'all' && owned.length > 0 && <LatestLook profile={profile} go={go} />}
      {sub === 'all' && <Closet key={(initial || 'all') + profile.id} go={go} initial={initial} embedded />}
      {sub === 'insights' && <Insights go={go} embedded />}
      {sub === 'organize' && (
        <div className="hub-body organize">
          <section className="settings-sec"><ProfileManager /></section>
          <section className="settings-sec"><LocationManager /></section>
          <section className="settings-sec"><DemoCloset /></section>
        </div>
      )}
      {sub === 'saved' && <Saved go={go} embedded />}
      {sub === 'builder' && <DressingRoom go={go} embedded />}
      {sub === 'inspiration' && <Inspiration go={go} embedded />}
      {sub === 'worn' && <History go={go} embedded />}
      {tab === 'calendar' && <Calendar go={go} embedded />}
      {tab === 'lookbooks' && <LookbookList go={go} embedded />}
    </div>
  );
}
