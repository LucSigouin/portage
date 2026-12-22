/** In the margin of the map, a little watercolour of the conditions
 * outside. The crew and its marks have first claim on the paper. */
import type { WeatherKind } from '../data/types.ts';

const pen = '#303641';
const washes = new Map<string, string>();

function spruce(x: number, y: number, size: number, lean: number, fill: string): string {
  return `<g transform="translate(${x} ${y}) rotate(${lean}) scale(${size})">
    <path stroke-width="2.8" d="M1 2L0-72"/>
    <path fill="${fill}" d="M0-96L-8-67 -3-70 -14-52 -6-55 -17-36 -9-40 -21-17 -11-21 -17-9 -1-17 16-10 12-18 22-15 8-37 16-34 6-56 14-52 3-71 8-68Z"/>
    <path stroke="#9fae7c" stroke-width="2.8" opacity=".67" d="M-5-57L-1-69 M-7-43L0-52 M-11-27L-3-39"/>
    <path d="M0-44L7-33 M-9-18L0-28 11-20"/>
  </g>`;
}

function sky(weather: WeatherKind, night: boolean): string {
  if (weather === 'storm' || weather === 'rain') {
    return `<path opacity=".73" fill="${weather === 'storm' ? '#566575' : '#80999e'}" stroke="none"
      d="M51 45Q60 30 88 31Q115 0 150 23Q173 13 190 27Q204 24 215 40L193 39 197 44 120 42 113 48Z"/>
      <path stroke="#487886" opacity=".83" d="M75 48L66 61M97 42L78 68M111 45L103 59M118 53L99 77M161 47L149 64M183 41L171 61M186 54L177 68"/>
      ${weather === 'storm' ? '<path fill="#f0b941" d="M137 33L117 56 130 55 120 75 148 48 134 48 148 33Z"/>' : ''}`;
  }
  return night ? `<path fill="#f6d37c" d="M146 11Q116 31 148 48C107 63 105 12 146 11Z"/>
    <path stroke="#616d78" d="M68 35h8m-4-4v8m99-15h6m-3-4v8m22 16h4m-2-3v6m-98-29h4m-2-2v5"/>`
    : `<circle cx="130" cy="44" r="31" stroke="none" fill="#efb64e" opacity=".74"/>
    <path fill="#f8e2a4" opacity=".94" stroke="none" d="M76 40L98 36 94 33 144 36 116 42Z M139 48L172 43 213 45 201 49Z"/>
    <path stroke-width="2.4" d="M51 59Q58 57 65 63Q67 57 77 55 M79 50Q85 51 88 55Q90 51 97 51 M184 29Q193 29 197 34Q201 27 209 27"/>`;
}

