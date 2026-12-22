// "Watch the video": a 5-minute walkthrough of Goyu (filmed on the real site, captions in boxes, light piano).
// The video file sits next to goyu.html on the site, so it isn't packed into the page and only loads when played.
import { useState } from 'react';
import { Modal } from './common.jsx';

export const VIDEO_SRC = 'goyu-walkthrough.mp4';
export const POSTER_SRC = 'goyu-walkthrough.jpg';

export default function WalkthroughVideoButton({ className = 'btn sm' }) {
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}>▶ Watch the video</button>
      {open && (
        <Modal title="How Goyu works · 5-minute video" onClose={() => setOpen(false)} wide>
          {failed ? (
            <p className="small">The video couldn't load here. You can open it directly: <a href={VIDEO_SRC} target="_blank" rel="noopener noreferrer">goyu-walkthrough.mp4</a></p>
          ) : (
            <video className="walkthrough-video" src={VIDEO_SRC} poster={POSTER_SRC} controls autoPlay playsInline preload="metadata" onError={() => setFailed(true)}>
              Your browser can't play this video. <a href={VIDEO_SRC}>Download it</a> instead.
            </video>
          )}
          <p className="tiny" style={{ marginTop: 8 }}>Filmed on the real site with the demo closet. Music: an original, cheerful piano piece made for Goyu. AI features are described, not shown, because the recording ran without AI.</p>
        </Modal>
      )}
    </>
  );
}
