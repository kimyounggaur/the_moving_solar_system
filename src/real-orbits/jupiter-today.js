import { toEcliptic, toSceneKm } from './earth-moon.js';

export const JUPITER_RADIUS_KM = 71492;
export const MOONS = [
  {id:'io',label:'이오',color:'#ffd37f'},
  {id:'europa',label:'유로파',color:'#93dbff'},
  {id:'ganymede',label:'가니메데',color:'#f1ac99'},
  {id:'callisto',label:'칼리스토',color:'#bdd8af'},
];

export function jupiterAt(A,utcMs) {
  const vectors = A.JupiterMoons(new Date(utcMs));
  // JupiterMoons positions are relative to Jupiter, not to the Sun.
  const positions = MOONS.map(({id}) => {
    const {x,y,z} = toSceneKm(toEcliptic(A,vectors[id]));
    return { id, xKm:x, yKm:y, zKm:z };
  });
  return { utcMs, positions, viewpoint:'황도 북쪽에서', version:'astronomy-engine@2.1.19', mode:'actual' };
}