export function marginDrawing(weather: WeatherKind, night: boolean): string {
  const key = weather + (night ? '-night' : '');
  const ready = washes.get(key);
  if (ready) return ready;
  // No font, ids or external assets. All strokes stay inside a single
  // inline drawing, including on a chart opened by a second player.
  const wash = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 338 204" fill="none" stroke="${pen}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" focusable="false">
  ${sky(weather, night)}
  <g stroke="none" opacity="${weather === 'fog' ? .41 : .82}">
    <path fill="#789499" opacity=".61" d="M12 94L53 73 74 76 96 64 113 69 132 57 172 76 212 54 240 67 264 61 311 91Z"/>
    <path fill="#516d74" opacity=".75" d="M7 99L35 89 67 81 97 85 143 70 183 79 205 74 213 76 234 67 293 85 330 101Z"/>
    <path fill="${night ? '#355968' : '#61969b'}" d="M9 99Q165 88 292 102L318 110 284 113 307 119 262 122 329 126 289 135 317 140 232 143 272 151 249 155 307 161 213 167 255 173 169 174 191 183 62 174 74 166 9 157 47 150 24 147 61 134 10 126 70 119 29 116 51 110Z"/>
    <path fill="#f9e3b5" d="M124 93L166 94 150 97 171 99 134 103 151 107 99 110 122 104 111 102 143 99 118 98Z"/>
    <path fill="#3b6064" d="M5 109L54 102 60 106 150 110 88 110 39 115Z M253 128L301 130 230 136 297 142 210 146 251 141 210 138 244 135 189 132Z"/>
  </g>
  <g opacity="${weather === 'fog' ? .48 : .93}">
    ${spruce(19,101,.37,3,'#466d60')}${spruce(36,100,.52,-7,'#466454')}${spruce(48,101,.29,6,'#647d60')}
    ${spruce(61,99,.35,-4,'#39584f')}${spruce(76,100,.23,2,'#577867')}
    <path fill="#9b9b76" d="M7 103L22 97 33 96 52 99 56 98 79 99 89 103Z"/>
  </g>
  <g stroke="#efe3c7" stroke-width="${weather === 'fog' ? 8 : 2}" opacity=".76">
    <path d="M57 88L107 87 80 92M127 99L180 98 M37 113L96 110M187 70L255 67M225 138L267 137M12 128L81 122"/>
  </g>
  ${spruce(224,111,.61,-8,'#41594f')}${spruce(245,116,.77,3,'#53745a')}${spruce(306,112,.7,6,'#426457')}
  <path fill="#715b4b" d="M276 121L268 95 269 61 259 22 266 30 274 63 274 98 286 118Z"/>
  <path stroke-width="3" d="M260 24L249 17M265 40L238 34M268 51L291 41M269 63L251 55M272 78L296 65M271 84L282 81M273 92L259 86"/>
  <g fill="${night ? '#335056' : '#365d51'}">
    <path d="M219 34Q226 22 242 24L234 20 253 20Q243 14 240 15Q247 5 262 8L280 16 270 19 283 25 257 21 264 28 249 26 255 32Z"/>
    <path d="M264 43L275 36 270 33Q300 34 305 43L292 43 297 48Z M226 55Q236 44 258 49L264 56 249 54 253 59Z"/>
    <path d="M269 67Q282 56 301 55L316 65 293 63 299 68Z M241 77L255 67 270 75 256 74 261 80Z"/>
  </g>
  <path stroke="#92a761" stroke-width="3.2" d="M244 15Q253 10 263 12M230 29L243 27M275 38L289 39M240 51L249 51M287 60L298 59"/>
  <path fill="#626b5a" d="M175 120Q188 103 211 108L226 101 247 108 259 103 280 109 320 106 332 114 273 120 264 126Z"/>
  <path fill="#afaa8b" d="M163 123L174 113 201 113 216 119 232 114 241 115 259 108 286 113 300 128 257 125 239 128Z"/>
  <path fill="#777e70" d="M228 124L261 112 258 118 281 122 300 128 251 125Z M176 114L186 119 206 115 215 121 195 126 163 123Z"/>
  <path d="M220 112l8-12m-6 12l-1-13m5 10l9-11m57 19l3-16m0 15l8-14"/>
  <path stroke="#454945" stroke-width="1.3" d="M184 131L221 131 203 135M258 133L282 132M39 120L81 117M201 154L243 152M78 181L137 185 107 188M171 177L204 176"/>
  <path stroke="none" fill="#2c4d51" opacity=".74" d="M22 156L126 144 224 152 180 158 204 162Q144 174 47 166L88 162Z"/>
  <g transform="rotate(-3 128 141)" stroke-width="2.3">
    <path fill="#86543a" d="M23 127Q124 147 229 124Q197 161 62 159Z"/>
    <path fill="#ecab56" d="M25 129Q116 144 229 124L221 131Q125 149 34 134Z"/>
    <path fill="#ab7444" d="M69 135L82 135 91 146 76 146Z M171 136L184 135 176 145 161 145Z"/>
    <path fill="#bb8438" d="M105 144L108 115Q127 108 146 114L151 143Z"/>
    <path fill="#e2ac54" d="M103 116Q124 102 149 114L148 125Q132 130 113 126L103 130Z"/>
    <path fill="#7f5840" d="M116 111L122 110 120 140 114 140Z M137 110L142 111 145 139 139 140Z"/>
    <path fill="#c2472d" d="M18 119Q60 153 177 139Q219 135 232 119L224 144Q190 170 57 155Q27 148 18 119Z"/>
    <path fill="#81382a" stroke="none" d="M36 143Q108 160 214 145L202 152Q96 168 36 143Z"/>
    <path stroke="#f8cc7e" stroke-width="3.6" d="M25 130Q85 161 226 132"/>
    <path d="M59 140L63 154M190 140L188 153M70 143L114 146M142 154L174 152"/>
    <path fill="#db9b51" d="M163 112Q171 105 176 110L169 117 116 160Q102 173 82 184L73 175 101 157 111 157 165 114Z"/>
    <path stroke="#975030" d="M81 176L109 160"/>
  </g>
  <path stroke="#fff2cc" stroke-width="2.5" d="M27 161Q81 164 102 161 M139 161L207 157 188 160M35 170L53 168M168 173L214 170"/>
  <path stroke-width="1.4" d="M12 165L53 165M211 148L235 144M157 166L208 163M127 190L175 187M279 151L306 148"/>
</svg>`;
  washes.set(key, wash);
  return wash;
}

