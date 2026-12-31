/* campaign.js - the 48 campaign levels.
 *
 * Each level: L(id, name, tip, par, bots, suns, extras)
 *   id     never change it: medals are saved under it
 *   par    seconds for the second medal
 *   bots   skill of each rival, 0 easy to 3 master; player numbers start at 1
 *   suns   [x, y, size, extras]; see the top of maps.js for what a sun can have
 *   extras w, h (default 1600 x 900), figs, gates, wells, currents, comets, reefs,
 *          waves (adds a wild flock as the last player), fog, still, goal, teams
 * Goals are described at the top of the Sim class. No goal means: beat every rival.
 */
const Campaign = (() => {
  const L = (id, name, tip, par, bots, s, x = {}) => {
    const { goal, teams, ...map } = x;
    return { id, name, tip, par, bots, goal: goal || null, teams: teams || null, map: { name, w: 1600, h: 900, suns: s.map(([x, y, z, o]) => ({ x: Math.round(x), y: Math.round(y), z, ...(o || {}) })), figs: [], ...map } };
  };
  const me = (n, m) => ({ o: 0, n, ...(m || {}) }), foe = (k, n, m) => ({ o: k, n, ...(m || {}) });
  // Shapes to lay suns out in. Angles are in turns, 0 to the right, growing clockwise.
  const on = (cx, cy, r, a, ry) => [cx + Math.cos(a * 6.28319) * r, cy + Math.sin(a * 6.28319) * (ry || r)];
  const ring = (n, cx, cy, r, z, x, a0 = 0, ry) => Array.from({ length: n }, (_, i) => [...on(cx, cy, r, a0 + i / n, ry), typeof z === 'function' ? z(i) : z, typeof x === 'function' ? x(i) : x]);
  const wheel = (n, cx, cy, r, w, z, a0 = 0, x) => Array.from({ length: n }, (_, i) => [cx, cy, typeof z === 'function' ? z(i) : z, { orb: { x: cx, y: cy, r, a: a0 + i / n, w }, ...(typeof x === 'function' ? x(i) : x || {}) }]);
  const line = (n, x1, y1, x2, y2, z, x) => Array.from({ length: n }, (_, i) => { const u = n < 2 ? 0 : i / (n - 1); return [x1 + (x2 - x1) * u, y1 + (y2 - y1) * u, typeof z === 'function' ? z(i) : z, typeof x === 'function' ? x(i) : x]; });
  const span = (a, n) => Array.from({ length: n }, (_, i) => a + i);

  const CHAPTERS = [
    { name: 'The Wren', about: 'Lighting suns and growing them', sky: 0, levels: [
      L('first-light', 'First light', 'Drag from your sun to another to send its flock. Fill the unlit suns, then take the rival sun.', 130, [0],
        [[280, 450, 2, me(26)], [600, 260, 1], [600, 640, 1], [900, 450, 2], [1300, 450, 1, foe(1, 12)]]),
      L('taller-flames', 'Taller flames', 'Tap your sun and pick a path. Every upgrade also makes it bigger, and bigger suns hatch more birds.', 200, [0],
        [[240, 450, 3, me(34)], [520, 220, 1], [520, 680, 1], [800, 450, 3], [1080, 220, 1], [1080, 680, 1], [1360, 450, 2, foe(1, 26)]]),
      L('stepping-stones', 'Stepping stones', 'One winding road, and two big suns off to the side. Which do you want first?', 230, [0],
        [[150, 640, 2, me(28)], ...[1, 2, 3, 4, 5, 6, 7].map(i => [150 + i * 162, 450 + Math.round(Math.cos(i * .95) * 190), 1]), [1450, 330, 2, foe(1, 26)], [520, 150, 3], [1080, 770, 3]]),
      L('fork', 'Fork in the sky', 'Drag through several of your suns to send all their flocks together.', 290, [0],
        [[250, 200, 2, me(24)], [250, 700, 2, me(24)], [600, 450, 2], [800, 160, 1], [800, 740, 1], [1000, 450, 2], [1350, 200, 2, foe(1, 22)], [1350, 700, 2, foe(1, 22)]]),
      L('three-wings', 'Three wings', 'Two rivals this time. They fight each other as well.', 330, [0, 0],
        [[800, 740, 3, me(30)], [560, 560, 1], [1040, 560, 1], [800, 420, 3], [360, 330, 2], [1240, 330, 2], [250, 130, 2, foe(1, 24)], [1350, 130, 2, foe(2, 24)], [800, 160, 1]]),
      L('hollow-oak', 'The hollow oak', 'Climb the tree and take the sun at its crown. The rest does not matter.', 240, [0],
        [[800, 820, 2, me(34)], [800, 660, 1], [800, 500, 2], [620, 420, 1], [980, 420, 1], [430, 350, 2], [1170, 350, 2], [270, 230, 1], [1330, 230, 1], [640, 240, 1], [960, 240, 1], [800, 130, 3, foe(1, 26)]],
        { goal: { k: 'take', suns: [11] }, figs: [{ n: 'The Oak', s: [5, 3, 2, 4, 6] }] }),
    ] },
    { name: 'The Loom', about: 'Constellations and the four paths', sky: 1, levels: [
      L('join-dots', 'Join the dots', 'Hold every sun in a constellation and all of them hatch faster.', 220, [1],
        [[230, 450, 3, me(36)], [430, 230, 1], [430, 670, 1], [800, 300, 2], [800, 600, 2], [1170, 230, 1], [1170, 670, 1], [1370, 450, 3, foe(1, 26)]],
        { figs: [{ n: 'The Heron', s: [1, 0, 2] }, { n: 'The Hare', s: [5, 7, 6] }] }),
      L('four-trades', 'Four trades', 'A path goes further with every upgrade. The dots under a sun show how many it has room for. Which suit the suns in front, and which the ones behind?', 260, [1],
        [[220, 450, 3, me(40, { l: 2 })], [480, 180, 2], [480, 720, 2], [800, 450, 3], [1120, 180, 2], [1120, 720, 2], [1380, 450, 3, foe(1, 40, { l: 2 })]],
        { figs: [{ n: 'The Shuttle', s: [1, 3, 2] }] }),
      L('thorn-hedge', 'Thorn hedge', 'The two suns in the middle are Wards. One is still unlit. Get there first.', 300, [0],
        [[230, 450, 3, me(50, { l: 2 })], [480, 160, 1, me(10)], [480, 740, 1, me(10)], [760, 250, 2, foe(1, 6, { a: 2 })], [760, 650, 2, { a: 2 }], [1050, 450, 2], [1100, 160, 1], [1100, 740, 1], [1390, 450, 3, foe(1, 24)]]),
      L('hourglass', 'Hourglass', 'Everything passes the waist. It is a Ward, so fill it before your rival does.', 300, [1],
        [[800, 830, 3, me(34)], [440, 800, 1], [1160, 800, 1], [590, 680, 2], [1010, 680, 2], [710, 560, 1], [890, 560, 1], [800, 450, 3, { a: 2 }], [710, 340, 1], [890, 340, 1], [590, 220, 2], [1010, 220, 2], [440, 100, 1], [1160, 100, 1], [800, 70, 3, foe(1, 34)]],
        { figs: [{ n: 'The Lower Bulb', s: [1, 3, 5, 6, 4, 2] }, { n: 'The Upper Bulb', s: [12, 10, 8, 9, 11, 13] }] }),
      L('long-weave', 'The long weave', 'Hold a drag over its target for a moment to make a stream: birds keep flying there on their own.', 330, [2, 1],
        [[210, 720, 3, me(34)], [470, 560, 2], [260, 420, 1], [640, 760, 1], [800, 450, 3], [960, 200, 1], [1130, 380, 2], [1390, 180, 3, foe(1, 30)], [1390, 720, 2, foe(2, 26)], [1130, 640, 1], [210, 160, 2], [540, 220, 1]],
        { figs: [{ n: 'The Spindle', s: [2, 1, 3] }, { n: 'The Crown', s: [11, 4, 9] }] }),
      L('weaver', 'The Weaver', 'A titan. Its flock never leaves it, and it shoots at everything close. Light the web around it, build up, then strike with everything.', 460, [0],
        [[190, 450, 3, me(44)], [380, 230, 2, me(14)], [380, 670, 2], ...ring(6, 1080, 450, 330, i => i % 2 ? 2 : 1, null, 1 / 12, 320), [1080, 450, 4, foe(1, 40, { titan: 110, a: 2 })], [1490, 130, 1, foe(1, 8)]],
        { goal: { k: 'take', suns: [9] }, figs: [{ n: 'The Web', s: [3, 4, 5, 6, 7, 8, 3] }] }),
    ] },
    { name: 'The Ferryman', about: 'Gates and currents', sky: 2, levels: [
      L('side-door', 'Side door', 'Flocks take a gate whenever it is the shorter way.', 360, [1],
        [[220, 230, 3, me(28)], [220, 670, 1], [560, 450, 2], [1040, 450, 2], [1380, 230, 1], [1380, 670, 3, foe(1, 28)], [800, 180, 1], [800, 720, 1]],
        { gates: [[420, 160, 1180, 740]] }),
      L('downstream', 'Downstream', 'Currents hurry birds along. Going against one is slow.', 320, [1],
        [[220, 450, 3, me(40)], [520, 240, 1], [520, 660, 1], [800, 240, 2], [800, 660, 2], [1080, 240, 1], [1080, 660, 1], [1380, 450, 3, foe(1, 30)]],
        { currents: [{ x1: 330, y1: 160, x2: 1270, y2: 160, w: 40 }, { x1: 1270, y1: 740, x2: 330, y2: 740, w: 40 }], figs: [{ n: 'The Oar', s: [1, 3, 5] }, { n: 'The Otter', s: [2, 4, 6] }] }),
      L('archipelago', 'Archipelago', 'Four islands. The straits between them swallow birds, so go by gate.', 340, [1],
        [[200, 170, 3, me(34)], [430, 120, 1], [330, 330, 2], [1400, 730, 3, foe(1, 32)], [1170, 780, 1], [1270, 570, 2], [1400, 170, 2], [1180, 130, 1], [1270, 340, 1], [200, 730, 2], [420, 770, 1], [330, 560, 1], [800, 450, 3]],
        { wells: [{ x: 800, y: 170 }, { x: 800, y: 730 }], gates: [[560, 210, 1040, 210], [560, 690, 1040, 690], [480, 440, 660, 450], [1120, 460, 940, 450]], figs: [{ n: 'North Isle', s: [1, 0, 2] }, { n: 'South Isle', s: [4, 3, 5] }, { n: 'East Isle', s: [7, 6, 8] }, { n: 'West Isle', s: [11, 9, 10] }] }),
      L('crossing', 'Crossing', 'Hold the middle and every road is yours.', 320, [1, 1],
        [[800, 760, 3, me(34)], [540, 700, 1], [1060, 700, 1], [800, 430, 3], [220, 480, 2], [1380, 480, 2], [260, 170, 3, foe(1, 28)], [1340, 170, 3, foe(2, 28)], [800, 150, 1]],
        { gates: [[640, 520, 420, 260], [960, 520, 1180, 260]], currents: [{ x1: 800, y1: 680, x2: 800, y2: 510, w: 36 }] }),
      L('toll-road', 'Toll road', 'The far shore is well defended. Look for the way around.', 340, [1],
        [[200, 450, 3, me(44, { l: 2 })], [420, 200, 2], [420, 700, 2], [720, 450, 1], [980, 300, 2, foe(1, 10, { a: 2 })], [980, 600, 2, foe(1, 10, { a: 2 })], [1400, 450, 3, foe(1, 30)], [1300, 160, 1], [1300, 740, 1]],
        { gates: [[600, 110, 1440, 130], [600, 790, 1440, 770]], figs: [{ n: 'The Ferry', s: [1, 0, 2] }] }),
      L('hold-ford', 'Hold the ford', 'Wild flocks come down the river. They only put suns out. Keep the ford lit until morning.', 200, [],
        [[800, 450, 3, me(40, { l: 2 })], [620, 300, 1, me(8)], [980, 600, 1, me(8)], [620, 620, 2], [980, 280, 2], [400, 450, 2, { a: 2 }], [1200, 450, 2, { a: 2 }], [800, 170, 1], [800, 740, 1]],
        { waves: { first: 14, every: 13, n: 20, add: 14, from: [[-40, 450], [1640, 450], [800, -40], [-40, 120], [1640, 780]] }, goal: { k: 'hold', suns: [0], beats: 200 }, currents: [{ x1: 40, y1: 450, x2: 340, y2: 450, w: 60 }, { x1: 1560, y1: 450, x2: 1260, y2: 450, w: 60 }], figs: [{ n: 'The Ford', s: [5, 0, 6] }] }),
    ] },
    { name: 'The Millstone', about: 'Moving suns and gravity wells', sky: 3, levels: [
      L('turning-wheel', 'Turning wheel', 'Suns on the wheel come to you. Wait for the short trip.', 260, [1],
        [[200, 450, 3, me(30)], [1400, 450, 3, foe(1, 28)], [800, 450, 3], ...wheel(4, 800, 450, 270, .012, i => 1 + (i & 1), .125)],
        { figs: [{ n: 'The Wheel', s: [3, 4, 5, 6] }] }),
      L('event-horizon', 'Event horizon', 'The well swallows birds that fly too close. Go around in two hops.', 400, [1],
        [[220, 450, 3, me(30)], [500, 200, 2], [500, 700, 2], [800, 130, 1], [800, 770, 1], [1100, 200, 2], [1100, 700, 2], [1380, 450, 3, foe(1, 30)]],
        { wells: [{ x: 800, y: 450 }], figs: [{ n: 'The Sickle', s: [1, 3, 5] }, { n: 'The Bell', s: [2, 4, 6] }] }),
      L('binary', 'Binary', 'Two pairs of suns dance around each other.', 320, [1, 0],
        [[800, 780, 3, me(44, { l: 2 })], [240, 200, 3, foe(1, 28)], [1360, 200, 3, foe(2, 28)], ...wheel(2, 480, 520, 110, .02, 2), ...wheel(2, 1120, 520, 110, -.02, 2, .25), [800, 300, 3], [800, 520, 1]]),
      L('clockwork', 'Clockwork', 'Two wheels turn against each other. Hop from the outer to the inner when they line up.', 330, [2],
        [[190, 780, 3, me(36)], [1410, 120, 3, foe(1, 32)], [800, 450, 3, { a: 1 }], ...wheel(3, 800, 450, 165, .022, 1), ...wheel(6, 800, 450, 345, -.009, i => 1 + (i % 2), .04), [190, 420, 1], [1410, 480, 1]],
        { figs: [{ n: 'The Pinion', s: [3, 4, 5] }] }),
      L('grindstone', 'Grindstone', 'Wells on both roads, and wandering suns between them.', 360, [2, 2],
        [[190, 450, 3, me(44, { l: 2 })], [400, 160, 1], [400, 740, 1], [1410, 180, 3, foe(1, 30)], [1410, 720, 3, foe(2, 30)], [1150, 450, 2], ...wheel(3, 760, 450, 190, .014, 2), [760, 450, 3]],
        { wells: [{ x: 1000, y: 130 }, { x: 1000, y: 770 }] }),
      L('grinder', 'The Grinder', 'This titan throws rings that burn flocks in the open. Shelter at its own moons, and strike between two rings.', 460, [0],
        [[190, 190, 3, me(34)], [190, 710, 3, me(34)], [400, 450, 2], ...wheel(6, 980, 450, 290, .010, i => 1 + (i % 2)), [980, 450, 4, foe(1, 60, { titan: 190, pulse: 16, reach: 420 })], [1430, 140, 2, foe(1, 14)], [1430, 760, 1]],
        { goal: { k: 'take', suns: [9] } }),
    ] },
    { name: 'The Herald', about: 'Storm stars and comets', sky: 4, levels: [
      L('between-rings', 'Between the rings', 'The storm star burns every flock in the open. Leave right after a ring passes.', 340, [1],
        [[240, 450, 3, me(30)], [520, 200, 2], [520, 700, 2], [800, 450, 1, { storm: 14 }], [1080, 200, 2], [1080, 700, 2], [1360, 450, 3, foe(1, 30)]],
        { figs: [{ n: 'The Drum', s: [1, 4, 5, 2] }] }),
      L('tail-of-fire', 'Tail of fire', 'Whoever fills the comet first gets its birds and its charge.', 380, [1],
        [[230, 700, 3, me(42)], [230, 250, 1], [560, 520, 2], [800, 780, 1], [800, 130, 1], [1040, 380, 2], [1370, 650, 1], [1370, 200, 3, foe(1, 30)]],
        { comets: [{ x1: -60, y1: 420, x2: 1660, y2: 480, first: 18, every: 60, last: 34, bow: 0 }] }),
      L('storm-road', 'Storm road', 'Two storms, one road. Veil a sun before the big push arrives.', 340, [2, 2],
        [[800, 770, 3, me(40, { l: 2 })], [500, 700, 2], [1100, 700, 2], [500, 420, 1, { storm: 16 }], [1100, 420, 1, { storm: 13 }], [800, 480, 2], [250, 170, 3, foe(1, 30)], [1350, 170, 3, foe(2, 30)], [800, 180, 3], [220, 520, 1], [1380, 520, 1]],
        { figs: [{ n: 'The Keel', s: [1, 0, 2] }] }),
      L('comet-chase', 'Comet chase', 'First to catch four comets wins. Suns near their paths are worth more than big ones.', 260, [1],
        [[220, 450, 3, me(34)], [1380, 450, 3, foe(1, 30)], [500, 170, 1], [500, 730, 1], [800, 330, 2], [800, 570, 2], [1100, 170, 1], [1100, 730, 1]],
        { goal: { k: 'comets', n: 4 }, comets: [{ x1: 800, y1: -60, x2: 800, y2: 960, first: 14, every: 58, last: 26, bow: 0 }, { x1: 120, y1: 960, x2: 1480, y2: -60, first: 36, every: 66, last: 34, bow: 0 }, { x1: 1480, y1: 960, x2: 120, y2: -60, first: 58, every: 66, last: 34, bow: 0 }] }),
      L('drum-circle', 'Drum circle', 'Four small storms, each on its own beat. Learn the rhythm and walk between them.', 460, [2],
        [[180, 160, 3, me(36)], [1420, 740, 3, foe(1, 32)], ...line(3, 500, 120, 1100, 120, 1), ...line(3, 500, 450, 1100, 450, i => i === 1 ? 3 : 2), ...line(3, 500, 780, 1100, 780, 1), [650, 285, 1, { storm: 12, off: 0, reach: 185 }], [950, 285, 1, { storm: 12, off: 3, reach: 185 }], [950, 615, 1, { storm: 12, off: 6, reach: 185 }], [650, 615, 1, { storm: 12, off: 9, reach: 185 }], [180, 500, 1], [1420, 400, 1]],
        { figs: [{ n: 'The Skin', s: [5, 6, 7] }] }),
      L('last-light', 'Last light', 'Everything so far, at once. Three rivals, and one sky.', 460, [3, 2, 2],
        [[200, 740, 3, me(50, { l: 2 })], [1400, 740, 3, foe(1, 30)], [200, 160, 3, foe(2, 30)], [1400, 160, 3, foe(3, 30)], [480, 640, 2], [1120, 640, 2], [480, 260, 2], [1120, 260, 2], [200, 450, 1], [1400, 450, 1], [800, 760, 1], [800, 140, 1], ...wheel(4, 800, 450, 190, .013, i => 1 + (i & 1)), [800, 450, 1, { storm: 18 }]],
        { comets: [{ x1: -60, y1: 450, x2: 1660, y2: 450, first: 50, every: 110, last: 40, bow: 0 }], figs: [{ n: 'The Lantern', s: [8, 0, 4, 10] }, { n: 'The Wheel', s: [12, 13, 14, 15] }] }),
    ] },
    { name: 'The Lamplighter', about: 'Fighting in the dark', sky: 5, levels: [
      L('into-dark', 'Into the dark', 'You only see rival birds near your own suns and flocks. A single bird sent ahead tells you a lot.', 300, [1],
        [[200, 450, 3, me(36)], [430, 200, 1], [430, 700, 1], [640, 450, 2], [820, 170, 2], [820, 730, 2], [1000, 450, 2], [1190, 200, 1], [1190, 700, 1], [1400, 450, 3, foe(1, 30)]],
        { fog: true, figs: [{ n: 'The Wick', s: [4, 3, 5] }] }),
      L('two-candles', 'Two candles', 'You start in two places, and so does your rival. Join your flames before they join theirs.', 330, [1],
        [[170, 450, 2, me(28)], [1430, 450, 2, me(28)], [800, 100, 2, foe(1, 24)], [800, 800, 2, foe(1, 24)], [480, 280, 1], [1120, 280, 1], [480, 620, 1], [1120, 620, 1], [800, 450, 3], [560, 450, 2], [1040, 450, 2]],
        { fog: true, figs: [{ n: 'The Taper', s: [9, 8, 10] }] }),
      L('night-watch', 'Night watch', 'Wild flocks from every side, and you only see them late. Wards first. Have one sun still burning at dawn.', 210, [],
        [[800, 450, 3, me(44, { l: 2 })], ...ring(6, 800, 450, 330, i => i % 3 ? 1 : 2, i => i % 3 ? null : { a: 2 }, 0, 250), [230, 160, 1], [1370, 160, 1], [230, 740, 1], [1370, 740, 1]],
        { fog: true, waves: { first: 12, every: 11, n: 16, add: 10, from: [[-40, 200], [1640, 700], [1640, 200], [-40, 700], [800, -40], [800, 940]] }, goal: { k: 'survive', beats: 210 }, figs: [{ n: 'The Watch', s: [1, 2, 3, 4, 5, 6, 1] }] }),
      L('lighthouse', 'Lighthouse', 'The tower in the middle is a great Ward. Whoever lights it rules the bay.', 430, [1, 1],
        [[800, 450, 3, { a: 2, need: 70 }], [800, 830, 3, me(40)], [180, 200, 3, foe(1, 30)], [1420, 200, 3, foe(2, 30)], ...ring(8, 800, 450, 420, i => i % 2 ? 2 : 1, null, 1 / 16, 290), [800, 90, 1]],
        { fog: true }),
      L('blind-river', 'Blind river', 'Three currents and a pair of gates, all in the dark. Listen for the gate.', 340, [2],
        [[190, 760, 3, me(36)], [1410, 140, 3, foe(1, 32)], [300, 440, 1], [560, 640, 2], [560, 260, 1], [800, 450, 3], [1040, 260, 2], [1040, 640, 1], [1300, 460, 1], [260, 140, 1], [1340, 760, 1]],
        { fog: true, currents: [{ x1: 330, y1: 780, x2: 1250, y2: 780, w: 38 }, { x1: 1270, y1: 120, x2: 350, y2: 120, w: 38 }, { x1: 450, y1: 560, x2: 1150, y2: 340, w: 30 }], gates: [[200, 600, 1180, 760], [1400, 300, 420, 140]] }),
      L('eclipse', 'The Eclipse', 'The titan waits behind the dark disc. You will see its rings before you see its flock.', 420, [1],
        [[180, 450, 3, me(44, { l: 2 })], [360, 190, 2], [360, 710, 2], [640, 450, 2], ...ring(5, 1090, 450, 300, i => i % 2 ? 1 : 2, null, .5, 310), [1090, 450, 4, foe(1, 60, { titan: 280, pulse: 18, reach: 380 })], [1490, 150, 2, foe(1, 24)]],
        { fog: true, goal: { k: 'take', suns: [9] }, figs: [{ n: 'The Penumbra', s: [5, 4, 8] }] }),
    ] },
    { name: 'The Tidekeeper', about: 'Suns that sleep and wake', sky: 6, levels: [
      L('ebb-flow', 'Ebb and flow', 'Sleeping suns hatch nothing and take double damage. When your side sleeps, theirs is awake.', 300, [1],
        [[210, 450, 3, me(36)], [430, 210, 2, { tide: { p: 32, o: 0 } }], [430, 690, 2, { tide: { p: 32, o: 0 } }], [660, 450, 2, { tide: { p: 32, o: 0 } }], [940, 450, 2, { tide: { p: 32, o: 16 } }], [1170, 210, 2, { tide: { p: 32, o: 16 } }], [1170, 690, 2, { tide: { p: 32, o: 16 } }], [1390, 450, 3, foe(1, 32)]],
        { figs: [{ n: 'The Ebb', s: [1, 3, 2] }, { n: 'The Flow', s: [5, 4, 6] }] }),
      L('chequerboard', 'Chequerboard', 'Half the board sleeps while the other half wakes. Move with it.', 360, [0, 0],
        [...[0, 1, 2, 3, 4].flatMap(c => [0, 1, 2].map(r => [260 + c * 270, 170 + r * 280, (c + r) % 2 ? 1 : 2, { tide: { p: 24, o: (c + r) % 2 ? 0 : 12 } }])), [800, 820, 3, me(56, { l: 2 })], [110, 90, 3, foe(1, 26)], [1490, 90, 3, foe(2, 26)]].filter(s => !(s[0] === 800 && s[1] === 730))),
      L('moonpool', 'Moonpool', 'The moons sleep in turn as they circle. One of them is always awake near you.', 330, [1],
        [[180, 160, 3, me(36)], [1420, 740, 3, foe(1, 32)], [800, 450, 3], ...wheel(8, 800, 450, 320, .008, i => 1 + (i % 2), 0, i => ({ tide: { p: 32, o: i * 4 } })), [180, 480, 1], [1420, 420, 1]]),
      L('dry-season', 'Dry season', 'Nothing hatches here. You have these birds and no more: light every sun before they run out.', 60, [],
        [[190, 450, 3, me(190)], [470, 250, 1], [470, 650, 1], [800, 140, 2], [800, 760, 2], [1130, 250, 1], [1130, 650, 1], [1410, 450, 3], [800, 450, 1, { need: 10 }]],
        { still: true, wells: [{ x: 640, y: 450 }, { x: 1000, y: 450 }], goal: { k: 'light', beats: 200 }, currents: [{ x1: 560, y1: 110, x2: 1040, y2: 110, w: 34 }] }),
      L('slack-water', 'Slack water', 'Every current turns toward the middle, and the middle sleeps half the time.', 400, [1, 0],
        [[800, 830, 3, me(40)], [150, 260, 3, foe(1, 30)], [1450, 260, 3, foe(2, 30)], [800, 430, 3, { tide: { p: 40, o: 0 } }], [540, 700, 1], [1060, 700, 1], [420, 460, 2, { tide: { p: 32, o: 8 } }], [1180, 460, 2, { tide: { p: 32, o: 24 } }], [560, 170, 1], [1040, 170, 1], [800, 120, 2, { tide: { p: 32, o: 0 } }]],
        { currents: [{ x1: 800, y1: 740, x2: 800, y2: 520, w: 34 }, { x1: 260, y1: 290, x2: 690, y2: 400, w: 34 }, { x1: 1340, y1: 290, x2: 910, y2: 400, w: 34 }] }),
      L('undertow', 'The Undertow', 'An enormous titan that must sleep. Awake, it is too much for anyone. Asleep, it is only large.', 440, [2],
        [[170, 450, 3, me(44, { l: 2 })], [350, 170, 2], [350, 730, 2], [610, 330, 1], [610, 570, 1], [860, 130, 2, { tide: { p: 32, o: 0 } }], [860, 770, 2, { tide: { p: 32, o: 16 } }], [1450, 150, 2, foe(1, 26)], [1450, 750, 1], [1130, 450, 4, foe(1, 80, { titan: 460, a: 2, tide: { p: 40, o: 0 } })]],
        { goal: { k: 'take', suns: [9] }, figs: [{ n: 'The Net', s: [5, 3, 4, 6] }] }),
    ] },
    { name: 'The Unlit Crown', about: 'Reefs, and the end of the road', sky: 7, levels: [
      L('broken-belt', 'Broken belt', 'The reef takes a third of every flock that crosses it, except through the gaps.', 460, [1],
        [[210, 450, 3, me(36)], [450, 170, 2], [450, 730, 2], [640, 450, 1], [800, 110, 1], [800, 790, 1], [960, 450, 1], [1150, 170, 2], [1150, 730, 2], [1390, 450, 3, foe(1, 32)]],
        { reefs: [{ x1: 800, y1: -100, x2: 800, y2: 1000, loss: .34, gaps: [[800, 110, 75], [800, 790, 75]] }] }),
      L('eggshell', 'Eggshell', 'Your rival sits inside two shells of rock. Find the cracks.', 420, [0],
        [[800, 450, 3, foe(1, 34)], ...ring(3, 800, 450, 165, 1, null, .25), ...ring(5, 800, 450, 330, i => i % 2 ? 2 : 1, null, .1), [150, 150, 3, me(34)], [150, 750, 3, me(34)], [1450, 150, 2], [1450, 750, 2], [150, 450, 1], [1450, 450, 1]],
        { reefs: [{ x: 800, y: 450, r: 245, loss: .3, gaps: [[...on(800, 450, 245, .6), 60], [...on(800, 450, 245, .1), 60]] }, { x: 800, y: 450, r: 415, loss: .25, gaps: [[...on(800, 450, 415, .5), 70], [...on(800, 450, 415, 0), 70]] }] }),
      L('gauntlet', 'The gauntlet', 'A long corridor of Wards, and one great sun at the end of it. Take that and nothing else matters.', 400, [1], []),   // built below
      L('last-nest', 'Last nest', 'They come from all four corners at once. Grow, ward, veil, and still have a sun when it ends.', 230, [],
        [[800, 450, 3, me(50, { l: 2 })], ...ring(5, 800, 450, 210, 1, i => i % 2 ? null : me(6), .25), ...ring(6, 800, 450, 400, 2, i => i % 2 ? { a: 2 } : null, 0, 330)],
        { waves: { first: 16, every: 16, n: 11, add: 7, all: true, from: [[-40, -40], [1640, -40], [-40, 940], [1640, 940]] }, reefs: [{ x: 800, y: 450, r: 300, loss: .25, gaps: [] }], goal: { k: 'survive', beats: 230 } }),
      L('broken-crown', 'Broken crown', 'Four quarters, cut apart by reefs and joined by gates. Three rivals who know what they are doing.', 560, [2, 1, 1],
        [[190, 730, 3, me(50, { l: 2 })], [1410, 730, 3, foe(1, 30)], [190, 170, 3, foe(2, 30)], [1410, 170, 3, foe(3, 30)], ...[[430, 640], [1170, 640], [430, 260], [1170, 260]].map(p => [...p, 2]), ...[[600, 800], [1000, 800], [600, 100], [1000, 100]].map(p => [...p, 1]), [800, 450, 3, { a: 1 }], [560, 450, 1], [1040, 450, 1]],
        { reefs: [{ x1: 800, y1: -100, x2: 800, y2: 350, loss: .4 }, { x1: 800, y1: 550, x2: 800, y2: 1000, loss: .4 }, { x1: 0, y1: 450, x2: 470, y2: 450, loss: .4 }, { x1: 1130, y1: 450, x2: 1600, y2: 450, loss: .4 }], gates: [[290, 560, 1310, 340], [1310, 560, 290, 340]], figs: [{ n: 'The Crown', s: [13, 12, 14] }] }),
      L('unlit-king', 'The unlit king', 'The last titan, and two lieutenants who will not turn on each other. Bring the whole sky with you.', 560, [2, 1],
        [[180, 760, 3, me(56, { l: 2 })], [200, 480, 2, me(16)], [460, 790, 2, me(16)], [1420, 760, 3, foe(1, 30)], [180, 150, 3, foe(2, 30)], [1000, 330, 4, foe(1, 80, { titan: 420, pulse: 20, reach: 400, a: 2 })], [460, 420, 2], [720, 640, 2], [720, 190, 1], [1000, 640, 1, { tide: { p: 32, o: 0 } }], [1330, 480, 2], [1330, 140, 1, { tide: { p: 32, o: 16 } }], [560, 160, 1], [1180, 790, 1]],
        { teams: [0, 1, 1], reefs: [{ x: 1000, y: 330, r: 215, loss: .3, gaps: [[...on(1000, 330, 215, .33), 62], [...on(1000, 330, 215, .9), 62]] }], goal: { k: 'take', suns: [5] }, figs: [{ n: 'The Oath', s: [1, 0, 2] }, { n: 'The March', s: [6, 7, 9] }], comets: [{ x1: -60, y1: 620, x2: 1660, y2: 560, first: 60, every: 120, last: 40, bow: 0 }] }),
    ] },
  ];
  // The gauntlet is a diagonal corridor in a bigger sky, easier to build than to write out.
  { const i = CHAPTERS[7].levels.findIndex(l => l.id === 'gauntlet'), s = [[170, 1010, 3, me(64, { l: 2 })], [170, 760, 2], [430, 1040, 2]];
    for (let k = 0; k < 5; k++) { const x = 520 + k * 270, y = 860 - k * 150; s.push([x, y, k % 2 ? 2 : 1]); if (k > 0) { s.push([x - 95, y - 165, 2, k > 3 ? foe(1, 6, { a: 2 }) : { a: 2 }]); s.push([x + 95, y + 165, 1, null]); } }
    s.push([1840, 120, 3, foe(1, 30, { l: 2 })]);
    CHAPTERS[7].levels[i] = L('gauntlet', 'The gauntlet', 'A long corridor of Wards, and one great sun at the end of it. Take that and nothing else matters.', 400, [0], s, { w: 2000, h: 1125, goal: { k: 'take', suns: [s.length - 1] } }); }

  /** What a goal asks for, in a few words. */
  function goalText(l) {
    const g = l.goal; if (!g) return !l.bots.length ? 'See what happens' : l.bots.length > 1 && !l.teams ? 'Beat every rival' : 'Beat your rival';
    const t = b => { const s = Math.round(b * BEAT / TPS); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
    return g.k === 'take' ? (l.map.suns[g.suns[0]].titan ? 'Take the titan' : g.suns.length > 1 ? 'Take the marked suns' : 'Take the marked sun') : g.k === 'hold' ? `Keep the marked ${g.suns.length > 1 ? 'suns' : 'sun'} lit for ${t(g.beats)}` : g.k === 'survive' ? `Still have a sun after ${t(g.beats)}` : g.k === 'comets' ? `Be first to catch ${g.n} comets` : `Light every sun within ${t(g.beats)}`;
  }
  /** Seats for a level: you, its bots, and the wild flock if there are waves. */
  function seats(l) { const n = [{}, ...l.bots.map(b => ({ bot: true, level: b }))]; if (l.map.waves) n.push({ wild: true }); n.forEach((s, i) => { s.team = l.teams ? l.teams[i] : i; }); return n; }
  // Medals from the first release were saved by position; this is where those levels are now.
  const OLD = ['first-light', 'taller-flames', 'fork', 'three-wings', 'join-dots', 'four-trades', 'thorn-hedge', 'long-weave', 'side-door', 'downstream', 'crossing', 'toll-road', 'turning-wheel', 'event-horizon', 'binary', 'grindstone', 'between-rings', 'tail-of-fire', 'storm-road', 'last-light'];
  const LEVELS = CHAPTERS.flatMap((c, i) => c.levels.map((l, j) => ({ ...l, sky: c.sky, chap: c.name, at: [i, j] })));
  return { CHAPTERS, LEVELS, goalText, seats, OLD };
})();
