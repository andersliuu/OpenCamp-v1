"""python -m unittest pipeline/test_forecast.py   Needs only numpy: a small made-up grid stands in for NOAA's files."""
import gzip
import json
import sys
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest import mock

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
import forecast as f

GRID = {'ni': 1799, 'nj': 1059, 'lat': 21.138123, 'lng': -122.719528, 'dx': 3000.0, 'lat1': 38.5, 'lat2': 38.5, 'lng0': -97.5, 'radius': 6371229}
utc = lambda *a: datetime(*a, tzinfo=timezone.utc)


def raw(cells=3, **changes):
    """48 calm, dry hours at 0 °C."""
    out = {name: np.zeros((f.HOURS, cells), np.float32) for name in f.FIELDS}
    out['TMP:2 m above ground'][:] = 273.15
    for name, values in changes.items():
        out[next(n for n in f.FIELDS if n.startswith(name + ':'))][:] = values
    return out


LNG = np.array([-120.0, -118.0, -97.5])


class Numbers(unittest.TestCase):
    def test_units(self):
        h = f.hourly(raw(TMP=300, GUST=10, APCP=25.4, TCDC=40, MASSDEN=3.5e-8), LNG, GRID)
        self.assertAlmostEqual(h['temperature'][0, 0], 80.33, 2)
        self.assertAlmostEqual(h['gust'][0, 0], 22.37, 2)
        self.assertAlmostEqual(h['rain'][0, 0], 1.0, 5)
        self.assertAlmostEqual(h['smoke'][0, 0], 35, 3)

    def test_wind_is_turned_to_true_north(self):
        # Along the grid's own "north" at 120 W, which leans 14 degrees: a wind to the grid's north blows to the north-north-west.
        east, north = f.true_wind(np.zeros(3), np.full(3, 10.0), LNG, GRID)
        self.assertAlmostEqual(np.degrees(np.arctan2(east[0], north[0])), 22.5 * np.sin(np.radians(38.5)) * -1, 5)
        self.assertAlmostEqual(np.hypot(east[0], north[0]), 10)
        self.assertAlmostEqual(east[2], 0)  # none on the grid's own middle line
        h = f.hourly(raw(VGRD=10), LNG, GRID)
        self.assertAlmostEqual(h['from'][0, 0], 166, 0)  # so it comes from the south-south-east
        self.assertAlmostEqual(h['from'][0, 2], 180, 3)

    def test_snow_is_a_running_total_and_rain_is_not(self):
        total = np.minimum(np.arange(1, 49), 10)[:, None] * 0.0254  # an inch an hour for 10 hours, then nothing
        h = f.hourly(raw(ASNOW=total, APCP=2.54), LNG, GRID)
        self.assertAlmostEqual(f.summary(h, 0, 3)['snow'][0], 3, 4)
        self.assertAlmostEqual(f.summary(h, 9, 12)['snow'][0], 1, 4)
        self.assertAlmostEqual(f.summary(h, 12, 24)['snow'][0], 0, 4)
        self.assertAlmostEqual(f.summary(h, 9, 12)['rain'][0], 0.3, 4)

    def test_summary(self):
        speed = np.zeros((48, 1)); speed[1] = 20; speed[2] = 10
        h = f.hourly(raw(1, TMP=273.15 + np.arange(48)[:, None], UGRD=-speed, CRAIN=speed > 15, CSNOW=speed == 10, TCDC=speed * 5), np.array([-97.5]), GRID)
        s = f.summary(h, 0, 3)
        self.assertAlmostEqual(s['low'][0], 32, 3)
        self.assertAlmostEqual(s['high'][0], 35.6, 3)
        self.assertAlmostEqual(s['wind'][0], 44.74, 2)
        self.assertEqual(s['from'][0], 4)  # from the east, a quarter of the way round
        self.assertEqual(s['sky'][0], f.RAIN | f.SNOW)
        self.assertAlmostEqual(s['cloud'][0], 50, 3)

    def test_bits(self):
        h = f.hourly(raw(CFRZR=1, LTNG=0.03, APCP=8), LNG, GRID)
        self.assertEqual(h['sky'][0, 0], f.FREEZING | f.LIGHTNING | f.HEAVY)


