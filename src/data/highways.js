export const HIGHWAYS = [
  {
    id: 'dwarka',
    name: 'Dwarka Expressway',
    region: 'INDIA • FEATURED',
    badge: '10-LANE EXPRESSWAY • UNDERPASS TUNNEL • FASTAG ₹85',
    description:
      'Ultra-wide 10-lane Indian expressway past IGI Airport Tunnel & Gurugram skyline. Slow down at FASTag Toll Plazas (₹85), illuminate deep underpass tunnels, and evade 5-Star Police Chases.',
    hasPolice: true,
    defaultNight: false,
    accentColor: '#00f0ff',
    gantryTexts: [
      { top: 'IGI AIRPORT TUNNEL  2 KM', sub: 'DWARKA SECTOR 21  5 KM', speed: '100' },
      { top: 'YASHOBHOOMI SECTOR 25', sub: 'GURUGRAM  14 KM', speed: '100' },
      { top: 'FASTAG TOLL PLAZA', sub: 'KEEP LEFT • FEE ₹85', speed: '60' },
      { top: 'SHIV MURTI UNDERPASS', sub: 'TURN ON HEADLIGHTS', speed: '80' },
    ],
  },
  {
    id: 'yashobhoomi',
    name: 'Yashobhoomi – Dwarka Sector 25',
    region: 'INDIA • LANDMARK BOULEVARD',
    badge: 'IICC CONVENTION COMPLEX • AIRPORT METRO • FASTAG ₹85',
    description:
      'Ultra-modern 8-lane expressway passing the iconic curved glass-and-steel Yashobhoomi IICC complex, Airport Express Metro station, manicured green medians, and underpass connectors.',
    hasPolice: true,
    defaultNight: true,
    accentColor: '#38bdf8',
    gantryTexts: [
      { top: 'YASHOBHOOMI IICC  500 M', sub: 'DWARKA SECTOR 25', speed: '80' },
      { top: 'DWARKA SECTOR 25 METRO', sub: 'AIRPORT EXPRESS LINE', speed: '80' },
      { top: 'IGI AIRPORT TERMINAL 3', sub: 'EXPRESSWAY LINK  4 KM', speed: '100' },
      { top: 'FASTAG TOLL PLAZA', sub: 'SLOW TO SCAN • FEE ₹85', speed: '60' },
    ],
  },
  {
    id: 'coastal',
    name: 'Sunset Coastal Highway',
    region: 'GOLDEN HOUR • OCEANFRONT',
    badge: 'PALM BOULEVARD • SEA BRIDGES • SWEEPING TURNS',
    description:
      'Scenic coastal expressway lined with glowing palm trees, suspension bridges, and sweeping ocean curves built for long drifts.',
    hasPolice: false,
    defaultNight: false,
    accentColor: '#ff7b00',
    gantryTexts: [
      { top: 'COASTAL BAY BRIDGE', sub: 'OCEAN DRIVE  5 KM', speed: '120' },
      { top: 'MARINA BAYFRONT', sub: 'SUNSET POINT  2 KM', speed: '110' },
    ],
  },
];

export function getHighwayById(id) {
  return HIGHWAYS.find((h) => h.id === id) || HIGHWAYS[0];
}
