// Builds the ready-made location maps into js/core/maps/*.js and docs/maps/*.json.
// Run: node tools/build-maps.mjs   (Docklands container yard is hand-converted and not rebuilt here.)
import fs from 'node:fs';
import { MapKit } from './mapkit.mjs';
import { validateMap, stringifyMap, normalizeMapJson } from '../js/core/mapfmt.js';

const maps = [];
const add = (k) => { maps.push(k); return k; };
const sideSpawns = (k, rows = [5, 10]) => { k.spawn('P', 1, rows[0], 2, rows[1]); k.spawn('E', k.w - 3, k.h - 1 - rows[1], k.w - 2, k.h - 1 - rows[0]); };

// ---------------- Docklands: Fish Market Wharf ----------------
// v0.25.2 layout: two market stall rows make tight alleys either side of the lorry lane (the open
// forklift loading lane), gas tanks sit by the warehouse fronts and the ice-box stacks.
{
  const k = add(new MapKit({ id: 'fish_wharf', name: 'Fish Market Wharf', theme: 'docklands', env: { time: 'night', weather: 'rain' }, notes: 'Night market on the quay: stalls, ice boxes, forklifts and a crane base. Watch the gas tanks.' }));
  k.ground('~', 0, 0, 2, 15).ground('=', 3, 0, 3, 15);
  k.ground('a', 4, 7, 21, 8); // lorry lane
  k.obj('warehouse', 9, 0, { hue: 'blue' }).obj('warehouse', 13, 0, { hue: 'rust' });
  k.obj('boat', 1, 3, { hue: 'tug' }).obj('boat', 1, 11, { hue: 'work' });
  k.spawn('P', 4, 4, 5, 11); k.spawn('E', 19, 4, 20, 11);
  // north market: stall rows at y=4 and y=6 with a one-tile market alley between them
  for (const [x, y, h] of [[7, 4, 'red'], [9, 4, 'blue'], [12, 4, 'green'], [6, 6, 'green'], [8, 6, 'red'], [11, 6, 'blue']]) k.obj('fish_stall', x, y, { hue: h, dir: 'E' });
  // south market: stall rows at y=9 and y=11, offset from the north rows
  for (const [x, y, h] of [[10, 9, 'green'], [13, 9, 'red'], [15, 9, 'blue'], [9, 11, 'blue'], [12, 11, 'green'], [14, 11, 'red']]) k.obj('fish_stall', x, y, { hue: h, dir: 'E' });
  // ice boxes stacked at the ends of the stall rows
  k.obj('ice_box', 6, 4).obj('ice_box', 14, 6).obj('ice_box', 7, 9).obj('ice_box', 16, 11);
  // lorry lane: forklifts and crates left on the loading lane
  k.obj('forklift', 6, 8, { dir: 'E', hue: 'yellow' }).obj('forklift', 16, 7, { dir: 'S', hue: 'orange' });
  k.props('x', [[10, 7], [13, 8], [17, 8]]);
  k.obj('crane_base', 15, 5).obj('crane_base', 18, 12);
  k.obj('container', 19, 12, { len: 2, dir: 'E', hue: 'teal' }).obj('container', 18, 1, { len: 1, dir: 'S', hue: 'red', stack: 2 });
  k.obj('container', 6, 1, { len: 2, dir: 'E', hue: 'mustard' });
  // hazards by the warehouse fronts and beside the ice-box stacks
  k.obj('gas_tank', 12, 1).obj('gas_tank', 15, 2);
  k.props('b', [[6, 5], [16, 10]]);
  k.obj('bollard', 4, 2).obj('bollard', 4, 13).obj('traps', 5, 14).obj('traps', 12, 13);
  k.props('l', [[4, 6], [12, 8], [20, 3], [20, 13]]);
  k.prop('B', 18, 7);
}

