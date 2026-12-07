// Marrow Bay Soccer — fixed-step constants, the 8 fictional clubs, 3 stadiums,
// 4 weather conditions and the 3 modes. Everything the other modules need to
// agree on lives here, so a mode or a team is one table row, not a branch.
export const STEP = 1 / 60;
export const MATCH_SECONDS = 120; // a full match lasts 2 minutes of play
export const HALF_SECONDS = MATCH_SECONDS / 2;
export const BEST_KEY = 'marrow-bay-soccer-best';

export const PITCH = {
  width: 1180,
  height: 660,
  marginX: 50,
  marginY: 30,
  goalDepth: 34,
  goalHalf: 78,
  centreCircle: 92,
  penaltyDepth: 150,
  penaltyHalf: 190,
};

export const TEAMS = [
  { name: 'Marrow Bay Mariners', short: 'MAR', home: '#1e7fbf', away: '#f2f6f8', trim: '#ffd23e' },
  { name: 'Ember Foxes', short: 'EMB', home: '#e4572e', away: '#fff3e0', trim: '#2b2b2b' },
  { name: 'Harbor Gulls', short: 'HAR', home: '#f4f4f4', away: '#274156', trim: '#e4572e' },
  { name: 'Ironwood Owls', short: 'IRO', home: '#5b4a8a', away: '#f7e9c8', trim: '#c9a227' },
  { name: 'Copper City Comets', short: 'COP', home: '#b87333', away: '#1d3557', trim: '#f1fa8c' },
  { name: 'Juniper Wolves', short: 'JUN', home: '#2e7d32', away: '#eceff1', trim: '#ffca28' },
  { name: 'Saltwater Sharks', short: 'SAL', home: '#0d47a1', away: '#b3e5fc', trim: '#ff7043' },
  { name: 'Highland Falcons', short: 'HIG', home: '#8e24aa', away: '#fce4ec', trim: '#ffd54f' },
];

export const STADIUMS = [
  { name: 'Marrow Bay Arena', grass: '#3da35d', stripe: '#359452', crowd: ['#e4572e', '#ffd23e', '#f2f6f8', '#1e7fbf'] },
  { name: 'Ember Dome', grass: '#2f8f4e', stripe: '#2a7f45', crowd: ['#ff8a65', '#ffe082', '#ffffff', '#ef5350'] },
  { name: 'Highland Bowl', grass: '#4caf50', stripe: '#43a047', crowd: ['#ce93d8', '#fff176', '#e1bee7', '#ffffff'] },
];

export const WEATHERS = [
  { name: 'Clear', rain: 0, fog: 0, night: false },
  { name: 'Rain', rain: 1, fog: 0.15, night: false },
  { name: 'Fog', rain: 0, fog: 0.55, night: false },
  { name: 'Night Floodlights', rain: 0, fog: 0.1, night: true },
];

export const MODES = [
  { id: 'quick', name: 'Quick Match', blurb: 'One 2-minute match. Win it and the bay sings your name.' },
  { id: 'shootout', name: 'Penalty Shootout', blurb: 'Five kicks each from the spot. Nerves of harbour steel.' },
  { id: 'cup', name: 'Cup Tournament', blurb: 'Semi-final, then the final. Gold, silver or bronze — or nothing.' },
];

export const MEDALS = { gold: 'GOLD', silver: 'SILVER', bronze: 'BRONZE' };
