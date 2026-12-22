import { describe, expect, it } from 'vitest';
import { ice, launch, paddle, wind } from '../src/viewer/review/opeongo/lake.ts';

describe('the Opeongo sketch', () => {
  for (const season of ['autumn', 'winter'] as const) {
    it('reaches both landings in ' + season + ' and waits at each for the player', () => {
      const boat = launch(season);
      expect(wind(boat)).toBe(0);
      let drift = false;
      for (const [leg, target] of boat.route.entries()) {
        boat.target = target;
        for (let i = 0; i < 1200 && boat.leg === leg; i++) {
          paddle(boat, 1 / 60, 0, 0);
          if (wind(boat) > 0) drift = true;
          if (season === 'winter') {
            expect(Math.hypot((boat.x-ice.x)/ice.rx, (boat.y-ice.y)/ice.ry)).toBeGreaterThanOrEqual(.999);
          }
        }
        expect(boat.leg).toBe(leg+1);
        const { x, y, elapsed } = boat;
        paddle(boat, 1 / 60, 0, 0);
        expect(boat).toMatchObject({x,y,elapsed,moving:false,target:null});
      }
      expect(drift).toBe(true);
    });
  }
  it('lets manual steering take over from a tapped destination', () => {
    const boat = launch('autumn');
    boat.target = boat.route[0];
    const before = boat.angle;
    paddle(boat, 1 / 60, 1, -1);
    expect(boat.angle).toBeLessThan(before);
    expect(boat.target).toBeNull();
    expect(boat.speed).toBeGreaterThan(0);
  });
});
