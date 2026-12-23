// "Worn" view: the outfit dressed on a front-facing studio mannequin (400×500).
// Unlike the flat-lay renders, every piece here is drawn to fit the body:
// shoulders, sleeves down the arms, trousers from the waist, shoes on the feet,
// a tote in the hand, a crossbody across the chest, a scarf around the neck.
// Pieces with only a photo (your uploads, Gemini photos) are placed as cut-outs on top.
import { cleanStyling, fastening } from '../data/styling.js';
import { useId } from 'react';
import { shade } from '../ai/color.js';
import { Body, Defs, fabricFor } from './GarmentArt.jsx';

// Mirror a path left↔right around x = 200 (all our paths use absolute x y pairs).
const mirror = (d) => d.replace(/(-?\d+(?:\.\d+)?)[ ,](-?\d+(?:\.\d+)?)/g, (_, x, y) => `${+(400 - x).toFixed(2)} ${y}`);

// ── Mannequin (matte, faceless) ──────────────────────────────────────────────
// A store mannequin (faceless): smooth head, shaped limbs with elbows, knees and hands, a satin finish with light from the
// upper left, and a glass display base. Its outline matches the shapes the clothes are drawn to.
const LEG = 'M150 294 L200 296 L199 312 C198 338 196 360 193 382 C192 392 193 402 195 414 C197 432 194 450 190 466 L190 476 C190 480 187 482 183 482 L175 482 C171 482 168 480 168 476 L168 466 C163 450 159 432 159 414 C159 401 162 392 161 382 C158 358 153 330 150 294 Z';
const ARM = 'M152 110 C142 118 137 140 136 160 C135 170 134 176 133 184 C131 200 128 218 127 232 C126 236 128 239 131 239 L139 239 C141 238 142 236 142 233 L146 200 C148 186 150 176 152 166 C155 150 159 136 160 124 Z';
const HAND = 'M127 234 C122 241 120 251 122 260 C123 266 127 269 131 267 C136 264 138 257 139 250 L142 236 Z';
const FOOT = 'M168 474 C165 480 163 487 165 491 C167 495 188 496 192 492 C194 489 193 482 190 474 Z';
const TORSO = 'M144 124 C144 112 154 104 168 101 C182 99 192 100 200 100 C208 100 218 99 232 101 C246 104 256 112 256 124 C260 150 261 190 255 218 C251 236 252 252 256 272 C258 286 257 296 254 304 C250 312 214 315 200 322 C186 315 150 312 146 304 C143 296 142 286 144 272 C148 252 149 236 145 218 C139 190 140 150 144 124 Z';
const HEAD = 'M200 18 C184 18 174 31 174 49 C174 63 180 75 189 81 C193 84 197 86 200 86 C203 86 207 84 211 81 C220 75 226 63 226 49 C226 31 216 18 200 18 Z';

function Mannequin({ headScale = 1 }) {
  return (
    <g>
      <defs>
        <linearGradient id="mq-body" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#BDB5AA" /><stop offset=".22" stopColor="#E6E0D8" /><stop offset=".42" stopColor="#FBF9F6" /><stop offset=".7" stopColor="#E9E3DB" /><stop offset="1" stopColor="#B8AFA3" />
        </linearGradient>
        <linearGradient id="mq-limb" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#C2BAAF" /><stop offset=".35" stopColor="#F8F5F1" /><stop offset=".75" stopColor="#E2DBD2" /><stop offset="1" stopColor="#B3AA9E" />
        </linearGradient>
        <radialGradient id="mq-head" cx=".38" cy=".3" r=".78"><stop offset="0" stopColor="#FCFAF7" /><stop offset=".55" stopColor="#E9E3DB" /><stop offset=".85" stopColor="#CFC7BC" /><stop offset="1" stopColor="#B6ADA1" /></radialGradient>
        <linearGradient id="mq-rod" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#8E8A85" /><stop offset=".5" stopColor="#E8E6E3" /><stop offset="1" stopColor="#7E7A75" /></linearGradient>
        <radialGradient id="mq-base" cx=".5" cy=".4" r=".6"><stop offset="0" stopColor="#FFFFFF" stopOpacity=".9" /><stop offset="1" stopColor="#D9D5CF" stopOpacity=".9" /></radialGradient>
        <filter id="mq-soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="7" /></filter>
        <filter id="mq-ao" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="3.5" /></filter>
      </defs>
      {/* floor shadow, glass base and rod */}
      <ellipse cx="200" cy="497" rx="86" ry="8" fill="#000" opacity=".18" filter="url(#mq-soft)" />
      <ellipse cx="200" cy="495" rx="62" ry="6.5" fill="url(#mq-base)" stroke="#C9C3BB" strokeWidth=".8" />
      <rect x="198.3" y="318" width="3.4" height="176" rx="1.7" fill="url(#mq-rod)" />
      {/* legs and feet */}
      <path d={LEG} fill="url(#mq-limb)" />
      <path d={mirror(LEG)} fill="url(#mq-limb)" />
      <g fill="#FFFFFF" opacity=".32" filter="url(#mq-ao)">{/* knee and shin highlights */}
        <ellipse cx="176" cy="384" rx="5" ry="9" /><ellipse cx="224" cy="384" rx="5" ry="9" />
        <ellipse cx="173" cy="430" rx="3" ry="18" /><ellipse cx="221" cy="430" rx="3" ry="18" />
      </g>
      <path d={FOOT} fill="url(#mq-limb)" />
      <path d={mirror(FOOT)} fill="url(#mq-limb)" />
      {/* torso with soft shading where the body turns away */}
      <path d={TORSO} fill="url(#mq-body)" />
      <g fill="#8F8579" opacity=".16" filter="url(#mq-ao)">
        <path d="M150 112 C160 120 162 140 158 160 L150 150 Z" /><path d={mirror('M150 112 C160 120 162 140 158 160 L150 150 Z')} />
        <path d="M190 306 C194 318 206 318 210 306 C206 322 194 322 190 306 Z" />
        <path d="M160 212 C176 226 224 226 240 212 C236 222 222 232 200 232 C178 232 164 222 160 212 Z" />
      </g>
      <g fill="none" stroke="#A89F93" strokeOpacity=".4" strokeWidth="1.1" strokeLinecap="round">
        <path d="M172 112 C182 116 190 116 197 112" /><path d={mirror('M172 112 C182 116 190 116 197 112')} />
        <path d="M200 150 L200 196" strokeOpacity=".18" />
      </g>
      <ellipse cx="184" cy="140" rx="20" ry="16" fill="#FFFFFF" opacity=".22" filter="url(#mq-ao)" />
      {/* arms, hands */}
      <path d={ARM} fill="url(#mq-limb)" />
      <path d={mirror(ARM)} fill="url(#mq-limb)" />
      <path d={HAND} fill="url(#mq-limb)" />
      <path d={mirror(HAND)} fill="url(#mq-limb)" />
      <g fill="none" stroke="#A89F93" strokeOpacity=".45" strokeWidth="1" strokeLinecap="round">
        <path d="M138 241 C143 244 144 251 141 256" /><path d={mirror('M138 241 C143 244 144 251 141 256')} />
        <path d="M134 182 C137 180 141 180 143 183" /><path d={mirror('M134 182 C137 180 141 180 143 183')} />
      </g>
      {/* neck and head (children's heads are a little larger for their size) */}
      <g transform={headScale !== 1 ? `translate(200 102) scale(${headScale.toFixed(3)}) translate(-200 -102)` : undefined}>
        <path d="M189 78 C190 90 188 98 184 104 L216 104 C212 98 210 90 211 78 Z" fill="url(#mq-limb)" />
        <ellipse cx="200" cy="90" rx="11" ry="5" fill="#8F8579" opacity=".18" filter="url(#mq-ao)" />
        <path d={HEAD} fill="url(#mq-head)" />
        <ellipse cx="193" cy="34" rx="10" ry="6" fill="#FFFFFF" opacity=".4" filter="url(#mq-ao)" />
      </g>
    </g>
  );
}

