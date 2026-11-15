// The rough marks of each lake layout, read by lake-snap.mjs.
//
// place:   [id, waterId, 'shore', x, z, headingX, headingZ, room]   a point on the water and the way to the shore
//          [id, waterId, islandId, 0, 0, headingX, headingZ, room]  on an island, landing on the side the heading points to
// portage: [id, from, to, startX, startZ, endX, endZ, bend?]        start on the water of `from`, end on the water of `to`
// spawn, goal: [waterId, x, z, headingX, headingZ]
export const DRAFTS = {
  a: {
    spawn: ['launch-arm', -380, 1310, -0.2, 1],
    goal: ['headwater', 60, -1290, 0.15, -1],
    portages: [
      ['a-p1', 'lower-bay', 'west-pond', -400, 560, -760, 660],
      ['a-p2', 'launch-arm', 'east-lake', 405, 1045, 600, 900],
      ['a-p3', 'broadwater', 'far-east', 860, -330, 840, -620],
      ['a-p4', 'north-arm', 'west-lake', -670, -430, -880, -520],
      ['a-p5', 'headwater', 'high-tarn', 220, -1060, 560, -1180],
    ],
    places: [
      ['a-01', 'launch-arm', 'shore', -60, 1130, 1, 0.6, 16],
      ['a-02', 'launch-arm', 'shore', -470, 1200, -1, -0.3, 14],
      ['a-03', 'launch-arm', 'shore', 330, 980, 0.4, 1, 16],
      ['a-04', 'lower-bay', 'shore', -300, 650, -0.3, 1, 18],
      ['a-05', 'lower-bay', 'a-i4', 0, 0, 0, 1, 9],
      ['a-06', 'lower-bay', 'shore', 60, 760, -0.6, 1, 14],
      ['a-07', 'broadwater', 'a-i1', 0, 0, 1, 0, 14],
      ['a-08', 'broadwater', 'a-i2', 0, 0, -1, 0, 9],
      ['a-09', 'broadwater', 'shore', -230, 250, -1, 0.2, 18],
      ['a-10', 'broadwater', 'shore', 250, 400, 1, 0.5, 18],
      ['a-11', 'broadwater', 'a-i3', 0, 0, 0, 1, 10],
      ['a-12', 'broadwater', 'shore', 800, -120, 1, 0.3, 16],
      ['a-13', 'broadwater', 'shore', 240, -130, 0.6, -1, 16],
      ['a-14', 'north-arm', 'shore', -140, -230, 1, -0.6, 16],
      ['a-15', 'north-arm', 'shore', -570, -760, -1, 0.2, 16],
      ['a-16', 'north-arm', 'a-i5', 0, 0, 1, 0, 7],
      ['a-17', 'headwater', 'a-i6', 0, 0, 0, -1, 9],
      ['a-18', 'headwater', 'shore', -90, -1110, -1, -0.4, 16],
      ['a-19', 'headwater', 'shore', 220, -1060, 0.2, 1, 14],
      ['a-20', 'west-pond', 'shore', -760, 660, -1, 0.8, 14],
      ['a-21', 'east-lake', 'shore', 750, 560, 1, 0.3, 14],
      ['a-22', 'far-east', 'shore', 760, -820, 0.3, -1, 14],
      ['a-23', 'west-lake', 'shore', -890, -720, -1, 0.1, 14],
      ['a-24', 'high-tarn', 'shore', 760, -1290, 0.4, -1, 14],
    ],
  },
};
