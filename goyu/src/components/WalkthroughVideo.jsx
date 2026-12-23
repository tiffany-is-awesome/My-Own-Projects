// "Watch the video": a 2½-minute walkthrough of Goyu (filmed on the real site, captions in boxes, no sound).
// The video file sits next to goyu.html on the site, so it isn't packed into the page and only loads when played.
// Big on every screen: the window uses nearly the whole screen, and "Full screen" turns a phone sideways where it can.
import { useRef, useState } from 'react';
import { Modal } from './common.jsx';

export const VIDEO_SRC = 'goyu-walkthrough.mp4';
export const POSTER_SRC = 'goyu-walkthrough.jpg';

export default function WalkthroughVideoButton({ className = 'btn sm' }) {
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const ref = useRef(null);
  async function fullScreen() {
    const v = ref.current;
    if (!v) return;
    try {
      if (v.requestFullscreen) await v.requestFullscreen();
      else if (v.webkitEnterFullscreen) v.webkitEnterFullscreen();   // iPhone
      await screen.orientation?.lock?.('landscape');                  // Android: turn sideways (ignored where not allowed)
    } catch { /* the browser said no: the video still plays in the window */ }
  }
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}>▶ Watch the video</button>
      {open && (
        <Modal title="How Goyu works" onClose={() => setOpen(false)} className="video-modal">
          {failed ? (
            <p className="small">The video couldn't load here. You can open it directly: <a href={VIDEO_SRC} target="_blank" rel="noopener noreferrer">goyu-walkthrough.mp4</a></p>
          ) : (
            <>
              <video ref={ref} className="walkthrough-video" src={VIDEO_SRC} poster={POSTER_SRC} controls autoPlay playsInline preload="metadata" onError={() => setFailed(true)}>
                Your browser can't play this video. <a href={VIDEO_SRC}>Download it</a> instead.
              </video>
              <div className="video-bar">
                <button type="button" className="btn sm accent" onClick={fullScreen}>⛶ Full screen</button>
                <span className="tiny">2½ minutes · no sound. On a phone, turn it sideways for the biggest picture.</span>
              </div>
            </>
          )}
          <p className="tiny" style={{ marginTop: 8 }}>Filmed on the real site, with sample clothes filled in for the tour. AI features are described, not shown, because the recording ran without AI.</p>
        </Modal>
      )}
    </>
  );
}