// ── Shapes fitted to the mannequin ──────────────────────────────────────────
function torso(e = 0, hem = 268) {
  return `M${148 - e} 106 C${168 - e} 97 184 98 190 100 C194 110 206 110 210 100 C216 98 ${232 + e} 97 ${252 + e} 106 C${261 + e} 138 ${264 + e} 188 ${260 + e} 240 L${258 + e} ${hem - 6} C${258 + e} ${hem - 2} ${255 + e} ${hem} ${251 + e} ${hem} L${149 - e} ${hem} C${145 - e} ${hem} ${142 - e} ${hem - 2} ${142 - e} ${hem - 6} L${140 - e} 240 C${136 - e} 188 ${139 - e} 138 ${148 - e} 106 Z`;
}
const SLEEVE_LONG = 'M148 107 C137 118 131 148 127 188 L121 228 C120 234 125 237 131 236 L139 235 C143 234 145 231 145 227 L152 196 C156 170 160 146 162 128 Z';
const SLEEVE_SHORT = 'M148 107 C139 116 133 132 129 152 L147 160 C150 146 155 134 162 128 Z';
const both = (d) => `${d} ${mirror(d)}`;
// Sleeves rolled to the elbow, with the turned-back cuff drawn on top.
const SLEEVE_ROLLED = 'M148 107 C137 118 131 148 128 178 L151 184 C154 164 158 144 162 128 Z';
const CUFF = 'M125 172 L153 179 L150 193 L122 186 Z';
const OUTER_ROLLED = 'M142 104 C130 116 124 148 121 180 L149 188 C153 166 158 146 162 128 Z';
const OUTER_CUFF = 'M118 174 L151 182 L148 197 L115 189 Z';
// Which arms have the sleeve rolled. "left"/"right" are the wearer's own (the mannequin faces us, so their left is on our right).
const rolledArms = (sleeves) => ({ right: sleeves === 'rolled' || sleeves === 'right', left: sleeves === 'rolled' || sleeves === 'left' });
function Cuffs({ arms, d, c }) {
  return (
    <g fill={shade(c, -0.12)} stroke={shade(c, -0.45)} strokeOpacity=".5" strokeWidth=".8">
      {arms.right && <path d={d} />}
      {arms.left && <path d={mirror(d)} />}
    </g>
  );
}

/** Several fabric parts of one garment, drawn back-to-front so overlaps never cancel out. */
function Parts({ id, c, fab, parts, folds, lights, children }) {
  return parts.map((d, i) => (
    <Body key={i} part={String(i)} id={id} d={d} c={c} fab={fab} folds={i === parts.length - 1 ? folds : []} lights={i === parts.length - 1 ? lights : []}>
      {children}
    </Body>
  ));
}

