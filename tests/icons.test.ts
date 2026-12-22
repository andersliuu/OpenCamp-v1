// @vitest-environment jsdom
import { expect, test } from 'vitest';
import { skyIcon, windTurn } from '../src/ui/icons.ts';

test.each([
  ['Sunny', 'sun', 'moon'], ['Clear', 'sun', 'moon'], ['Mostly Clear', 'sun', 'moon'], ['Mostly Sunny', 'sun', 'moon'],
  ['Partly Cloudy', 'partly-sun', 'partly-moon'], ['Partly Sunny', 'partly-sun', 'partly-moon'],
  ['Mostly Cloudy', 'cloudy', 'cloudy'], ['Cloudy', 'cloudy', 'cloudy'], ['Patchy Fog then Sunny', 'cloudy', 'cloudy'], ['Areas Of Smoke', 'cloudy', 'cloudy'],
  ['Slight Chance Rain Showers', 'rain', 'rain'], ['Mostly Cloudy then Chance Showers And Thunderstorms', 'storm', 'storm'], ['Drizzle', 'rain', 'rain'],
  ['Sunny then Slight Chance Snow Showers', 'snow', 'snow'], ['Rain And Snow Likely', 'snow', 'snow'], ['Chance Freezing Rain', 'snow', 'snow'], ['Blowing Snow', 'snow', 'snow'],
  ['Breezy', 'wind', 'wind'], ['Mostly Sunny then Windy', 'wind', 'wind'], ['Areas Of Blowing Dust', 'wind', 'wind'],
  ['Hot', null, null], ['', null, null],
])('"%s" is drawn as %s by day and %s by night', (forecast, day, night) => {
  expect([skyIcon(forecast, true), skyIcon(forecast, false)]).toEqual([day, night]);
});

test.each([['N', 180], ['NE', 225], ['E', 270], ['S', 0], ['WSW', 67.5], ['W', 90], ['NNW', 157.5], ['', null], ['mph', null]])('a wind from %s turns the arrow by %s degrees, so that it points where the wind goes', (from, turn) => {
  expect(windTurn(from)).toBe(turn);
});
