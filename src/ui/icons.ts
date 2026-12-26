/** Line icons on a 24 px grid, drawn in the colour of the text around them, with a stroke that matches its weight. */
const ICONS = {
  // Weather
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4"/>',
  moon: '<path d="M20 14.2A8.2 8.2 0 1 1 9.8 4a6.6 6.6 0 0 0 10.2 10.2Z"/>',
  'partly-sun': '<path d="M9.5 3v1.5M3 9.5h1.5M4.9 4.9 6 6M14.1 4.9 13 6M6.2 11.2a3.6 3.6 0 1 1 6.5-2.9"/><path d="M8.5 20a3.8 3.8 0 0 1-.4-7.6 5 5 0 0 1 9.5 1.1A3.3 3.3 0 0 1 17.5 20Z"/>',
  'partly-moon': '<path d="M5.4 11.6A5 5 0 0 1 8.6 3.5a4.2 4.2 0 0 0 5.6 4.8"/><path d="M8.5 20a3.8 3.8 0 0 1-.4-7.6 5 5 0 0 1 9.5 1.1A3.3 3.3 0 0 1 17.5 20Z"/>',
  cloudy: '<path d="M7.2 18.5a4.6 4.6 0 0 1-.5-9.2 6 6 0 0 1 11.4 1.3 4 4 0 0 1-.1 7.9Z"/>',
  rain: '<path d="M7.2 14.5a4.1 4.1 0 0 1-.4-8.2 5.7 5.7 0 0 1 10.8 1.2 3.6 3.6 0 0 1-.1 7M8.5 17.5l-1 3M12.5 17.5l-1 3M16.5 17.5l-1 3"/>',
  storm: '<path d="M7.2 14.5a4.1 4.1 0 0 1-.4-8.2 5.7 5.7 0 0 1 10.8 1.2 3.6 3.6 0 0 1-.1 7M13 11.5l-3 4.5h3.5l-2 4.5"/>',
  snow: '<path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9M9.5 4.5 12 7l2.5-2.5M9.5 19.5 12 17l2.5 2.5M4.4 11.2l3.4-.9-.9-3.4M19.6 12.8l-3.4.9.9 3.4M19.6 11.2l-3.4-.9.9-3.4M4.4 12.8l3.4.9-.9 3.4"/>',
  smoke: '<path d="M4 8.5c2-1.6 4-1.6 6 0s4 1.6 6 0 3-1.4 4-.8M4 13c2-1.6 4-1.6 6 0s4 1.6 6 0 3-1.4 4-.8M4 17.5c2-1.6 4-1.6 6 0s4 1.6 6 0 3-1.4 4-.8"/>',
  wind: '<path d="M3 9h10.5a2.75 2.75 0 1 0-2.6-3.6M3 13h15a2.75 2.75 0 1 1-2.6 3.6M3 17h8a2 2 0 1 1-1.9 2.6"/>',
  arrow: '<path d="M12 20V4M6.5 9.5 12 4l5.5 5.5"/>',
  drop: '<path d="M12 3.5c3.6 4.4 5.5 7.4 5.5 10.2a5.5 5.5 0 0 1-11 0c0-2.8 1.9-5.8 5.5-10.2Z"/>',
  // Tools
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  layers: '<path d="m12 3.5 8.5 4.5-8.5 4.5L3.5 8ZM3.5 12 12 16.5 20.5 12M3.5 16 12 20.5 20.5 16"/>',
  rules: '<path d="M6 3.5h9l3.5 3.5v13.5H6ZM9 9.5h6M9 13h6M9 16.5h4"/>',
  list: '<path d="M9 6.5h11M9 12h11M9 17.5h11M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01"/>',
  heart: '<path d="M12 20.5C6 15.6 3.5 12.4 3.5 9a4.5 4.5 0 0 1 8.5-2 4.5 4.5 0 0 1 8.5 2c0 3.4-2.5 6.6-8.5 11.5Z"/>',
  directions: '<path d="M12 2.8 21.2 12 12 21.2 2.8 12ZM9 14.5V12a1.5 1.5 0 0 1 1.5-1.5H15M13 8.5l2 2-2 2"/>',
  share: '<path d="M12 15V4M8 7.5 12 4l4 3.5M6 12v7.5h12V12"/>',
  copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5v-2a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  alert: '<path d="M12 4 21 19.5H3ZM12 10v4.5M12 17v.01"/>',
  // Places
  signal: '<path d="M5 19v-3M9.7 19v-6.5M14.3 19V9M19 19V5"/>',
  crag: '<path d="M5.4 17.6 4 11.4l4.4-6.2 7.4-1.2 4.2 5.6-1.5 8-6.7 2.8Z"/><path d="M12 8.8 15.4 15H8.6Z"/>',
  peak: '<path d="M2.5 19 9 7l4 7 2-3 6.5 8Z"/>',
  water: '<path d="M3.5 8.5h10a5 5 0 0 1 5 5V15h-4v-1a1.5 1.5 0 0 0-1.5-1.5H3.5M9 8.5V5M6 5h6M16.5 18.2c.9 1 1.2 1.6 1.2 2.1a1.2 1.2 0 0 1-2.4 0c0-.5.3-1.1 1.2-2.1Z"/>',
  'dump station': '<path d="M3 16.5V7.5A1.5 1.5 0 0 1 4.5 6H15v10.5M15 9h3l3 3.5v4h-2M3 16.5h2M9 16.5h6M6 9.5h5"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/>',
  gas: '<path d="M5 20V5.5A1.5 1.5 0 0 1 6.5 4h6A1.5 1.5 0 0 1 14 5.5V20M3.5 20h12M7.5 7.5h4v3h-4ZM14 12h1.5a1.5 1.5 0 0 1 1.5 1.5v2.7a1.6 1.6 0 0 0 3.2 0V9L17.5 6.2"/>',
  spring: '<path d="M12 3c2.3 2.9 3.5 4.8 3.5 6.6a3.5 3.5 0 0 1-7 0C8.5 7.8 9.7 5.9 12 3ZM3 17c1.5-1.3 3-1.3 4.5 0s3 1.3 4.5 0 3-1.3 4.5 0 3 1.3 4.5 0M6 21c1-.9 2-.9 3 0s2 .9 3 0 2-.9 3 0 2 .9 3 0"/>',
  'open land': '<circle cx="12" cy="12" r="9"/><path d="M16 8l-2.5 5.5L8 16l2.5-5.5Z"/>',
  campground: '<path d="M12 5 3.5 19h17ZM12 5l-1.2-2M12 5l1.2-2M12 12.5 8.2 19M12 12.5l3.8 6.5"/>',
} as const;
export type Icon = keyof typeof ICONS;