function WornTop({ item, sleeves = 'down', hemAt }) {
  const id = 'w' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const c = item.colors?.[0]?.hex || '#999';
  const fab = fabricFor(item);
  const art = item.art;
  const loose = item.fit === 'oversized' ? 6 : item.fit === 'relaxed' ? 3 : 0;
  const hem = hemAt || (art === 'knit' ? 274 : art === 'tee' ? 266 : 270);
  const long = art !== 'tee';
  const arms = long ? rolledArms(sleeves) : { right: false, left: false };
  const sl = long ? SLEEVE_LONG : SLEEVE_SHORT;
  const parts = [arms.right ? SLEEVE_ROLLED : sl, mirror(arms.left ? SLEEVE_ROLLED : sl), torso(loose, hem)];
  const c2 = item.colors?.[1]?.hex;
  return (
    <g>
      <Defs id={id} c={c} fab={fab} />
      <Parts id={id} c={c} fab={fab} parts={parts}
        folds={['M158 150 Q166 200 160 250', 'M242 150 Q234 200 240 250', 'M176 240 Q200 250 224 240']}
        lights={['M196 120 Q202 180 198 250', 'M150 120 Q146 160 144 200']}>
        {art === 'stripe' && Array.from({ length: 15 }, (_, i) => <path key={i} d={`M100 ${120 + i * 11} Q200 ${123 + i * 11} 300 ${120 + i * 11}`} stroke={c2 || '#1F2A44'} strokeWidth="4.4" fill="none" opacity=".92" />)}
        {art === 'knit' && [170, 185, 200, 215, 230].map((x) => <path key={x} d={`M${x} 120 C${x + 5} 150 ${x - 5} 180 ${x} 210 C${x + 5} 235 ${x - 5} 250 ${x} 270`} stroke={shade(c, -0.3)} strokeOpacity=".45" strokeWidth="3" fill="none" />)}
        {(art === 'knit' || art === 'stripe' || art === 'turtleneck') && <rect x="130" y={hem - 12} width="140" height="12" fill={shade(c, -0.1)} opacity=".6" />}
        {art === 'shirt' && (
          <g>
            <line x1="200" y1="110" x2="200" y2={hem} stroke={shade(c, -0.35)} strokeOpacity=".6" />
            {[132, 162, 192, 222, 252].map((y) => <circle key={y} cx="203" cy={y} r="2" fill={shade(c, 0.3)} stroke={shade(c, -0.35)} strokeWidth=".5" />)}
            <rect x="166" y="138" width="16" height="16" fill="none" stroke={shade(c, -0.35)} strokeOpacity=".45" />
          </g>
        )}
      </Parts>
      <Cuffs arms={arms} d={CUFF} c={c} />
      {(art === 'tee' || art === 'stripe' || art === 'knit') && <path d="M190 100 C194 112 206 112 210 100" fill="none" stroke={shade(c, -0.25)} strokeWidth={art === 'knit' ? 4 : 2.5} strokeLinecap="round" />}
      {art === 'turtleneck' && (
        <g>
          <path d="M187 78 C194 76 206 76 213 78 L214 104 C206 108 194 108 186 104 Z" fill={`url(#${id}g)`} filter={`url(#${id}t)`} />
          {[190, 195, 200, 205, 210].map((x) => <line key={x} x1={x} y1="79" x2={x} y2="105" stroke={shade(c, -0.4)} strokeOpacity=".3" />)}
        </g>
      )}
      {art === 'shirt' && (
        <g fill={shade(c, 0.05)} stroke={shade(c, -0.4)} strokeOpacity=".5" strokeWidth=".8">
          <path d="M188 96 L200 116 L192 124 L180 104 Z" /><path d="M212 96 L200 116 L208 124 L220 104 Z" />
        </g>
      )}
    </g>
  );
}

/** The middle layer, over the top and under the jacket. A vest shows the shirt's collar and placket in its V;
 *  a sweater or cardigan covers the top, with a shirt collar drawn back on top of it. */