// ---------------- Velvet Den: Neon Strip ----------------
// v0.25.2 layout: cars parked along both kerbs, street furniture on the pavements as two side
// flanking routes, the zebra crossing left open as the kill zone, a barrel by the dumpster alley.
{
  const k = add(new MapKit({ id: 'neon_strip', name: 'Neon Strip', theme: 'velvet', notes: 'A wet night street: shopfronts both sides, parked cars that go up when shot.' }));
  k.ground('p', 0, 0, 21, 4).ground('p', 0, 11, 21, 15).ground('a', 0, 5, 21, 10);
  k.ground('p', 9, 5, 12, 10); // central crossing
  sideSpawns(k, [5, 10]);
  k.obj('neon_shop', 4, 0, { hue: 'pink' }).obj('neon_shop', 9, 0, { hue: 'amber' }).obj('neon_shop', 15, 0, { hue: 'cyan' });
  k.obj('neon_shop', 5, 15, { hue: 'amber' }).obj('neon_shop', 11, 15, { hue: 'pink' }).obj('neon_shop', 16, 15, { hue: 'cyan' });
  // cars parked along the kerbs (north kerb y=5, south kerb y=10), clear of the crossing
  k.obj('sedan', 3, 5, { dir: 'E', hue: 'red' }).obj('sedan', 16, 5, { dir: 'E', hue: 'black' });
  k.obj('sedan', 6, 10, { dir: 'E', hue: 'blue' }).obj('sedan', 16, 10, { dir: 'E', hue: 'taxi' });
  // north pavement: dumpster alley, bins, planters, phone box, bus shelter
  k.obj('dumpster', 1, 2, { dir: 'E', hue: 'green' });
  k.obj('bin', 3, 3).obj('bin', 14, 3);
  k.obj('planter', 6, 3).obj('planter', 17, 4);
  k.obj('phone_box', 12, 3);
  k.obj('bus_shelter', 19, 3, { dir: 'E' });
  k.obj('neon_sign', 3, 1, { hue: 'pink' });
  // south pavement
  k.obj('dumpster', 20, 13, { dir: 'E', hue: 'green' });
  k.obj('bus_shelter', 2, 12, { dir: 'E' });
  k.obj('planter', 5, 12).obj('planter', 13, 12);
  k.obj('phone_box', 9, 12);
  k.obj('bin', 7, 13).obj('bin', 16, 12);
  k.obj('neon_sign', 18, 14, { hue: 'cyan' });
  // road: one crate spill and one roadwork barrier break the long sightlines without filling the road
  k.prop('x', 8, 6); k.prop('B', 13, 9); k.prop('B', 6, 9);
  // hazards: barrel by the north dumpster alley, barrel by the south phone box
  k.prop('b', 2, 3); k.prop('b', 18, 11);
  k.props('l', [[2, 4], [11, 4], [9, 11], [18, 11]]);
}

// ---------------- Velvet Den: Club Velvet ----------------
{
  const k = add(new MapKit({ id: 'club_velvet', name: 'Club Velvet', theme: 'velvet', env: { weather: 'clear', indoor: true }, notes: 'Fight through the club: booths, speaker stacks and the bar. Two doors each side.' }));
  k.ground('a', 0, 0, 21, 15).ground('p', 0, 0, 21, 2).ground('p', 0, 13, 21, 15);
  sideSpawns(k, [5, 10]);
  k.room('club', 5, 3, 16, 12, { doors: [[5, 6], [5, 9], [16, 6], [16, 9], [10, 12], [11, 3]] });
  // bar along the top, booths around a dance floor
  k.props('k', [[8, 5], [9, 5], [12, 10], [13, 10]]);
  k.sym('booth', 7, 8, { dir: 'E', hue: 'red', hue2: 'purple' });
  k.sym('booth', 9, 10, { dir: 'E', hue: 'purple', hue2: 'red' });
  k.sym('speakers', 6, 4).sym('speakers', 10, 7);
  k.sym('rope', 10, 13, { dir: 'E' });
  k.sym('sedan', 1, 1, { dir: 'E', hue: 'black', hue2: 'red' });
  k.sym('dumpster', 3, 4, { dir: 'S', hue: 'blue' });
  k.sym('bin', 2, 13).sym('bin', 3, 11);
  k.sym('neon_sign', 13, 2, { hue: 'pink', hue2: 'cyan' });
  k.symProp('b', [[17, 2]]); k.symProp('x', [[3, 7]]); k.symProp('l', [[8, 1]]);
}

