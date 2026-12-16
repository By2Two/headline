export const ID = 'santa-luz';
export const MAP_NAME = 'Santa Luz';
export const SEA = 24;
export const MAIN_BASES = [
  { team: 0, name: 'North Point', x: -130, z: -1350, r: 122 },
  { team: 1, name: 'South Haven', x: 250, z: 1370, r: 122 },
];
export const SECTORS = [
  { id: 'A', name: 'North Terrace', x: -410, z: -920, r: 95, kind: 'village' },
  { id: 'B', name: 'Luz Airfield', x: -960, z: -472, r: 108, kind: 'airfield' },
  { id: 'C', name: 'Sierra Relay', x: 835, z: -620, r: 90, kind: 'hill' },
  { id: 'D', name: 'Santa Luz', x: 0, z: -30, r: 122, kind: 'village' },
  { id: 'E', name: 'East Freight Terminal', x: 1150, z: 210, r: 102, kind: 'industrial' },
  { id: 'F', name: 'Caldera', x: -100, z: 770, r: 95, kind: 'hill' },
  { id: 'G', name: 'Vila Sul', x: 745, z: 900, r: 96, kind: 'village' },
];
export const DEPOTS = [
  { id: 0, name: 'North Stores', x: -130, z: -1090, r: 38 },
  { id: 1, name: 'South Stores', x: 250, z: 1110, r: 38 },
  { id: 2, name: 'West Freight', x: -810, z: -100, r: 35 },
  { id: 3, name: 'Pine Junction', x: 590, z: -210, r: 35 },
  { id: 4, name: 'Cove Yard', x: 420, z: 510, r: 35 },
];
export const TOWNS = [
  { name: 'North Terrace', x: -410, z: -920, r: 155, houses: 24 },
  { name: 'Santa Luz', x: 0, z: -30, r: 195, houses: 44 },
  { name: 'Vila Sul', x: 745, z: 900, r: 158, houses: 26 },
  { name: 'Las Salinas', x: -580, z: 120, r: 104, houses: 13 },
  { name: 'Monte Azul', x: 440, z: -900, r: 106, houses: 13 },
  { name: 'Ponta Verde', x: 980, z: 560, r: 110, houses: 14 },
  { name: 'São Bento', x: 160, z: 520, r: 105, houses: 12 },
  { name: 'Faro', x: 1330, z: -340, r: 88, houses: 9 },
  { name: 'Alto', x: -290, z: 995, r: 85, houses: 10 },
];
export const FIELDS = [
  [-785, -1040, -635, -865],
  [-604, -804, -450, -690],
  [-240, -805, -80, -590],
  [130, -1140, 302, -936],
  [380, -785, 542, -654],
  [680, -430, 796, -270],
  [207, -190, 350, -30],
  [225, 125, 383, 290],
  [584, 199, 753, 335],
  [497, 701, 630, 829],
  [649, 1045, 839, 1155],
  [60, 805, 227, 990],
  [-455, 693, -310, 847],
  [312, 565, 476, 683],
  [830, 390, 950, 490],
];
const highway = (name, ...pts) => ({ name, pts, kind: 'asphalt' });
const track = (name, ...pts) => ({ name, pts, kind: 'dirt' });
export const ROADS = [
  highway('North motor pool', [-191, -1275], [-191, -1205], [-163, -1132], [-130, -1090]),
  highway('South motor pool', [189, 1295], [189, 1225], [215, 1150], [250, 1110]),
  highway(
    'Trans Luz',
    [-130, -1270],
    [-130, -1090],
    [-125, -855],
    [-40, -610],
    [50, -390],
    [0, -170],
    [0, -30],
    [0, 130],
    [90, 320],
    [160, 520],
    [250, 770],
    [250, 1110],
    [250, 1290],
  ),
  highway(
    'Airport express',
    [-130, -1090],
    [-260, -1030],
    [-410, -920],
    [-510, -780],
    [-480, -620],
    [-520, -472],
    [-755, -472],
    [-960, -472],
    [-1180, -472],
    [-1280, -350],
    [-1190, -195],
    [-980, -100],
    [-810, -100],
    [-580, 120],
  ),
  highway(
    'North coast',
    [-130, -1090],
    [120, -1040],
    [440, -900],
    [640, -780],
    [835, -620],
    [1100, -595],
    [1330, -340],
    [1360, -40],
    [1150, 210],
  ),
  highway(
    'East coast',
    [1150, 210],
    [1070, 390],
    [980, 560],
    [875, 740],
    [745, 900],
    [560, 1030],
    [250, 1110],
  ),
  highway(
    'Old port road',
    [-810, -100],
    [-570, -180],
    [-320, -110],
    [-145, -30],
    [0, -30],
    [156, -30],
    [390, -112],
    [590, -210],
    [800, -80],
    [970, 120],
    [1150, 210],
  ),
  highway(
    'Estuary viaduct',
    [-580, 120],
    [-476, 235],
    [-470, 340],
    [-470, 450],
    [-458, 565],
    [-305, 675],
    [-100, 770],
    [80, 760],
    [250, 770],
    [470, 830],
    [745, 900],
  ),
  highway(
    'South arc',
    [250, 1110],
    [50, 1150],
    [-170, 1130],
    [-290, 995],
    [-250, 858],
    [-100, 770],
  ),
  highway('Cove boulevard', [160, 520], [420, 510], [675, 460], [980, 560]),
  track('Pine ridge', [440, -900], [385, -630], [450, -450], [590, -210], [710, -419], [835, -620]),
  track('Service road', [-520, -472], [-345, -440], [-40, -610], [183, -565], [385, -630]),
  track('West causeway', [-580, 120], [-305, 181], [-120, 225], [0, 130]),
  track('Reservoir trail', [590, -210], [510, 48], [513, 260], [420, 510], [520, 690], [745, 900]),
  track('High pass', [90, 320], [-65, 510], [-100, 770]),
  track('Harbor bypass', [1330, -340], [1080, -272], [800, -80]),
  highway(
    'Mercado',
    [-145, -30],
    [-123, -150],
    [0, -170],
    [132, -151],
    [156, -30],
    [127, 112],
    [0, 130],
    [-133, 94],
    [-145, -30],
  ),
  highway('Civic avenue', [-123, -150], [-65, -91], [0, -30], [70, 45], [127, 112]),
  track('Cathedral steps', [-133, 94], [-70, 27], [0, -30], [76, -89], [132, -151]),
  highway('Orchard loop', [-260, -1030], [-404, -1035], [-528, -967], [-540, -868], [-510, -780]),
  track('Old mill', [-528, -967], [-410, -920], [-279, -875], [-125, -855]),
  highway('Marina loop', [875, 740], [890, 899], [803, 1000], [690, 1009], [560, 1030]),
  track('Chapel road', [690, 1009], [648, 920], [665, 808], [745, 900], [890, 899]),
  track('Bay farms', [-458, 565], [-520, 778], [-420, 956], [-290, 995]),
  highway('Terminal spur', [-755, -472], [-765, -305], [-810, -100]),
];
// Clockwise outline in metres. The western inlet narrows under the viaduct.
const coast = [
  [-1530, -1540],
  [-1160, -1650],
  [-850, -1580],
  [-400, -1765],
  [40, -1740],
  [215, -1510],
  [565, -1435],
  [893, -1570],
  [1120, -1340],
  [1080, -1100],
  [1370, -947],
  [1510, -725],
  [1800, -700],
  [1860, -530],
  [1580, -220],
  [1530, 75],
  [1620, 394],
  [1510, 690],
  [1560, 910],
  [1210, 1040],
  [960, 1280],
  [730, 1370],
  [485, 1600],
  [230, 1735],
  [-135, 1660],
  [-557, 1480],
  [-905, 1190],
  [-681, 1208],
  [-610, 1030],
  [-790, 886],
  [-682, 575],
  [-585, 475],
  [-460, 425],
  [-254, 414],
  [-183, 360],
  [-348, 345],
  [-500, 352],
  [-730, 282],
  [-904, 330],
  [-1120, 237],
  [-1300, 335],
  [-1485, 196],
  [-1620, -110],
  [-1730, 0],
  [-1825, -232],
  [-1660, -545],
  [-1615, -850],
  [-1285, -950],
  [-1140, -1193],
  [-1050, -1360],
  [-1265, -1460],
];
const segments = coast.map(([east, north], index) => {
  const next = coast[(index + 1) % coast.length];
  const deltaX = next[0] - east;
  const deltaZ = next[1] - north;
  return { east, north, deltaX, deltaZ, inverse: 1 / (deltaX * deltaX + deltaZ * deltaZ) };
});
export function coastDistance(positionX, positionZ) {
  let squared = Infinity;
  let inside = false;
  for (const edge of segments) {
    const east = positionX - edge.east;
    const north = positionZ - edge.north;
    if (north < 0 !== north < edge.deltaZ && east < (edge.deltaX * north) / edge.deltaZ)
      inside = !inside;
    const fraction = Math.min(
      1,
      Math.max(0, (east * edge.deltaX + north * edge.deltaZ) * edge.inverse),
    );
    squared = Math.min(
      squared,
      (east - edge.deltaX * fraction) ** 2 + (north - edge.deltaZ * fraction) ** 2,
    );
  }
  const islet = 1 - Math.hypot((positionX + 1280) / 92, (positionZ - 800) / 148);
  return Math.max(islet * 92, (inside ? 1 : -1) * Math.sqrt(squared));
}
export const runwayDistance = (east, north) =>
  Math.max(Math.abs(east + 1030) - 409, Math.abs(north + 622) - 28);
