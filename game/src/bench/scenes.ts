/**
 * Named scenes: a saved recipe of the bench's verbs, so the same moment comes up every time. The review uses the
 * first five for its speed tests, so their names stay. Each line is a verb and its arguments, exactly as
 * `window.__bench` and `e2e/bench.mjs --do` take them.
 *
 * The game keeps no table of scenes: they are written here.
 */
export interface SceneStep {
  verb: string;
  args: unknown[];
}

const line = (verb: string, ...args: unknown[]): SceneStep => ({ verb, args });

export const SCENES: Readonly<Record<string, { about: string; steps: SceneStep[] }>> = {
  'lake-noon': {
    about: 'Afloat on open water of the home lake at noon, clear, the leak stopped (quest 3 done), nothing open.',
    steps: [line('quest', 'stop_the_leak', 4), line('goto', 'lake:shallows'), line('time', 12), line('weather', 'clear'), line('close'), line('camera', { mode: 'play' }), line('hud', 'on')],
  },
  forest: {
    // The carry trail is cut through the bush: 18 m off it, on foot, among the trees, looking along the trail's way.
    about: 'On foot in the bush beside the first portage trail at 11, clear: the most trees in view.',
    steps: [line('quest', 'stop_the_leak', 4), line('goto', 'forest'), line('time', 11), line('weather', 'clear'), line('close'), line('camera', { mode: 'play' }), line('hud', 'on')],
  },
  'home-camp': {
    about: 'At the Home Knoll camp in the evening (hour 19), clear, the hatchet made (quest 5 done): the fire, the lean-to, the canoe on the beach.',
    steps: [line('quest', 'a_proper_edge', 2), line('goto', 'home_knoll'), line('time', 19), line('weather', 'clear'), line('close'), line('camera', { mode: 'play' }), line('hud', 'on')],
  },
  storm: {
    about: 'Afloat on open water of the Reach in a storm at 16:00, sail up, the rudder built (quest 9 done).',
    steps: [line('quest', 'catch_the_wind', 2), line('goto', 'lake:reach'), line('time', 16), line('weather', 'storm'), line('canoe', { sail: true }), line('close'), line('camera', { mode: 'play' }), line('hud', 'on')],
  },
  'map-open': {
    about: 'The paper map open on Steeple Rock\'s landing, the bell rung (quest 8 done), noon.',
    steps: [line('quest', 'the_bellkeeper', 3), line('goto', 'steeple_rock'), line('time', 12), line('weather', 'clear'), line('open', 'map'), line('hud', 'on')],
  },
  night: {
    about: 'Afloat on the Narrows at 23:30 with the lantern lit (quest 11 started).',
    steps: [line('quest', 'through_the_narrows', 2), line('goto', 'lake:narrows'), line('time', 23.5), line('weather', 'clear'), line('canoe', { lantern: true }), line('close'), line('camera', { mode: 'play' }), line('hud', 'on')],
  },
  ending: {
    about: 'Dad\'s fire lit at the cairn and the plane gone over: the ending card, as play opens it.',
    steps: [line('open', 'ending'), line('hud', 'on')],
  },
};

export const SCENE_NAMES = Object.keys(SCENES);