function WornMid({ item, top, sleeves = 'down' }) {
  const id = 'm' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const c = item.colors?.[0]?.hex || '#999';
  const fab = fabricFor(item);
  const collar = top?.art === 'shirt' && (
    <g fill={shade(top.colors?.[0]?.hex || '#eee', 0.05)} stroke={shade(top.colors?.[0]?.hex || '#eee', -0.4)} strokeOpacity=".5" strokeWidth=".8">
      <path d="M188 96 L200 116 L192 124 L180 104 Z" /><path d="M212 96 L200 116 L208 124 L220 104 Z" />
    </g>
  );
  if (item.art === 'vest') {
    const tailored = (item.formality || 2) >= 4 || /waistcoat|suit/i.test(`${item.name || ''} ${item.material || ''}`);
    const hem = 268;
    const d = tailored
      ? `M163 102 C172 99 184 99 190 101 L200 170 L210 101 C216 99 228 99 237 102 C240 122 247 140 256 152 C259 190 260 230 258 ${hem - 4} L226 ${hem + 10} L200 ${hem - 2} L174 ${hem + 10} L142 ${hem - 4} C140 230 141 190 144 152 C153 140 160 122 163 102 Z`
      : `M163 102 C172 99 184 99 190 101 L200 170 L210 101 C216 99 228 99 237 102 C240 122 247 140 256 152 C259 190 260 230 258 ${hem - 6} C258 ${hem - 2} 255 ${hem} 251 ${hem} L149 ${hem} C145 ${hem} 142 ${hem - 2} 142 ${hem - 6} C140 230 141 190 144 152 C153 140 160 122 163 102 Z`;
    const edge = shade(c, tailored ? -0.4 : -0.22);
    return (
      <g>
        <Defs id={id} c={c} fab={fab} />
        <Body id={id} d={d} c={c} fab={fab} folds={['M164 180 Q170 220 164 256', 'M236 180 Q230 220 236 256']} lights={['M186 180 Q190 220 188 256']}>
          {!tailored && <rect x="140" y={hem - 12} width="120" height="12" fill={shade(c, -0.1)} opacity=".65" />}
          {!tailored && [168, 232].map((x) => <path key={x} d={`M${x} 176 C${x + 4} 200 ${x - 4} 228 ${x} ${hem - 14}`} stroke={shade(c, -0.3)} strokeOpacity=".45" strokeWidth="3" fill="none" />)}
          {tailored && [184, 206, 228, 250].map((y) => <circle key={y} cx="200" cy={y} r="2.6" fill={shade(c, -0.5)} />)}
        </Body>
        <path d="M190 101 L200 170 L210 101" fill="none" stroke={edge} strokeWidth={tailored ? 1.3 : 4.5} strokeLinejoin="round" strokeLinecap="round" />
        <path d="M163 102 C160 122 153 140 144 152 M237 102 C240 122 247 140 256 152" fill="none" stroke={edge} strokeWidth={tailored ? 1.2 : 4} strokeLinecap="round" opacity=".9" />
        {collar}
      </g>
    );
  }
  // a sweater or cardigan worn as the layer: drawn like a top over the shirt
  return (
    <g>
      <WornTop item={{ ...item, art: 'knit', fit: item.fit || 'regular' }} sleeves={sleeves} hemAt={276} />
      {item.art === 'cardigan' && <g>
        <line x1="200" y1="108" x2="200" y2="276" stroke={shade(c, -0.4)} strokeOpacity=".55" strokeWidth="1.4" />
        {[150, 180, 210, 240].map((y) => <circle key={y} cx="204" cy={y} r="2.6" fill={shade(c, -0.55)} />)}
      </g>}
      {collar}
    </g>
  );
}

/** Trouser outline with its hem at y = H; `taper` narrows the hems (to slip into boots). */
function trouserPath(wide, H = 476, taper = 0) {
  const t = (H - 330) / 146;
  const oR = (wide ? 258 - 2 * t : 252 - 7 * t) - taper, iR = (wide ? 202 : 203) + taper / 2;
  const oL = 400 - oR, iL = 400 - iR;
  const top = wide ? 'M148 238 L252 238 C256 262 258 292 258 330' : 'M150 238 L250 238 C253 262 255 292 252 330';
  const back = wide ? 'L142 330 C142 292 144 262 148 238 Z' : 'L148 330 C145 292 147 262 150 238 Z';
  const crotch = wide ? 304 : 302;
  return `${top} L${oR} ${H - 6} C${oR} ${H - 2} ${oR - 3} ${H} ${oR - 7} ${H} L${iR + 5} ${H} C${iR + 2} ${H} ${iR} ${H - 2} ${iR} ${H - 6} L201 ${crotch} L199 ${crotch} L${iL} ${H - 6} C${iL} ${H - 2} ${iL - 2} ${H} ${iL - 5} ${H} L${oL + 7} ${H} C${oL + 3} ${H} ${oL} ${H - 2} ${oL} ${H - 6} ${back}`;
}
const LEG_HEM = { full: 476, cuffed: 462, rolled: 414, boots: 446 };

