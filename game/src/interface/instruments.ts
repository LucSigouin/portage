/** Pen drawings for the four jobs. Everything turns inside the same 460 × 196
 * sheet. CSS variables move the needles, crank and load without replacing the SVG. */
const repeat = (n: number, draw: (i: number) => string) => Array.from({ length: n }, (_, i) => draw(i)).join('');
const ink = '#293836';
const gold = '#e1b560';
const red = '#ae4128';
const cream = '#f9e6b7';
const svg = (drawing: string) =>
  `<svg viewBox="0 0 460 196" aria-hidden="true" fill="none" stroke="${ink}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">${drawing}</svg>`;
const ellipse = (x: number, y: number, rx: number, ry: number) =>
  `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" stroke="none" fill="#805f3c" opacity=".17"/>`;

function knob(x: number, r: number, turns = false) {
  return `<g transform="translate(${x} 137)">
    <circle cy="3" r="${r + 2}" fill="#462c23"/><circle r="${r}" fill="#394942"/>
    ${repeat(20, (i) => `<path d="M0 -${r - 1}v3" transform="rotate(${i * 18})" stroke="#7f8e7d" stroke-width="1"/>`)}
    <circle r="${r - 5}" fill="#273639"/>
    <path d="M-2 -${r - 3}h4l-2 13Z" fill="${cream}" stroke="none" ${turns ? 'class="iw-dial-hand"' : 'transform="rotate(-34)"'}/>
    <circle r="6" fill="${gold}"/></g>`;
}

const radio = svg(`
  ${ellipse(227, 177, 194, 10)}
  <path d="M56 171V23L75 11 400 13 418 24V161L405 175Z" fill="#e8b375"/>
  <path d="M56 172 51 25 405 25 406 176Z" fill="#9d5135" stroke-width="3"/>
  <path d="M405 25 418 24 418 163 406 176Z" fill="#653927"/>
  <path d="M59 31 398 32V169L60 167Z" stroke="#e6ad67" stroke-width="1.5"/>
  <rect x="70" y="44" width="115" height="111" rx="9" fill="#674932"/>
  <rect x="76" y="50" width="103" height="100" rx="6" fill="#362f28"/>
  ${repeat(16, (i) => `<path d="M${80 + i * 6.3} 52v96" stroke="#74523c" stroke-width="1.5"/>`)}
  ${repeat(9, (i) => `<path d="M76 ${57 + i * 10.6}h103" stroke="#c68d56" stroke-width="4"/>`)}
  <circle cx="127" cy="99" r="21" fill="${gold}"/><circle cx="127" cy="99" r="17" fill="#34534a"/>
  <path d="M116 99q10 3 22-1l-5 6h-12Z" fill="${cream}" stroke="none"/>
  <path d="M121 96q5-10 12 0" fill="${gold}" stroke="none"/>
  <rect x="197" y="41" width="191" height="63" rx="6" fill="#46362e"/>
  <rect x="202" y="46" width="181" height="52" rx="4" fill="${cream}"/>
  <path d="M209 75H376" stroke="#8b6438" stroke-width="1"/>
  ${repeat(41, (i) => `<path d="M${210 + i * 4.1} 74v-${i % 8 === 0 ? 11 : i % 2 === 0 ? 7 : 4}" stroke-width="1"/>`)}
  ${repeat(6, (i) => `<text x="${210 + i * 32.8}" y="61" fill="${ink}" stroke="none" font-size="10" text-anchor="middle">${i * 20}</text>`)}
  <path class="iw-tune-needle" d="M210 48V96m-3-46h6l-3 5Z" stroke="${red}" fill="${red}" stroke-width="2.5"/>
  <g transform="translate(210 86)">
    <path d="M0 0h164" stroke="#b89859" stroke-width="1"/>
    <path class="iw-signal" stroke="#16705f" stroke-width="2" vector-effect="non-scaling-stroke" d="M0 0H26l3-3 3 7 3-13 3 17 4-11 3 3H73l3-3 3 7 3-13 3 17 4-11 3 3H120l3-3 3 7 3-13 3 17 4-11 3 3H164"/>
  </g>
  ${knob(226, 20)}${knob(357, 25, true)}
  <rect x="261" y="122" width="55" height="30" rx="3" fill="#2d3831"/>
  ${repeat(3, (i) => `<circle class="iw-signal-light" cx="${272 + i * 16}" cy="137" r="5" stroke="#1d2a24"/>`)}
  ${repeat(4, (i) => `<circle cx="${i % 2 ? 396 : 64}" cy="${i < 2 ? 37 : 162}" r="2" fill="${gold}" stroke-width="1"/>`)}
`);