// ---------------- Swamp Syndicate: Gator Farm ----------------
{
  const k = add(new MapKit({ id: 'gator_farm', name: 'Gator Farm', theme: 'bayou', notes: 'Boardwalks over black water, a fenced gator pen and moonshine stills (they burn).' }));
  // channels of water with boardwalk crossings
  k.ground('~', 0, 0, 21, 1).ground('~', 0, 14, 21, 15);
  k.ground('~', 6, 2, 7, 13).ground('~', 14, 2, 15, 13);
  k.ground('b', 6, 4, 7, 4).ground('b', 6, 11, 7, 11).ground('b', 14, 4, 15, 4).ground('b', 14, 11, 15, 11);
  k.ground('b', 6, 7, 7, 8).ground('b', 14, 7, 15, 8);
  k.ground('b', 0, 2, 21, 2).ground('b', 0, 13, 21, 13);
  k.ground('e', 9, 5, 12, 10);
  sideSpawns(k, [5, 10]);
  // gator pen in the middle
  const pen = []; for (let x = 9; x <= 12; x++) { pen.push([x, 5], [x, 10]); }
  for (let y = 6; y <= 9; y++) { if (y === 7 || y === 8) continue; pen.push([9, y], [12, y]); }
  for (const [x, y] of pen) if (!((x === 10 || x === 11) && (y === 5 || y === 10))) k.obj('gator_fence', x, y);
  k.sym('stilt_shack', 6, 0, { dir: 'E', hue: 'tin', hue2: 'plank' });
  k.sym('stilt_shack', 2, 14, { dir: 'E', hue: 'plank', hue2: 'tin' });
  k.ground('m', 9, 1, 12, 1).ground('m', 9, 14, 12, 14);
  k.sym('rusty_boat', 10, 1, { dir: 'E', hue: 'rust', hue2: 'green' });
  k.sym('still', 4, 4).sym('still', 11, 3);
  k.sym('stump', 3, 8).sym('stump', 9, 12);
  k.sym('tyres', 4, 11).sym('traps', 8, 6).sym('traps', 12, 4);
  k.sym('tree', 1, 3).sym('tree', 5, 12);
  k.sym('reeds', 8, 3).sym('reeds', 8, 9).sym('reeds', 5, 6);
  k.sym('lantern', 7, 2).sym('lantern', 10, 7);
  k.symProp('x', [[4, 9]]); k.symProp('b', [[3, 6]]);
}

// ---------------- Iron Claw: Foundry Floor ----------------
// v0.25.2 layout: presses set apart as sightline blockers that split the floor into pockets, long
// conveyor belts with crossover gaps as side lanes, gas tanks and barrels beside the presses and skips.
{
  const k = add(new MapKit({ id: 'foundry', name: 'Foundry Floor', theme: 'ironclaw', notes: 'Inside the works: presses, conveyors, pipe runs and gas tanks. Catwalk grates are flat walkways.' }));
  k.ground('f', 0, 0, 21, 15);
  k.ground('c', 0, 7, 21, 8).ground('c', 10, 0, 11, 15);
  sideSpawns(k, [5, 10]);
  k.room('works', 0, 0, 5, 3, { doors: [[3, 3]] });
  k.room('works', 16, 12, 21, 15, { doors: [[18, 12]] });
  k.props('k', [[2, 1]]); k.props('h', [[4, 1]]); k.props('k', [[19, 14]]); k.props('h', [[17, 13]]);
  // presses: tall full cover that blocks sightlines
  k.obj('press', 6, 2, { dir: 'E', hue: 'green' });
  k.obj('press', 14, 4, { dir: 'S', hue: 'orange' });
  k.obj('press', 7, 11, { dir: 'S', hue: 'green' });
  k.obj('press', 12, 12, { dir: 'E', hue: 'orange' });
  // conveyor belts running north-south at x=4..5 and x=17, with crossover gaps
  k.obj('conveyor', 4, 5, { dir: 'S' }).obj('conveyor', 4, 10, { dir: 'S' });
  k.obj('conveyor', 18, 6, { dir: 'S' }).obj('conveyor', 18, 9, { dir: 'S' });
  // pipe runs and half cover
  k.obj('pipes', 9, 4, { dir: 'S' }).obj('pipes', 9, 5, { dir: 'S' });
  k.obj('pipes', 15, 10, { dir: 'E' }).obj('pipes', 16, 10, { dir: 'E' });
  k.obj('scrap', 6, 9).obj('scrap', 16, 5);
  k.obj('beams', 8, 6, { dir: 'S' }).obj('beams', 13, 8, { dir: 'E' });
  k.obj('workbench', 13, 11, { dir: 'E' }).obj('workbench', 8, 3, { dir: 'E' });
  k.obj('skip', 18, 3, { dir: 'E', hue: 'yellow' }).obj('skip', 3, 12, { dir: 'E', hue: 'yellow' });
  k.obj('forklift', 15, 8, { dir: 'E', hue: 'orange' }).obj('forklift', 6, 7, { dir: 'E', hue: 'orange' });
  // hazards beside strong cover: gas tanks by the presses, barrels by the skip and the south press
  k.obj('gas_tank', 8, 1).obj('gas_tank', 14, 14);
  k.props('b', [[6, 12], [16, 3], [9, 10]]);
  k.props('x', [[13, 6], [8, 9]]);
  k.props('l', [[9, 1], [15, 14]]);
}

