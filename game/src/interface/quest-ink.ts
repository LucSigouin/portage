/** Static illustrations for the corner of the field notes. */
const svg=(w: number, h: number, s: string)=>`<svg aria-hidden="true" viewBox="0 0 ${w} ${h}" stroke-linecap="round" stroke-linejoin="round">${s}</svg>`
const pine=(x: number, y: number, h: number, ink: string)=>`<g transform="translate(${x} ${y}) scale(${h/50})" fill="${ink}">
 <path d="M-1 0L0-50L1 0ZM0-50L-4-37L-2-38L-8-29L-4-30L-11-21L-6-22L-13-13L-7-15L-14-6L-4-9L0-7L6-10L12-8L7-16L11-14L5-24L10-22L4-31L7-29L2-39L4-38Z"/>
 <path d="M0-42L-1-13L-10-9L-5-17L-9-15L-2-26L-6-24L-1-33L-4-32Z" fill="#e6dda2" opacity=".21"/></g>`
export const landscape=svg(160,88,`
 <g>
 <path fill="#94b8b9" opacity=".25" d="M5 53L39 19L31 19L76 8L61 6L123 4L156 7L153 9L159 10V66H4Z"/>
 <g class="iw-daylight"><circle cx="102" cy="25" r="16.5" fill="#eda63e"/><circle cx="102" cy="25" r="14.7" fill="#f5bd4c"/>
 <path d="M78 22H104L92 24H110M95 12H124M70 18H92M109 28H127" stroke="#fff4d5" stroke-width="1.8"/></g><path class="iw-moonlight" d="M112 12a15 15 0 1 0 3 22q-22 1-3-22" fill="#fff3c4"/>
 <path d="M5 57L31 40L42 41L72 20L83 32L90 31L105 40L129 23L145 31L160 17V63H8Z" fill="#9bb5b0"/>
 <path d="M48 42L72 20L62 38L70 35L65 42L76 40L75 28L90 42L66 50Z" fill="#f2e7cb" opacity=".68"/>
 <path d="M0 51L36 35L67 51L90 43L105 45L130 33L160 41V62H0Z" fill="#598783" opacity=".65"/>
 ${Array.from({length:28},(_,i)=>pine(29+i*5,58,9+Math.sin(i*1.85)*4+Math.cos(i*.45)*5,'#517774')).join('')}
 <path d="M13 56L156 55L159 69L155 76L110 80L79 77L92 72L14 69Z" fill="#8db8ba"/>
 <path d="M132 59L146 74L160 69V42Z" fill="#426e6a" opacity=".48"/>
 <path d="M46 58H118M73 63H109M91 69H117M110 73H97M64 68H84M123 67H132M124 77H138" stroke="#fff8df" stroke-width="2"/>
 <path d="M95 58H108M89 61H113M94 65H105M100 68H115M101 73H108" stroke="#f5bc54" stroke-width="1.7"/>
 <path d="M96 59Q125 54 144 44L160 47V61L139 60Z" fill="#2f5751"/>
 ${[[117,57,19],[129,54,34],[152,57,44],[144,53,51],[157,56,26],[135,57,22]].map(([x,y,h],i)=>pine(x,y,h,i%2?'#253f3b':'#3a6960')).join('')}
 <path d="M111 62L150 62M120 65L138 65M142 68H156M116 71H124M76 74H88M97 78H114" stroke="#386266" stroke-width="1.4"/>
 <path d="M46 19Q51 18 54 22Q56 17 61 16M60 11Q63 11 65 13Q67 10 70 10" fill="none" stroke="#383936" stroke-width="1.5"/>
 </g>`)
export const brush=svg(250,30,`<path fill="#284f4c" d="M7 2L88 1L79 3L207 1L199 2L246 2L239 5L250 6L245 10L248 13L243 17L249 20L240 22L247 25L229 26L234 28L136 27L112 29L51 27L4 28L11 25L0 23L6 20L1 18L7 15L0 13L5 10L3 7L14 6L2 4Z"/><path d="M10 7L42 5M235 22L201 25M9 23L24 24M228 5L242 6" stroke="#56817a" fill="none" opacity=".7"/>`)
export const check=svg(16,16,'<path d="M1 8Q4 10 6 14L15 2" fill="none" stroke="#46634b" stroke-width="2.4"/>')

/** Two imperfect rings, a pen tick, and the short rays around the impression. */
export const questSeal = svg(64, 64, `
  <g fill="none" stroke="#356053">
    <path stroke-width="2.7" d="M49 19C39 5 15 9 11 28C6 53 42 61 51 40Q54 34 52 27"/>
    <path stroke-width="1.1" d="M44 18C30 6 8 23 16 40Q22 53 38 48M42 46Q51 40 49 31"/>
    <path class="iw-seal-tick" pathLength="1" stroke-width="5" d="M21 31Q27 35 30 41Q39 25 55 14"/>
  </g>
  <path class="iw-seal-rays" stroke="#b16b2d" stroke-width="2.6" d="M5 22L2 21M14 12L11 8M30 6L31 1M44 7L46 4M57 27L62 26M57 43L60 45M46 55L49 59M28 58L27 62M12 50L8 53M6 37L2 38"/>`)