class NightsAndDays(unittest.TestCase):
    def of(self, run):
        return [(kind, f'{start:%d %H}', f'{end:%d %H}', first, last) for kind, start, end, first, last in f.nights_and_days(run)]

    def test_winter(self):  # 6 pm is 02 UTC. The run starts at 4 am: too little of that night is left
        self.assertEqual(self.of(utc(2026, 12, 22, 12)), [('day', '22 14', '23 02', 2, 14), ('night', '23 02', '23 14', 14, 26), ('day', '23 14', '24 02', 26, 38)])

    def test_summer(self):  # 6 pm is 01 UTC
        self.assertEqual(self.of(utc(2026, 7, 1, 12)), [('day', '01 13', '02 01', 1, 13), ('night', '02 01', '02 13', 13, 25), ('day', '02 13', '03 01', 25, 37)])

    def test_a_night_that_had_begun_counts_from_the_run(self):
        self.assertEqual(self.of(utc(2026, 12, 22, 6))[0], ('night', '22 02', '22 14', 0, 8))

    def test_the_clock_changes(self):  # November 1, 2026 has 25 hours, March 14, 2027 has 23
        self.assertEqual([(k, last - first) for k, _, _, first, last in self.of(utc(2026, 10, 31, 18))][:2], [('night', 13), ('day', 12)])
        self.assertEqual([(k, last - first) for k, _, _, first, last in self.of(utc(2027, 3, 13, 18))][:2], [('night', 11), ('day', 12)])


class Refusals(unittest.TestCase):
    def test_impossible_numbers(self):
        f.check(f.hourly(raw(), LNG, GRID))
        for changes in ({'TMP': 200}, {'TMP': 340}, {'GUST': 100}, {'UGRD': 95}, {'APCP': -1}, {'APCP': np.nan}, {'TMP': np.nan}, {'ASNOW': -0.1}):
            with self.assertRaises(f.Refused, msg=str(changes)):
                f.check(f.hourly(raw(**changes), LNG, GRID))

    def test_another_number_of_cells(self):
        with mock.patch.object(f, 'download', return_value=({}, 'g')), mock.patch.object(f, 'read_ground', return_value=(GRID, np.array([37.0, 0]), np.array([-119.0, 0]), np.zeros(2))):
            with self.assertRaisesRegex(f.Refused, '1 grid cells in California instead of 54770'):
                f.make(utc(2026, 12, 22, 12), '.')

    def test_a_grid_stored_another_way(self):
        usual = {'gridType': 'lambert', 'iScansNegatively': 0, 'jScansPositively': 1, 'alternativeRowScanning': 0}
        for changes in ({'gridType': 'regular_ll'}, {'jScansPositively': 0}, {'alternativeRowScanning': 1}):
            eccodes = mock.Mock(codes_get=lambda _, key: {**usual, **changes}[key])
            with mock.patch.dict(sys.modules, eccodes=eccodes), mock.patch.object(f, 'messages', return_value=[(f.GROUND[1], '', (0, 0), 1)]):
                with self.assertRaisesRegex(f.Refused, 'not the one this was written for', msg=str(changes)):
                    f.read_ground('')

    def fake(self, skip=lambda hour, name: False, made='202612221200'):
        """Stands in for reading GRIB files. The first hour's one-hour rain is there twice, as in NOAA's files, and the total since the start is always there."""
        def messages(hour):
            for name, what in f.FIELDS.items():
                if not skip(hour, name):
                    yield what, made, (hour - 1 if name.startswith('APCP') else 0 if name.startswith('ASNOW') else hour, hour), hour
            yield f.FIELDS['APCP:surface'], made, (0, hour), hour if hour == 1 else 999
        return mock.patch.object(f, 'messages', messages), mock.patch.object(f, 'numbers', lambda value: np.full(5, value, np.float32))

    def read(self, *a, paths=None, **k):
        one, two = self.fake(*a, **k)
        with one, two:
            return f.read_run(utc(2026, 12, 22, 12), paths or {h: h for h in range(1, 49)}, np.array([1, 3]))

    def test_reads_the_hour_and_not_the_total(self):
        self.assertEqual(self.read()['APCP:surface'][:, 1].tolist(), list(range(1, 49)))

    def test_a_missing_field_or_a_file_of_another_run_is_incomplete(self):
        with self.assertRaisesRegex(f.Incomplete, 'hour 7 has no GUST:surface'):
            self.read(lambda hour, name: hour == 7 and name == 'GUST:surface')
        with self.assertRaises(f.Incomplete):
            self.read(made='202612220600')


