import { ID, MAP_NAME } from '../island.js';
export const MIL_MAPS = [
  {
    id: ID,
    name: MAP_NAME,
    desc: 'Use the island depots to supply forward bases and seven sectors.',
  },
];
export const mapId = () => ID;
export function canCapture(sectors, team, id, chain) {
  if (!chain?.length) {
    return true;
  }
  const line = team === 0 ? chain : [...chain].reverse();
  const index = line.indexOf(id);
  if (index < 0) {
    return false;
  }
  if (sectors.find((sector) => sector.id === id)?.owner === team) {
    return true;
  }
  return line
    .slice(0, index)
    .every((key) => sectors.find((sector) => sector.id === key)?.owner === team);
}
