/** Two drawings on the page. Coordinates stay local to the ink so a
 * saved page, a guest and a freshly opened card all get the same map. */
const pencil = '#303643';
const red = '#b03520';

function drawing(contents: string): string {
  return `<svg viewBox="0 0 550 192" fill="none" stroke="${pencil}" stroke-width="2.4"
    stroke-linecap="round" stroke-linejoin="round" focusable="false" aria-hidden="true">
    ${contents}</svg>`;
}

function label(x: number, y: number, angle: number, text: string, colour = pencil) {
  return `<text transform="translate(${x} ${y}) rotate(${angle})" font-size="21" paint-order="stroke"
    stroke="#fff6df" stroke-width="3" stroke-opacity=".84" fill="${colour}">${text}</text>`;
}

// The ranger remembers the case, but leaves its hiding place to the reader.
export const RANGER_SKETCH = drawing(`
  <g opacity=".48" stroke="none">
    <path fill="#e2ae46" opacity=".47" d="M23 98Q53 26 126 43T262 31L317 58 281 62Q258 105 198 95T23 98Z"/>
    <path fill="#71aea0" d="M12 157L38 151 21 149Q104 141 166 147T290 147L277 153 316 154 248 159 261 163 119 159 125 165 26 161Z"/>
    <path fill="#437980" d="M57 159L183 153 195 157 276 159 170 162Z"/>
  </g>
  <g transform="rotate(-3 160 92)">
    <path fill="#edaa23" d="M69 74Q74 65 98 65L118 48 188 51 301 73Q303 47 316 40L330 39 327 87 181 104Q106 112 76 100L69 94Z"/>
    <path fill="#bd4022" stroke-width="1.5" d="M68 88Q108 94 158 86L312 81 171 96Q98 99 67 92Z M303 56Q307 41 317 40L330 39 329 51Z"/>
    <path fill="#355664" d="M103 73L118 53 137 54 137 77 108 77Z M144 54L164 56 162 76 143 77Z M171 57L186 58 190 74 169 75Z"/>
    <path stroke="#a1c8bf" stroke-width="2" d="M116 72L126 57M122 73L132 58M147 69L156 57M175 67L181 61"/>
    <path fill="#ffc13b" d="M109 49Q106 42 127 42L185 43 230 26 267 30 224 48 244 57 163 57Q116 53 109 49Z"/>
    <path stroke="#fff1a9" stroke-width="4" d="M123 46L184 49 218 37M86 73L96 72"/>
    <path fill="#bc3721" d="M204 42L230 26 267 30 255 36Z M289 77L333 73 346 79 302 84Z"/>
    <path stroke-width="3.5" d="M111 106L171 57M120 105L200 56M113 106L149 134 193 106 205 135M152 106L130 134M77 82L53 83"/>
    <path fill="#37404d" d="M53 39Q62 37 56 83 64 130 54 126L51 86Z"/>
    <path fill="#d03d25" d="M68 66Q84 62 87 67L85 101 70 101Q61 83 68 66Z M47 84Q47 77 57 77L65 82 57 88 47 87Z"/>
    <path fill="#88aaa7" d="M72 123Q88 131 120 130L257 132 248 142 185 146 135 143 127 147Q85 146 72 123Z"/>
    <path stroke="#f9edd3" stroke-width="3" d="M85 131L113 135 240 135"/>
    <path stroke-width="1.2" d="M10 81L41 80M35 47Q27 58 29 69M31 98L37 109M95 138L129 139M185 64L185 69M269 66L291 70"/>
  </g>
  <g transform="translate(387 52) rotate(6)">
    <path fill="#82a39b" d="M0 35L79 41 113 19 111 68 78 91 1 82Z"/>
    <path fill="#506e6e" d="M78 91L79 41 113 19 111 68Z"/>
    <path fill="#e34e25" d="M-4 26L31 -2 117 10 115 24 80 50 -4 40Z"/>
    <path fill="#b32c23" d="M-4 26L81 35 117 10 115 24 80 50 -4 40Z"/>
    <path stroke-width="6" d="M13 83L12 27 47 1M64 88L65 31 101 7"/>
    <path fill="#fff1c0" stroke="none" d="M39 14L54 15 73 7 79 8 68 16 79 18 87 15 91 16 85 20 86 24 80 23 78 21 63 20 49 29 42 28 51 19 36 17Z"/>
    <path fill="#fab633" d="M31 48L48 50 47 68 31 66Z"/>
    <path d="M39 58L39 63M81 35L80 50"/>
  </g>
  ${label(22, 26, -4, 'Plane Bay')}
  ${label(354, 30, -3, 'His old case', red)}
  <path stroke="${red}" d="M356 38L489 32 471 36"/>
`);