// ---------------- Iron Claw: Rail Sidings ----------------
{
  const k = add(new MapKit({ id: 'rail_sidings', name: 'Rail Sidings', theme: 'ironclaw', env: { time: 'dusk', weather: 'clear' }, notes: 'Three tracks of parked wagons with gaps to slip through, scrap heaps and a signal shed.' }));
  k.ground('e', 0, 0, 21, 15);
  k.ground('t', 0, 3, 21, 3).ground('t', 0, 7, 21, 8).ground('t', 0, 12, 21, 12);
  sideSpawns(k, [4, 11]);
  k.sym('wagon', 5, 3, { dir: 'E', hue: 'rust', hue2: 'blue' }).sym('wagon', 9, 3, { dir: 'E', hue: 'black' });
  k.sym('wagon', 14, 3, { dir: 'E', hue: 'blue', hue2: 'rust' });
  k.sym('wagon', 7, 7, { dir: 'E', hue: 'black', hue2: 'rust' });
  k.sym('scrap', 4, 5).sym('scrap', 12, 5).sym('tyres', 8, 10).sym('tyres', 17, 1);
  k.sym('container', 2, 13, { len: 2, dir: 'E', hue: 'rust' });
  k.sym('gas_tank', 11, 10).sym('beams', 6, 1, { dir: 'E' }).sym('crane_base', 15, 10);
  k.room('works', 9, 13, 13, 15, { doors: [[13, 14]] });
  k.props('k', [[10, 14]]);
  k.symProp('b', [[3, 9]]); k.symProp('x', [[14, 6]]); k.symProp('l', [[1, 2]]);
}

// ---------------- Grey Pack: Back Streets ----------------
{
  const k = add(new MapKit({ id: 'back_streets', name: 'Back Streets', theme: 'estate', notes: 'Terraced houses with cut-away rooms, back gardens, a garage row and a back alley.' }));
  k.ground('a', 0, 7, 21, 8);
  k.ground('g', 0, 4, 21, 6).ground('g', 0, 9, 21, 11);
  sideSpawns(k, [6, 9]);
  // terraces north (doors to gardens) and south
  k.room('house', 4, 0, 8, 3, { doors: [[6, 3]] });
  k.room('house', 8, 0, 12, 3, { doors: [[10, 3]] });
  k.room('house', 9, 12, 13, 15, { doors: [[11, 12]] });
  k.room('house', 13, 12, 17, 15, { doors: [[15, 12]] });
  k.props('k', [[5, 1], [9, 2], [12, 14], [16, 13]]); k.props('h', [[7, 1], [11, 1], [10, 14], [14, 13]]);
  k.sym('garage', 14, 1, { dir: 'E', hue: 'grey', hue2: 'green' }).sym('garage', 17, 1, { dir: 'E', hue: 'blue', hue2: 'grey' });
  const gf = [[4, 5], [5, 5], [7, 5], [8, 5], [9, 5], [11, 5], [12, 5]];
  for (const [x, y] of gf) { k.obj('garden_fence', x, y); const [a, b] = k.mx(x, y, 'garden_fence'); k.obj('garden_fence', a, b); }
  k.sym('hedge', 1, 4).sym('hedge', 2, 4);
  k.sym('sedan', 15, 8, { dir: 'E', hue: 'blue', hue2: 'red' });
  k.sym('bin', 6, 6).sym('bin', 10, 6).sym('skip', 3, 1, { dir: 'S', hue: 'yellow', hue2: 'blue' });
  k.sym('tree', 13, 5).sym('bench', 16, 6, { dir: 'E' });
  k.symProp('l', [[3, 7]]); k.symProp('x', [[9, 9]]); k.symProp('b', [[12, 8]]);
}