function WornBottom({ item, legs = 'full' }) {
  const id = 'w' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const c = item.colors?.[0]?.hex || '#999';
  const fab = fabricFor(item);
  const art = item.art;
  const wide = item.fit === 'relaxed' || item.fit === 'oversized';
  const d = art === 'skirt'
    ? 'M152 238 L248 238 C258 290 270 350 280 404 C281 408 278 411 274 411 C226 416 174 416 126 411 C122 411 119 408 120 404 C130 350 142 290 152 238 Z'
    : art === 'shorts'
      ? 'M148 238 L252 238 C255 262 258 292 260 334 C260 338 257 340 253 340 L208 340 C205 340 203 338 203 334 L201 300 L199 300 L197 334 C197 338 195 340 192 340 L147 340 C143 340 140 338 140 334 C142 292 145 262 148 238 Z'
      : trouserPath(wide, LEG_HEM[legs] || 476, legs === 'boots' ? 8 : 0);
  const trouser = art !== 'skirt' && art !== 'shorts';
  const H = trouser ? LEG_HEM[legs] || 476 : 476;
  // the turned-up cuff on each leg (cuffed: a neat turn-up; rolled: a few rolls up the calf)
  const band = legs === 'cuffed' ? 10 : legs === 'rolled' ? 15 : 0;
  const t = (H - 330) / 146, oR = (wide ? 258 - 2 * t : 252 - 7 * t), iR = wide ? 202 : 203;
  return (
    <g>
      <Defs id={id} c={c} fab={fab} />
      <Body id={id} d={d} c={c} fab={fab}
        folds={art === 'skirt' ? [] : [`M176 300 Q180 ${(300 + H) / 2} 174 ${H - 6}`, `M224 300 Q220 ${(300 + H) / 2} 226 ${H - 6}`, `M160 ${H - 36} Q176 ${H - 28} 192 ${H - 36}`, `M208 ${H - 36} Q224 ${H - 28} 240 ${H - 36}`]}
        lights={art === 'skirt' ? [] : ['M164 260 Q160 360 162 ' + (H - 16), 'M236 260 Q240 360 238 ' + (H - 16)]}>
        {art === 'skirt' && [130, 146, 162, 178, 194, 210, 226, 242, 258, 274].map((x, i) => (
          <path key={x} d={`M${200 + (x - 200) * 0.4} 248 L${x} 412`} stroke={i % 2 ? '#fff' : shade(c, -0.5)} strokeOpacity={i % 2 ? 0.14 : 0.3} strokeWidth="2.2" />
        ))}
        <rect x="140" y="238" width="120" height="10" fill={shade(c, -0.07)} />
        {art !== 'skirt' && <line x1="200" y1="248" x2="200" y2="290" stroke={shade(c, -0.4)} strokeOpacity=".5" />}
        {art === 'jeans' && <path d="M160 250 Q166 270 184 268 M240 250 Q234 270 216 268" fill="none" stroke="#C99A4B" strokeOpacity=".85" strokeDasharray="2 1.4" />}
        {art === 'trousers' && <g stroke="#fff" strokeOpacity=".16" strokeWidth="1.2"><line x1="176" y1="250" x2="174" y2={H - 2} /><line x1="224" y1="250" x2="226" y2={H - 2} /></g>}
      </Body>
      {trouser && band > 0 && (
        <g fill={shade(c, -0.14)} stroke={shade(c, -0.5)} strokeOpacity=".45" strokeWidth=".8">
          <path d={`M${400 - oR - 1} ${H - band} L${400 - iR + 1} ${H - band} L${400 - iR + 1} ${H} L${400 - oR - 1} ${H} Z`} />
          <path d={`M${iR - 1} ${H - band} L${oR + 1} ${H - band} L${oR + 1} ${H} L${iR - 1} ${H} Z`} />
          {legs === 'rolled' && <g fill="none" strokeOpacity=".35"><line x1={400 - oR} y1={H - band / 2} x2={400 - iR} y2={H - band / 2} /><line x1={iR} y1={H - band / 2} x2={oR} y2={H - band / 2} /></g>}
        </g>
      )}
    </g>
  );
}