const sight = svg(`
  <path d="M15 118 64 96 83 103 115 74 160 103 314 87 349 102 371 86 434 114 448 123Z" stroke="none" fill="#9baca1"/>
  <path d="M13 134 65 112 108 124 147 109 310 119 349 126 399 110 445 131 415 133 428 141 41 139Z" fill="#50756a" stroke="none"/>
  <path d="M9 141 449 140 404 148 436 151 309 160 371 161 278 172H174L47 160 119 156 27 151 72 148Z" fill="#7e9fa2" stroke="none"/>
  ${repeat(9, (i) => `<path d="M${i % 2 ? 80 - i * 5 : 350 + i * 6} ${144 + i * 1.8}h${(10 - i) * 5}" stroke="#f9edce" stroke-width="1.2"/>`)}
  ${ellipse(230, 184, 105, 9)}
  <g transform="translate(230 96)">
   <circle cy="3" r="91" fill="#765332"/><circle r="91" fill="${gold}"/><circle r="84" fill="#4b4936"/>
   <circle r="79" fill="#f4e3bc"/>
   ${repeat(72, (i) => `<path transform="rotate(${i * 5})" d="M0-77v${i % 9 === 0 ? 11 : i % 3 === 0 ? 8 : 4}" stroke-width="${i % 9 === 0 ? 2 : 1}"/>`)}
   ${['N', 'E', 'S', 'W'].map((d, i) => `<text fill="${i === 0 ? red : ink}" stroke="none" text-anchor="middle" x="${[0, 58, 0, -58][i]}" y="${[-51, 6, 63, 6][i]}" font-size="17">${d}</text>`).join('')}
   ${repeat(8, (i) => `<path d="M-8 0 0 -${i % 2 ? 32 : 46} 8 0Z" transform="rotate(${45 * i})" stroke="#aa8c57" fill="${i % 2 ? '#e2ca96' : '#d2b77c'}" stroke-width=".9"/>`)}
   <g class="iw-site"><path d="M0 0V-91" stroke="${red}" stroke-dasharray="4 4"/><path d="M-10-93H10L0-78Z" fill="${red}" stroke="${red}"/>
   <circle cy="-61" r="6" fill="${red}" stroke="#fff2db"/></g>
   <g class="iw-sight-hand">
    <path d="M-6 56V-53L-9-67H-4L0-57 4-67H9L6-53V56Z" fill="${gold}"/>
    <path d="M0 48V-51" stroke="#933b26" stroke-width="1.4"/>
    <circle r="12" fill="#ae813d"/><circle r="6" fill="#edd390"/><path d="M-3 2 3-2"/>
   </g>
  </g>`);