// ---------------- Grey Pack: Corner Shop & Park ----------------
{
  const k = add(new MapKit({ id: 'corner_shop', name: 'Corner Shop & Park', theme: 'estate', env: { time: 'night', weather: 'clear' }, notes: 'A corner shop and houses face a little park across the road. Bus stop, postbox, parked cars.' }));
  k.ground('a', 0, 6, 21, 8).ground('p', 0, 5, 21, 5).ground('p', 0, 9, 21, 9);
  k.ground('g', 0, 10, 21, 15);
  k.ground('p', 9, 10, 12, 15); // park path
  k.spawn('P', 1, 6, 3, 9); k.spawn('E', 18, 6, 20, 9);
  k.room('shop', 3, 0, 9, 4, { doors: [[6, 4]] });
  k.props('h', [[4, 1], [5, 1], [7, 1]]); k.props('k', [[8, 3]]);
  k.room('house', 10, 0, 14, 4, { doors: [[12, 4]] });
  k.props('k', [[11, 2]]); k.props('h', [[13, 1]]);
  k.obj('garage', 16, 1, { dir: 'E', hue: 'green' }).obj('garage', 18, 1, { dir: 'E', hue: 'grey' });
  k.obj('bin', 1, 2).obj('bin', 2, 2).obj('postbox', 2, 5).obj('phone_box', 15, 5);
  k.obj('bus_shelter', 9, 9, { dir: 'E' });
  k.obj('sedan', 5, 6, { dir: 'E', hue: 'red' }).obj('sedan', 14, 8, { dir: 'E', hue: 'taxi' });
  k.obj('van', 10, 6, { dir: 'E', hue: 'white' });
  k.obj('tree', 3, 12).obj('tree', 7, 14).obj('tree', 15, 11).obj('tree', 18, 14).obj('tree', 13, 13);
  for (const x of [1, 2, 3, 4, 5, 6]) k.obj('hedge', x, 10);
  for (const x of [15, 16, 17, 18, 19, 20]) k.obj('hedge', x, 10);
  k.obj('bench', 8, 12, { dir: 'S' }).obj('bench', 11, 12, { dir: 'S' }).obj('bench', 5, 13, { dir: 'E' });
  k.obj('skip', 19, 4, { dir: 'E', hue: 'blue' }).obj('planter', 17, 12).obj('planter', 2, 13);
  k.props('b', [[17, 4], [8, 10]]); k.props('x', [[13, 5], [4, 9]]); k.props('l', [[1, 5], [11, 9], [19, 9]]);
  k.prop('B', 16, 7); k.prop('B', 7, 7);
}

// ---------------- write ----------------
const ok = [];
let bad = 0;
const ONLY = process.argv.slice(2);
for (const k of maps) {
  if (ONLY.length && !ONLY.includes(k.id)) continue;
  const pr = k.problems();
  if (pr.length) { bad++; console.log(`✗ ${k.id} layout:`, pr); }
  const j = normalizeMapJson(k.json());
  const v = validateMap(j);
  if (v.errors.length) { bad++; console.log(`✗ ${k.id}:`, v.errors); }
  if (v.warnings.length) console.log(`! ${k.id}:`, v.warnings);
  const txt = stringifyMap(j);
  const C = k.id.toUpperCase();
  fs.writeFileSync(`js/core/maps/${k.id}.js`, `// Built-in map "${k.name}" (${k.theme}). Generated by tools/build-maps.mjs — edit there, not here.\nexport const ${C} = ${txt};\n`);
  fs.writeFileSync(`docs/maps/${k.id}.json`, txt + '\n');
  ok.push(k);
}
console.log(`${ok.length} maps written, ${bad} with errors`);
if (bad) process.exitCode = 1;