class Runs(unittest.TestCase):
    def test_only_the_runs_that_reach_48_hours_and_none_already_live(self):
        now = utc(2026, 12, 22, 14, 17)
        self.assertEqual([r.hour for r in f.runs_to_try(now)], [12, 6, 0, 18])
        self.assertEqual([r.hour for r in f.runs_to_try(now, utc(2026, 12, 22, 0))], [12, 6])
        self.assertEqual(f.runs_to_try(now, utc(2026, 12, 22, 12)), [])

    def test_search_asks_for_one_hour_of_rain(self):
        import re
        s = f.search()
        for line, wanted in ((':APCP:surface:23-24 hour acc fcst:', True), (':APCP:surface:0-1 hour acc fcst:', True), (':APCP:surface:0-1 day acc fcst:', False), (':APCP:surface:0-24 hour acc fcst:', False),
                             (':TMP:2 m above ground:5 hour fcst:', True), (':TMP:surface:5 hour fcst:', False), (':GUST:surface:5 hour fcst:', True)):
            self.assertEqual(bool(re.search(s, line)), wanted, line)


class Packing(unittest.TestCase):
    def test_outline_and_rows(self):
        square = [[0, 0], [10, 0], [10, 10], [0, 10]]
        self.assertEqual(f.inside(np.array([5.0, 5, 15]), np.array([5.0, 11, 5]), square).tolist(), [True, False, False])
        self.assertEqual(f.rows_of(np.array([2, 3, 5, 12, 13, 14]), 10), [[0, 2, 2, 5, 1], [1, 2, 3]])

    def test_the_file(self):
        run = utc(2026, 12, 22, 12)
        packed = f.pack(run, GRID, [[0, 0, 3]], np.array([-80, 10, 4000]), f.hourly(raw(APCP=[0, 1, 100]), LNG, GRID))
        header, body = gzip.decompress(packed).split(b'\n', 1)
        header = json.loads(header)
        self.assertEqual((header['run'], header['cells'], len(header['periods'])), ('2026-12-22T12:00Z', 3, 3))
        self.assertEqual(len(body), 3 * (2 + (16 + 3) * sum(field['bytes'] for field in header['fields'])))
        low, high = np.cumsum(np.frombuffer(body[:3], np.uint8), dtype=np.uint8), np.cumsum(np.frombuffer(body[3:6], np.uint8), dtype=np.uint8)
        self.assertEqual((low + 256 * high.astype(int) - 200).tolist(), [-80, 10, 4000])
        self.assertEqual(packed, f.pack(run, GRID, [[0, 0, 3]], np.array([-80, 10, 4000]), f.hourly(raw(APCP=[0, 1, 100]), LNG, GRID)))  # the same bytes each time

    def test_what_does_not_fit_is_refused(self):
        with self.assertRaises(f.Refused):
            f.plain(np.array([300]), 0, 1)
        with self.assertRaises(f.Refused):
            f.plain(np.array([-1]), 0, 1)


if __name__ == '__main__':
    unittest.main()
