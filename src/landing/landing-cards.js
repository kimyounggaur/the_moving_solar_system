// All physics values are SI, all angles in degrees. No art/scene imports here.
export const EARTH = Object.freeze({
  id: 'earth', gm: 3.98600436e14, radius: 6371000, distance: 384400000,
});

export const MOON = Object.freeze({
  id: 'moon', name: '달', method: '역추진', gm: 4.9028e12, radius: 1737400, atmosphere: null,
  site: '고요의 바다', latitude: 0.67416, longitude: 23.47314,
  history: '1969년 아폴로 11호가 내린 곳', visited: true,
  siteSource: 'https://nssdc.gsfc.nasa.gov/planetary/lunar/lunar_sites.html',
  sunSource: 'https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_18-27_LM_Lunar_Landing.htm',
  gearSource: 'https://ntrs.nasa.gov/citations/19720018253',
  sunAzimuth: 90, sunElevation: 10.8, skyBody: EARTH,
  startHeight: 150, startSpeed: 8, thrust: 6, soft: 2, rough: 3,
  terrain: '회색 평원', rocks: 160, mobileRocks: 110,
});

export const LANDING_CARDS = Object.freeze({ moon: MOON });