const patch = svg(`
 ${ellipse(232, 164, 182, 11)}
 <path d="M12 27Q204 85 448 26L417 96Q402 142 344 154Q214 166 107 152Q60 147 46 109Z" fill="#c6814a" stroke-width="3"/>
 <path d="M32 63Q224 114 429 63L420 89Q220 129 42 90Z" fill="#e4b268" stroke="#5f4936"/>
 <path d="M12 27Q204 85 448 26" stroke="#613222" stroke-width="13"/>
 <path d="M12 24Q204 82 448 23" stroke="#ac4830" stroke-width="6"/>
 <path d="M44 97Q247 134 414 94M51 112Q242 143 408 110M74 132Q201 150 390 128" stroke="#824626" stroke-width="1.4"/>
 ${repeat(8, (i) => `<path d="M${65 + i * 47} ${48 + 14 * Math.sin((i * Math.PI) / 7)}q-4 49 5 ${83 + 10 * Math.sin((i * Math.PI) / 7)}" stroke="#633c28" stroke-width="6"/>`)}
 <path d="M127 95 149 88 160 105 190 102 207 116 229 104 233 111M301 75 312 85 308 96 320 105 306 118 319 129" stroke="#40271f" stroke-width="5"/>
 ${repeat(
   3,
   (i) => `<g transform="translate(${[145, 215, 312][i]} ${i === 1 ? 111 : 102}) rotate(${6 - i * 6})">
  ${i === 1 ? '' : '<path d="M6 17q-13 18-2 24 16 1 2-24Z" fill="#78a4ab"/>'}
  <g class="iw-strip-${i}">
    <path d="M-33-31 26-33 33-23 31 31-30 32Z" fill="#352f2a" stroke="#352f2a" stroke-width="6"/>
    <path d="M-30-30 25-30 30-23 29 29-27 30Z" fill="#f3dfb8"/>
    <path d="M-28-18h13M-4-21h18M-3-9h30M-27 3H4M13 12H26M-19 19H4" stroke="#94755a" stroke-width="2"/>
    <path d="M-11 0-3 9 14-11" stroke="#31614c" stroke-width="5"/>
  </g></g>`,
 )}
 ${repeat(19, (i) => `<circle cx="${29 + i * 22.3}" cy="${33 + 28 * Math.sin((i * Math.PI) / 18)}" r="1.9" fill="#e4be7b" stroke-width=".8"/>`)}
`);

const winch = svg(`
  <path d="M211 78Q233 68 273 78T355 78T449 79L432 161 443 168 381 181H221Z" stroke="none" fill="#789b9c" opacity=".8"/>
  <path d="M64 156 78 51 249 6 299 26 298 49 111 92 132 158Z" fill="#926640"/>
  <path d="M64 156 111 71 278 28 284 42 119 88 152 160Z" fill="#c79050"/>
  <circle cx="281" cy="31" r="19" fill="#49565a"/><circle cx="281" cy="31" r="6" fill="${gold}"/>
  <path d="M128 54 275 12Q301 6 300 32" stroke-width="4"/>
  <path d="M300 31v84" stroke-width="3" class="iw-cable"/>
  <g class="iw-catch">
    <path d="M265 137 300 115 335 137" stroke-width="3"/>
    <rect x="255" y="135" width="90" height="44" rx="4" fill="#b97b46"/>
    <path d="M257 148H342M261 172 336 141M263 141 336 172" stroke="#744929" stroke-width="4"/>
    <path d="M268 135v43M331 135v43" stroke="#354541" stroke-width="9"/>
    <rect x="293" y="142" width="14" height="13" rx="1" fill="${gold}"/>
  </g>
  <path d="M221 96Q244 84 270 95T326 96 383 95L429 97 431 171 246 189Z" stroke="none" fill="#2f6d73" opacity=".46"/>
  <path d="M224 94Q244 84 270 95T326 96 383 95M339 96h41M240 105h44M317 117h52M396 99h23M253 157h39M320 165h67" stroke="#f7ebc8"/>
  <path d="M16 153 214 151 231 185 36 180Z" fill="#bb643c"/>
  <path d="M21 160H218M33 171H222" stroke="#6b3a2a"/>
  <g transform="translate(117 93)">
    <circle r="57" fill="#344d4c"/><circle r="48" fill="#a77743"/>
    <g class="iw-wheel">
    ${repeat(6, (i) => `<path d="M0 0V-48" transform="rotate(${60 * i})" stroke="#405e5a" stroke-width="10"/>`)}
    <circle r="19" fill="${gold}"/><circle r="10" fill="#334241"/>
    <path d="M0 0 37-33" stroke="#323a37" stroke-width="12"/>
    <circle cx="37" cy="-33" r="13" fill="${red}"/><circle cx="34" cy="-36" r="4" stroke="none" fill="#ed9561"/>
    </g>
  </g>`);

export const INSTRUMENTS = { radio, sight, patch, winch };