function WornOuter({ item, sleeves = 'down', buttoned = false, fasten = 'button' }) {
  const id = 'w' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const c = item.colors?.[0]?.hex || '#999';
  const fab = fabricFor(item);
  const art = item.art;
  const hem = item.length === 'long' || art === 'coat' || art === 'trench' ? 404 : item.length === 'cropped' ? 254 : 284;
  const sleeve = 'M142 104 C130 116 124 148 120 188 L114 232 C113 239 119 242 126 241 L138 239 C142 238 145 235 145 231 L152 196 C156 170 160 146 162 128 Z';
  const flare = hem > 300 ? 128 : 136;
  const panel = `M142 103 C160 95 180 95 190 97 L197 150 L199 ${hem} L${flare + 6} ${hem} C${flare + 2} ${hem} ${flare} ${hem - 3} ${flare} ${hem - 7} L134 240 C129 186 133 134 142 103 Z`;
  const closed = art === 'puffer' || buttoned;
  const arms = rolledArms(sleeves);
  const body = `M142 103 C160 95 182 96 190 98 C194 106 206 106 210 98 C218 96 240 95 258 103 C267 134 271 186 266 240 L264 ${hem - 7} C264 ${hem - 3} 262 ${hem} 258 ${hem} L142 ${hem} C138 ${hem} 136 ${hem - 3} 136 ${hem - 7} L134 240 C129 186 133 134 142 103 Z`;
  const sr = arms.right ? OUTER_ROLLED : sleeve, sl = mirror(arms.left ? OUTER_ROLLED : sleeve);
  const parts = closed ? [sr, sl, body] : [sr, sl, mirror(panel), panel];
  return (
    <g>
      <Defs id={id} c={c} fab={fab} />
      <Parts id={id} c={c} fab={fab} parts={parts}
        folds={[`M160 160 Q168 ${hem / 2 + 80} 160 ${hem - 10}`, `M240 160 Q232 ${hem / 2 + 80} 240 ${hem - 10}`]}
        lights={['M176 120 Q172 200 170 ' + (hem - 20), 'M144 120 Q138 170 134 210']}>
        {art === 'puffer' && [130, 160, 190, 220, 250].filter((y) => y < hem - 10).map((y) => <path key={y} d={`M110 ${y} Q200 ${y + 5} 290 ${y}`} stroke={shade(c, -0.6)} strokeOpacity=".5" strokeWidth="2" fill="none" filter={`url(#${id}b)`} />)}
        {closed && <line x1="200" y1="104" x2="200" y2={hem} stroke={shade(c, -0.6)} strokeOpacity=".7" strokeWidth="1.4" />}
        {buttoned && fasten === 'button' && [130, 166, 202, 238].filter((y) => y < hem - 12).map((y) => <circle key={y} cx="204" cy={y} r="3" fill={shade(c, -0.55)} />)}
        {closed && fasten === 'zip' && (
          <g>
            <line x1="200" y1="104" x2="200" y2={hem} stroke={shade(c, -0.7)} strokeOpacity=".9" strokeWidth="2.6" strokeDasharray="1.6 1.4" />
            <rect x="196.5" y="112" width="7" height="13" rx="2" fill="#b9b9b9" stroke={shade(c, -0.7)} strokeWidth=".8" />
          </g>
        )}
        {art === 'trench' && <g><rect x="128" y="252" width="144" height="9" fill={shade(c, -0.06)} /><rect x="214" y="250" width="9" height="13" fill="none" stroke={shade(c, -0.45)} strokeWidth="1.4" /></g>}
        {art === 'cardigan' && [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((i) => <line key={i} x1={136 + i * 10} y1={hem - 10} x2={136 + i * 10} y2={hem} stroke={shade(c, -0.3)} strokeOpacity=".35" />)}
      </Parts>
      <Cuffs arms={arms} d={OUTER_CUFF} c={c} />
      {!closed && (
        <g>
          <path d="M190 97 L176 110 L194 176 L197 150 Z" fill={shade(c, 0.05)} stroke={shade(c, -0.4)} strokeOpacity=".4" strokeWidth=".7" />
          <path d={mirror('M190 97 L176 110 L194 176 L197 150 Z')} fill={shade(c, -0.08)} stroke={shade(c, -0.4)} strokeOpacity=".4" strokeWidth=".7" />
          {/* shadow the coat casts on what's underneath, along the opening */}
          <path d={`M197 150 L199 ${hem}`} stroke="#000" strokeOpacity=".18" strokeWidth="4" filter={`url(#${id}b)`} />
          <path d={mirror(`M197 150 L199 ${hem}`)} stroke="#000" strokeOpacity=".18" strokeWidth="4" filter={`url(#${id}b)`} />
          {(art === 'coat' || art === 'blazer' || art === 'trench' || art === 'cardigan') && [200, 236].filter((y) => y < hem - 12).map((y) => <circle key={y} cx="193" cy={y} r="3" fill={shade(c, -0.55)} />)}
        </g>
      )}
    </g>
  );
}

/** A jacket tied around the waist: the body hangs behind the hips, the sleeves wrap round and knot in front. */
function TiedBack({ item }) {
  const id = 'w' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const c = item.colors?.[0]?.hex || '#999';
  const fab = fabricFor(item);
  const d = 'M140 246 C170 240 230 240 260 246 C268 280 274 320 278 352 C240 362 160 362 122 352 C126 320 132 280 140 246 Z';
  return (<g><Defs id={id} c={c} fab={fab} /><Body id={id} d={d} c={shade(c, -0.12)} fab={fab} folds={['M150 270 Q146 310 140 350', 'M250 270 Q254 310 260 350']} lights={[]} /></g>);
}
function TiedFront({ item }) {
  const id = 'w' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const c = item.colors?.[0]?.hex || '#999';
  const fab = fabricFor(item);
  const wrap = 'M138 240 C160 246 180 252 196 258 L194 272 C176 266 156 260 136 256 Z';
  const tail = 'M192 262 C186 286 180 314 176 340 C175 345 180 347 186 345 C192 320 198 292 204 268 Z';
  return (
    <g>
      <Defs id={id} c={c} fab={fab} />
      <Parts id={id} c={c} fab={fab} parts={[wrap, mirror(wrap), tail, mirror(tail)]} folds={['M150 250 Q170 256 190 264']} lights={['M150 244 Q170 250 188 256']} />
      <ellipse cx="200" cy="265" rx="13" ry="10" fill={`url(#${id}g)`} filter={`url(#${id}t)`} />
      <ellipse cx="200" cy="265" rx="13" ry="10" fill="none" stroke={shade(c, -0.45)} strokeOpacity=".5" />
    </g>
  );
}

function Shoe({ cx, item, id, c }) {
  const art = item.art;
  const sole = art === 'sneaker' ? '#F2F0EC' : art === 'boot' ? '#262626' : shade(c, -0.45);
  const top = art === 'boot' ? 440 : art === 'loafer' ? 470 : art === 'sandal' ? 478 : 464;
  const upper = art === 'boot'
    ? `M${cx - 14} ${top} L${cx + 14} ${top} L${cx + 15} 474 C${cx + 18} 478 ${cx + 18} 482 ${cx + 17} 487 L${cx - 17} 487 C${cx - 18} 482 ${cx - 18} 478 ${cx - 15} 474 Z`
    : `M${cx - 17} 487 C${cx - 18} 478 ${cx - 14} ${top} ${cx} ${top} C${cx + 14} ${top} ${cx + 18} 478 ${cx + 17} 487 Z`;
  return (
    <g>
      {art !== 'sandal' && <path d={upper} fill={`url(#${id}g)`} filter={`url(#${id}t)`} />}
      {art !== 'sandal' && <path d={upper} fill={`url(#${id}h)`} />}
      {art === 'sandal' && <g stroke={c} strokeWidth="4" strokeLinecap="round"><path d={`M${cx - 13} 478 L${cx + 13} 478`} /><path d={`M${cx - 10} 485 L${cx + 10} 472`} /></g>}
      {art === 'sneaker' && [0, 1, 2].map((i) => <line key={i} x1={cx - 6} y1={470 + i * 4} x2={cx + 6} y2={470 + i * 4} stroke={shade(c, -0.3)} strokeWidth="1.4" />)}
      {art === 'loafer' && <rect x={cx - 8} y="474" width="16" height="3" rx="1" fill={shade(c, -0.3)} />}
      {fab_sheen(item) && <ellipse cx={cx - 6} cy={top + 14} rx="3" ry="9" fill="#fff" opacity=".14" />}
      <path d={`M${cx - 18} 486 L${cx + 18} 486 L${cx + 17} 492 C${cx + 17} 493 ${cx + 16} 494 ${cx + 14} 494 L${cx - 14} 494 C${cx - 16} 494 ${cx - 17} 493 ${cx - 17} 492 Z`} fill={sole} stroke="#000" strokeOpacity=".15" strokeWidth=".6" />
    </g>
  );
}
const fab_sheen = (item) => fabricFor(item).sheen > 0.3;

function WornShoes({ item }) {
  const id = 'w' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const c = item.colors?.[0]?.hex || '#999';
  const fab = fabricFor(item);
  return (
    <g>
      <Defs id={id} c={c} fab={fab} />
      <Shoe cx={178} item={item} id={id} c={c} />
      <Shoe cx={222} item={item} id={id} c={c} />
    </g>
  );
}

function WornDress({ item }) {
  const id = 'w' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const c = item.colors?.[0]?.hex || '#999';
  const c2 = item.colors?.[1]?.hex;
  const fab = fabricFor(item);
  const body = 'M156 104 C170 100 184 100 190 100 C194 110 206 110 210 100 C216 100 230 100 244 104 C254 130 256 180 250 236 C262 300 272 360 280 404 C281 408 278 411 274 411 C226 416 174 416 126 411 C122 411 119 408 120 404 C128 360 138 300 150 236 C144 180 146 130 156 104 Z';
  const sleeved = item.sleeve && item.sleeve !== 'sleeveless';
  const parts = sleeved ? [SLEEVE_SHORT, mirror(SLEEVE_SHORT), body] : [body];
  return (
    <g>
      <Defs id={id} c={c} fab={fab} />
      <Parts id={id} c={c} fab={fab} parts={parts}
        folds={['M170 260 Q160 330 150 404', 'M230 260 Q240 330 250 404', 'M200 250 Q198 330 200 410']}
        lights={['M186 120 Q190 180 186 230', 'M182 260 Q174 330 168 404']}>
        {item.pattern === 'floral' && Array.from({ length: 40 }, (_, i) => (
          <g key={i} transform={`translate(${130 + (i * 41) % 140} ${110 + Math.floor(i / 5) * 37 + (i % 2) * 9})`}>
            {[0, 72, 144, 216, 288].map((a) => <ellipse key={a} cx="0" cy="-3" rx="2" ry="3.4" fill={c2 || shade(c, 0.45)} transform={`rotate(${a})`} opacity=".85" />)}
            <circle r="1.3" fill={shade(c, -0.4)} />
          </g>
        ))}
        <path d="M150 236 C180 242 220 242 250 236" fill="none" stroke={shade(c, -0.35)} strokeOpacity=".45" strokeWidth="1.2" />
      </Parts>
      <path d="M190 100 C194 112 206 112 210 100" fill="none" stroke={shade(c, -0.3)} strokeWidth="2" />
    </g>
  );
}

function WornAccessory({ item }) {
  const id = 'w' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const c = item.colors?.[0]?.hex || '#999';
  const fab = fabricFor(item);
  if (item.art === 'hat') {
    const d = 'M146 48 C146 39 170 34 200 34 C230 34 254 39 254 48 C254 55 230 59 200 59 C170 59 146 55 146 48 Z M174 42 C174 20 186 10 200 10 C214 10 226 20 226 42 Z';
    return (
      <g>
        <Defs id={id} c={c} fab={fab} />
        <Body id={id} d={d} c={c} fab={fab} folds={['M160 50 Q200 58 240 50']} lights={['M184 22 Q194 14 210 16']}>
          <rect x="174" y="36" width="52" height="6" fill={shade(c, -0.3)} />
        </Body>
      </g>
    );
  }
  if (item.art === 'necklace') {
    return (
      <g fill="none">
        <path d="M188 100 C188 134 212 134 212 100" stroke={shade(c, -0.2)} strokeWidth="2" />
        <path d="M188 100 C188 134 212 134 212 100" stroke={shade(c, 0.4)} strokeWidth=".8" strokeDasharray="1.5 2.5" />
        <circle cx="200" cy="128" r="4" fill={c} stroke={shade(c, -0.35)} strokeWidth="1" />
      </g>
    );
  }
  if (item.art === 'belt') {
    return (
      <g>
        <Defs id={id} c={c} fab={fab} />
        <path d="M144 234 C180 240 220 240 256 234 L256 244 C220 250 180 250 144 244 Z" fill={`url(#${id}g)`} filter={`url(#${id}t)`} />
        <rect x="192" y="232" width="16" height="16" rx="2" fill="none" stroke="#B9A35A" strokeWidth="2.6" />
      </g>
    );
  }
  if (item.art === 'scarf') {
    const d = 'M182 90 C190 104 210 104 218 90 L222 104 C212 120 188 120 178 104 Z M186 110 L178 230 C178 233 180 235 183 235 L194 235 C196 235 197 233 197 231 L199 114 Z M206 112 L212 212 C212 215 214 216 217 216 L226 214 C228 213 229 211 228 208 L215 108 Z';
    return (
      <g>
        <Defs id={id} c={c} fab={fab} />
        <Body id={id} d={d} c={c} fab={fab} folds={['M190 130 Q188 180 186 228']} lights={['M182 120 Q180 170 180 220']} />
        <g stroke={c} strokeWidth="1.2">{[180, 183, 186, 189, 192, 195].map((x) => <line key={x} x1={x} y1="235" x2={x} y2="242" />)}{[214, 217, 220, 223, 226].map((x) => <line key={x} x1={x} y1="215" x2={x + 0.5} y2="222" />)}</g>
      </g>
    );
  }
  if (item.art === 'crossbody') {
    const d = 'M234 254 L276 254 C279 254 281 256 281 259 L281 292 C281 295 279 297 276 297 L234 297 C231 297 229 295 229 292 L229 259 C229 256 231 254 234 254 Z';
    return (
      <g>
        <Defs id={id} c={c} fab={fab} />
        <path d="M160 104 L238 256" stroke={shade(c, -0.2)} strokeWidth="4" strokeLinecap="round" />
        <path d="M160 104 L238 256" stroke="#000" strokeOpacity=".15" strokeWidth="7" filter={`url(#${id}b)`} />
        <Body id={id} d={d} c={c} fab={fab}>
          <path d="M229 254 L281 254 L281 276 C266 280 244 280 229 276 Z" fill={shade(c, 0.05)} />
        </Body>
        <rect x="250" y="273" width="9" height="7" rx="1" fill="#C9C6BE" />
      </g>
    );
  }
  // tote, held in the right hand
  const d = 'M246 252 L298 252 L304 322 C304 325 302 327 299 327 L245 327 C242 327 240 325 240 322 Z';
  return (
    <g>
      <Defs id={id} c={c} fab={fab} />
      <path d="M262 254 C262 232 282 232 282 254" fill="none" stroke={shade(c, -0.3)} strokeWidth="4" />
      <Body id={id} d={d} c={c} fab={fab} folds={['M256 262 Q258 292 254 322']} lights={['M276 262 Q280 292 278 322']} />
    </g>
  );
}

// Fallback placement for pieces that only have a photo (box: left, top, width, height in %).
// The mannequin is drawn at scale 0.9 for a standard adult. Smaller people are drawn smaller, standing on the same floor.
const FLOOR = 466;
const placeFor = (s) => ({ tx: (400 - 400 * s) / 2, ty: FLOOR - 500 * s });

/** size: 1 = a standard adult (175 cm); a child is drawn smaller. Defaults to a typical child size when child is set. */
export default function Worn({ outfit, photoFor, child = false, size, styling: asked = {} }) {
  const s = 0.9 * (size || (child ? 0.711 : 1));
  const { tx, ty } = placeFor(s);
  const o = outfit || {};
  const styling = cleanStyling(o, asked);   // only what fits these pieces (no rolled t-shirt sleeves)
  // Every piece is drawn on the mannequin, shaped to the body in its own colors, pattern and fabric, so it always fits
  // and every styling choice shows. (Photos are shown everywhere else: closet, lists, outfit cards.)
  const drawable = (k) => !!o[k];
  const acc = drawable('accessory') ? o.accessory : null;
  const under = acc && ['necklace', 'belt'].includes(acc.art); // worn under an open coat
  const isDressTop = o.top?.category === 'dress';
  // Styling choices (only drawn pieces can show them; photos are placed as taken).
  const tied = drawable('outer') && styling.jacket === 'waist';
  const outerOn = drawable('outer') && !tied;
  const tuck = !isDressTop && drawable('top') && drawable('bottom') ? styling.tuck || 'out' : 'out';
  const midOn = drawable('mid') && drawable('top');
  const midSleeved = midOn && o.mid.art !== 'vest';
  const topSleeves = outerOn || midSleeved ? 'down' : styling.sleeves || 'down';
  const mid = midOn && <WornMid item={o.mid} top={isDressTop ? null : o.top} sleeves={outerOn ? 'down' : styling.sleeves || 'down'} />;
  const top = drawable('top') && (isDressTop ? <WornDress item={o.top} /> : <WornTop item={o.top} sleeves={topSleeves} hemAt={tuck === 'in' ? 246 : undefined} />);
  const legs = styling.legs === 'boots' && o.shoes?.art !== 'boot' ? 'full' : styling.legs || 'full';
  const bottom = drawable('bottom') && !isDressTop && <WornBottom item={o.bottom} legs={legs} />;
  const shoes = drawable('shoes') && <WornShoes item={o.shoes} />;
  return (
    <>
      <svg className="stage-layer" viewBox="0 0 400 500" aria-label={child ? "Outfit on a child's mannequin" : 'Outfit on a studio mannequin'} role="img">
        <g transform={`translate(${tx.toFixed(1)} ${ty.toFixed(1)}) scale(${s.toFixed(3)})`}>
        {tied && <TiedBack item={o.outer} />}
        <Mannequin headScale={s < 0.85 ? Math.min(1.32, 1 + (0.85 - s) * 0.9) : 1} />
        {legs !== 'boots' && shoes}
        {tuck === 'in' ? <>{top}{bottom}</> : <>{bottom}{top}</>}
        {legs === 'boots' && shoes}
        {tuck === 'half' && <g clipPath="url(#front-tuck)">{bottom}</g>}
        {tuck === 'half' && <defs><clipPath id="front-tuck"><path d="M200 236 L262 236 L262 278 L200 262 Z" /></clipPath></defs>}
        {mid}
        {tied && <TiedFront item={o.outer} />}
        {under && <WornAccessory item={acc} />}
        {outerOn && <WornOuter item={o.outer} sleeves={styling.sleeves || 'down'} buttoned={styling.jacket === 'closed'} fasten={fastening(o.outer)} />}
        {drawable('bag') && <WornAccessory item={o.bag} />}
        {acc && !under && <WornAccessory item={acc} />}
        </g>
      </svg>
    </>
  );
}
