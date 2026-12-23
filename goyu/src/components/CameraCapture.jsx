// Taking photos of clothes with the device's camera.
// Phones: the browser's own camera (best quality, with its own focus and flash). Computers: browsers ignore that
// request and only open a file picker, so a live camera view is shown here instead, and you snap as many as you like.
import { useEffect, useRef, useState } from 'react';

/** Phones and tablets open their own camera app from a file input; computers need a live view. */
export const usesNativeCamera = () => {
  try { return window.matchMedia('(pointer: coarse)').matches || !navigator.mediaDevices?.getUserMedia; } catch { return true; }
};

export default function CameraCapture({ onDone, onCancel, max = 12 }) {
  const video = useRef(null);
  const stream = useRef(null);
  const [shots, setShots] = useState([]);      // [{ file, url }]
  const [status, setStatus] = useState('starting'); // starting | live | denied | none
  const [flash, setFlash] = useState(false);

  useEffect(() => {
    let alive = true;
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1440 } }, audio: false })
      .then((s) => {
        if (!alive) { s.getTracks().forEach((t) => t.stop()); return; }
        stream.current = s;
        if (video.current) { video.current.srcObject = s; video.current.play().catch(() => {}); }
        setStatus('live');
      })
      .catch((e) => { if (alive) setStatus(e?.name === 'NotAllowedError' || e?.name === 'SecurityError' ? 'denied' : 'none'); });
    return () => { alive = false; stream.current?.getTracks().forEach((t) => t.stop()); };
  }, []);
  useEffect(() => () => shots.forEach((s) => URL.revokeObjectURL(s.url)), []); // eslint-disable-line react-hooks/exhaustive-deps

  function snap() {
    const v = video.current;
    if (!v || !v.videoWidth || shots.length >= max) return;
    const c = document.createElement('canvas');
    c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext('2d').drawImage(v, 0, 0);
    c.toBlob((blob) => {
      if (!blob) return;
      const file = new File([blob], `camera-${Date.now()}.jpg`, { type: 'image/jpeg' });
      setShots((s) => [...s, { file, url: URL.createObjectURL(blob) }]);
    }, 'image/jpeg', 0.92);
    setFlash(true); setTimeout(() => setFlash(false), 180);
  }
  const remove = (i) => setShots((s) => { URL.revokeObjectURL(s[i].url); return s.filter((_, k) => k !== i); });
  const stop = () => stream.current?.getTracks().forEach((t) => t.stop());

  if (status === 'denied' || status === 'none') {
    return (
      <div className="camera-box camera-off">
        <p className="small"><b>{status === 'denied' ? 'The camera is blocked for this site.' : 'No camera was found.'}</b> {status === 'denied' ? 'Allow camera access in the browser (the icon in the address bar), then try again, or choose photos instead.' : 'Choose photos from this device instead.'}</p>
        <button type="button" className="btn" onClick={onCancel}>Back</button>
      </div>
    );
  }
  return (
    <div className="camera-box">
      <div className={'camera-view' + (flash ? ' flash' : '')}>
        <video ref={video} playsInline muted aria-label="Camera view" />
        {status === 'starting' && <span className="camera-wait small">Starting the camera… (your browser may ask first)</span>}
      </div>
      <p className="tiny muted" style={{ margin: '8px 0' }}>One piece at a time, laid flat or on a hanger. Plain backgrounds give the cleanest cut-out.</p>
      <div className="camera-actions">
        <button type="button" className="btn ghost" onClick={() => { stop(); onCancel(); }}>Cancel</button>
        <button type="button" className="btn primary camera-snap" onClick={snap} disabled={status !== 'live' || shots.length >= max} aria-label="Take photo">◉ Take photo</button>
        <button type="button" className="btn accent" disabled={!shots.length} onClick={() => { stop(); onDone(shots.map((s) => s.file)); }}>
          {shots.length ? `Use ${shots.length} photo${shots.length > 1 ? 's' : ''}` : 'Use photos'}
        </button>
      </div>
      {shots.length > 0 && (
        <div className="camera-shots" aria-label="Photos taken">
          {shots.map((s, i) => (
            <span key={s.url} className="camera-shot"><img src={s.url} alt={`Photo ${i + 1}`} /><button type="button" aria-label={`Remove photo ${i + 1}`} onClick={() => remove(i)}>×</button></span>
          ))}
        </div>
      )}
    </div>
  );
}