/** label is for screen readers; leave it out where the text next to the icon says the same. */
export function icon(name: Icon, label?: string): SVGSVGElement {
  const holder = document.createElement('template');
  holder.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>`;
  const svg = holder.content.firstElementChild as SVGSVGElement;
  if (label) {
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', label);
  } else svg.setAttribute('aria-hidden', 'true');
  return svg;
}

// Worst first: "Sunny then Chance Snow Showers" is a snowy day.
const SKIES: [RegExp, day: Icon, night: Icon][] = [
  [/snow|sleet|flurr|blizzard|wintry|\bice\b|freezing (rain|drizzle)/, 'snow', 'snow'],
  [/thunder/, 'storm', 'storm'],
  [/rain|shower|drizzle|storm/, 'rain', 'rain'],
  [/wind|breez|bluster|gust|blowing|dust|sand/, 'wind', 'wind'],
  [/mostly cloudy|^cloudy|then cloudy|overcast|fog|haze|smoke/, 'cloudy', 'cloudy'],
  [/partly|cloud/, 'partly-sun', 'partly-moon'],
  [/sunny|clear|fair/, 'sun', 'moon'],
];

/** The icon for a National Weather Service short forecast, such as "Slight Chance Rain Showers". Null if it says nothing about the sky. */
export function skyIcon(forecast: string, day: boolean): Icon | null {
  const found = SKIES.find(([words]) => words.test(forecast.toLowerCase()));
  return found ? found[day ? 1 : 2] : null;
}

export const POINTS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];

/** How far to turn an arrow that points up so that it flies with a wind from that direction. Null when there is no direction. */
export function windTurn(from: string): number | null {
  const i = POINTS.indexOf(from);
  return i < 0 ? null : (i * 22.5 + 180) % 360;
}
