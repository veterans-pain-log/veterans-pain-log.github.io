// Fixed vocabularies. Add freely; never rename or remove a key (entries store the key).

export const SCALE = [
  { n: 0, label: 'None', text: 'No symptoms.' },
  { n: 1, label: 'Mild', text: 'Present, but does not interfere with daily activities.' },
  { n: 2, label: 'Moderate', text: 'Requires adjustment to activity (e.g., stopping a task, taking medication).' },
  { n: 3, label: 'Significant', text: 'Requires interruption of work or primary activity; requires lying down.' },
  { n: 4, label: 'Severe', text: 'Prevents ability to complete primary tasks; requires significant recovery time.' },
  { n: 5, label: 'Incapacitating', text: 'Bedridden, unable to move, complete loss of productivity.' },
];

// Minutes are what the averages use; the label is what was chosen.
// "Most of the day" / "All day" count waking hours, not 24.
export const DURATIONS = [
  { key: '5m', label: '5 min', min: 5 },
  { key: '15m', label: '15 min', min: 15 },
  { key: '30m', label: '30 min', min: 30 },
  { key: '1h', label: '1 hr', min: 60 },
  { key: '2h', label: '2 hrs', min: 120 },
  { key: '4h', label: '4 hrs', min: 240 },
  { key: '8h', label: '8 hrs', min: 480 },
  { key: 'most', label: 'Most of the day', min: 720 },
  { key: 'all', label: 'All day', min: 960 },
];

// What it stopped you doing. VA rates lost function, so these carry the most weight.
export const IMPACTS = [
  { key: 'lay_down', label: 'Had to lie down / rest' },
  { key: 'stopped_task', label: 'Stopped or cut short a task' },
  { key: 'work_late_early', label: 'Late to work / stopped early' },
  { key: 'missed_work', label: 'Missed work, a meeting or appointment' },
  { key: 'meds', label: 'Needed extra / OTC medication' },
  { key: 'support', label: 'Needed a wall, rail or help to stand or walk' },
  { key: 'walking', label: 'Walking limited / limping' },
  { key: 'hygiene', label: 'Trouble with dressing or hygiene' },
  { key: 'sleep_lost', label: 'Kept me from sleeping' },
  { key: 'driving', label: 'Could not drive safely' },
];

export const labelOf = (list, key) => (list.find((x) => x.key === key) || {}).label || key;
