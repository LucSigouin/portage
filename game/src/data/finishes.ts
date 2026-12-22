/** Paint belongs to the crew. The washes are ordered rail to keel.
 * Pines uses the original hull on every tier, including the sun-flaked
 * starter boat, and keeps the old red pennant. */
export const FINISH_IDS = ['pines', 'loon', 'bell', 'pilot'] as const;
export type FinishId = typeof FINISH_IDS[number];
export const isFinish = (id: unknown): id is FinishId => FINISH_IDS.some(finish => finish === id);

export const FINISHES = {
  pines: {
    name: 'Pines', legend: 'The red sun behind a stand of pines.', hint: '',
    paint: null, lake: '#236466', trim: '#bc3826', flag: '#bf422c',
    bands: ['#d99331', '#ebb64d', '#e7a949'],
  },
  loon: {
    name: 'Loon', legend: 'A black loon on the amber shallows.',
    hint: 'When the light is low, a quiet paddle near a beaver lodge can bring a visitor.',
    paint: ['#ebc179','#fcf2c8','#197d77','#075655','#113c42','#162f3a','#142e36'],
    lake: '#007565', trim: '#f4b641', flag: '#007565', bands: ['#45998b','#217b70','#217b70'],
  },
  bell: {
    name: 'Bell', legend: 'Wren’s brass bell under the evening stars.',
    hint: 'Long after supper, the outpost still has a voice.',
    paint: ['#ffbb4e','#fff0bd','#376ba3','#234577','#243566','#1b2954','#182447'],
    lake: '#254072', trim: '#f6bc56', flag: '#254072', bands: ['#356694','#365b94','#254072'],
  },
  pilot: {
    name: 'Pilot', legend: 'A bush plane over the last gold of the day.',
    hint: 'The pilot left a little of his journey behind at Plane Bay.',
    paint: ['#8d341b','#ffebaf','#faba31','#ee9923','#c86d19','#a24819','#a24819'],
    lake: '#f3ac19', trim: '#ae3227', flag: '#f3ac19', bands: ['#e69426','#fab033','#fab033'],
  },
} as const;