const grove = (x: number, y: number, scale: number) =>
  `<g transform="translate(${x} ${y}) scale(${scale})" stroke="#304e48" stroke-width="1.8">
    <path d="M0 0V-14M17 -3V-25M33 -1V-17"/>
    <path fill="#6a8d6c" d="M-11 -7L-4 -18 -8 -18 0 -35 6 -21 3 -21 10 -6 1 -10Z
    M19 -53L9 -34 14 -36 6 -22 11 -24 3 -11 19 -16 30 -12 24 -25 28 -21 22 -37 25 -32Z
    M33 -37L26 -22 29 -24 23 -9 33 -11 44 -8 37 -21 41 -20Z"/>
  </g>`;

// North up. The three arms of Fishhook and the two turns on c-p3 are
// compressed in the north-south direction to fit on the back of the note.
export const PILOT_SKETCH = drawing(`
  <g stroke="#476a67" stroke-width="1.8" fill="#92bebb" fill-opacity=".73">
    <path d="M20 186Q12 177 36 163Q53 145 36 111T42 52L80 10 103 8Q86 36 78 61T86 113Q97 125 96 146L85 169 68 162 54 178Z"/>
    <path d="M222 16Q225 36 256 60T265 98Q241 132 249 154Q268 190 308 175T342 120Q353 99 384 117T436 117Q454 105 445 91T390 75Q339 72 310 28Q283 -2 222 16Z"/>
    <path fill="none" opacity=".78" d="M23 14L55 14M228 21Q236 38 265 56M243 149Q243 170 270 182M322 164Q337 152 331 122M30 171Q59 147 38 105M443 117Q460 108 447 86"/>
  </g>
  <path stroke="#fdf4d7" stroke-width="2.5" d="M38 86L54 86M49 91L65 91M63 153L73 153M270 41L294 41M281 45L289 45M302 71L343 71M309 77L323 77M264 157L287 157M271 162L301 162M394 102L426 102"/>
  ${grove(105, 108, .69)}${grove(174, 110, .97)}${grove(207, 65, .65)}
  ${grove(369, 63, .69)}${grove(401, 64, .86)}${grove(377, 157, .72)}${grove(483, 152, .8)}
  <path stroke="#805034" stroke-width="3.3" d="M114 68L127 26 137 26 149 68M122 45L144 63 115 63 140 45ZM116 39H144"/>
  <path fill="#e5b26c" d="M117 17H144L145 34 118 33Z"/>
  <path fill="#98462c" d="M109 19L132 4 151 18Z"/>
  <path fill="#2c4250" d="M123 22H128V27H123ZM134 22H140V27H134Z"/>
  <path fill="${red}" d="M157 49L175 48 175 62 159 63Z"/>
  <path d="M176 50Q189 52 176 59M159 48L175 48M164 41Q156 35 166 28M171 39Q166 36 174 32"/>
  <path d="M459 77Q440 64 466 60L488 61 521 68 532 54 539 55 536 76 483 86 458 81Z" fill="#efac24"/>
  <path fill="#395463" d="M466 64L485 64 483 70 458 70Z"/>
  <path d="M444 55L445 89M445 72L453 72M467 83L478 93 488 83 497 92"/>
  <path d="M460 90L476 94 509 92 498 99 470 98Z" fill="#87aaa9"/>
  <path d="M452 75L532 72 501 75 454 78Z" fill="${red}" stroke="${red}"/>
  <path stroke="${red}" stroke-width="4.2" stroke-dasharray="6 8" d="M441 80Q404 47 333 93Q286 130 245 155L200 140 149 158 101 143Q72 77 136 71"/>
  <path stroke="${red}" stroke-width="3.3" d="M123 65L138 71 126 81M213 137L199 140 209 150M443 72L431 87M431 72L445 86"/>
  ${label(155, 24, 1, 'Tower Landing')}
  ${label(370, 26, -3, 'Plane Bay')}
  ${label(107, 186, -3, 'Fishhook Carry', red)}
  ${label(356, 183, -4, 'Fishhook Lake', '#29595d')}
`);
