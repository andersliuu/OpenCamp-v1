"""The 48-hour forecast for all of California, packed into one small file that the app keeps for offline use.

Herbie downloads NOAA's newest HRRR run that reaches 48 hours. This cuts it to California plus about 10 miles, sums it up in
3-hour steps, nights and days, and packs it. src/hrrr.ts reads the file; the format is described there and in docs/data-notes.md.

    python pipeline/forecast.py OUT.bin.gz [--live 2026-12-22T12:00Z]

--live is the run already published: only a newer one is worth making. Writes nothing and exits 0 when there is none yet, which is
normal (NOAA is late, or a run is incomplete). Exits 1 when a finished run fails a check: then something is wrong, and the old file stays.
"""
import argparse
import gzip
import json
import sys
import tempfile
from datetime import datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

import numpy as np

MODEL = 'hrrr'  # the one place that names it, for Herbie and, in capitals, for the app
FORMAT = 1  # raise it when the layout changes; the app refuses a format it does not know
SOURCES = ['aws', 'google', 'azure', 'nomads']
HOURS, STEP = 48, 3
CELLS = 54770  # grid cells in California plus 10 miles; another number means that NOAA changed the grid
PACIFIC = ZoneInfo('America/Los_Angeles')
HEAVY_RAIN = 0.30  # inches in an hour: the National Weather Service's "heavy"

# What is asked for, and how to know each field in the file: discipline, category, number, kind of level, level.
FIELDS = {
    'TMP:2 m above ground': (0, 0, 0, 103, 2), 'UGRD:10 m above ground': (0, 2, 2, 103, 10), 'VGRD:10 m above ground': (0, 2, 3, 103, 10),
    'GUST:surface': (0, 2, 22, 1, 0), 'APCP:surface': (0, 1, 8, 1, 0), 'ASNOW:surface': (0, 1, 29, 1, 0),
    'CRAIN:surface': (0, 1, 33, 1, 0), 'CSNOW:surface': (0, 1, 36, 1, 0), 'CFRZR:surface': (0, 1, 34, 1, 0), 'CICEP:surface': (0, 1, 35, 1, 0),
    'TCDC:entire atmosphere': (0, 6, 1, 10, 0), 'LTNG:entire atmosphere': (0, 17, 192, 10, 0), 'MASSDEN:8 m above ground': (0, 20, 0, 103, 8),
}
GROUND = 'HGT:surface', (0, 3, 5, 1, 0)

# How each number is stored: its unit, what one step of it stands for, what is added first so that it is never negative, its bytes,
# and the number it is counted from, if any: highs from lows and gusts from wind, because the differences pack smaller.
PACKED = [
    ('low', '°F', 1, 60, 1, None), ('high', '°F', 1, 0, 1, 'low'), ('wind', 'mph', 1, 0, 1, None), ('from', 'sixteenths of a circle', 1, 0, 1, None), ('gust', 'mph', 1, 60, 1, 'wind'),
    ('rain', 'in', 0.01, 0, 2, None), ('snow', 'in', 0.1, 0, 2, None), ('cloud', '%', 10, 0, 1, None), ('sky', 'bits', 1, 0, 1, None), ('smoke', 'µg/m³', 1, 0, 2, None),
]
RAIN, SNOW, FREEZING, ICE, LIGHTNING, HEAVY = 1, 2, 4, 8, 16, 32  # the bits of `sky`


class Refused(Exception):
    """A finished run that must not be published."""


class Incomplete(Exception):
    """A run with something missing. Expected now and then; an older run may do."""


# ---- Finding and downloading -------------------------------------------------------------------------------------------------

def runs_to_try(now, live=None, back=4):
    """The runs that reach 48 hours start at 00, 06, 12 and 18 UTC. Newest first, and none that is already live."""
    newest = now.replace(hour=now.hour // 6 * 6, minute=0, second=0, microsecond=0)
    runs = [newest - timedelta(hours=6 * k) for k in range(back)]
    return [run for run in runs if live is None or run > live]


def search(hours=HOURS):
    """For Herbie. Each file also holds the rain since the start, so the one-hour total is asked for by its exact name."""
    hourly = '|'.join(f'{h - 1}-{h}' for h in range(1, hours + 1))
    names = '|'.join(name for name in FIELDS if name != 'APCP:surface')
    return f':(?:{names}):|:APCP:surface:(?:{hourly}) hour acc'


def download(run, folder):
    """The path of each hour's file, 1 to 48, and of the model's ground height."""
    from herbie import FastHerbie, Herbie
    options = dict(model=MODEL, product='sfc', priority=SOURCES, save_dir=folder, verbose=False)
    when = run.replace(tzinfo=None)
    last = Herbie(when, fxx=HOURS, **options)
    if last.grib is None or last.idx is None:
        raise Incomplete('hour 48 is not there yet')
    # It logs an hour that failed and carries on, so what arrived is counted here and again in read_run().
    paths = {}
    for _ in range(3):
        missing = [h for h in range(1, HOURS + 1) if h not in paths]
        if not missing:
            break
        found = FastHerbie([when], fxx=missing, max_threads=8, **options)
        found.download(search(), max_threads=8)
        for one in found.file_exists:
            path = one.get_localFilePath(search())
            if path.exists():
                paths[one.fxx] = path
    if len(paths) != HOURS:
        raise Incomplete(f'only {len(paths)} of {HOURS} hours arrived')
    ground = Herbie(when, fxx=1, **options).download(f':{GROUND[0]}:', verbose=False)
    return paths, ground


def messages(path):
    """Each field of a GRIB file: what it is, the run it belongs to, the hours it covers, and a function that reads its numbers."""
    import eccodes as ec
    keys = ('discipline', 'parameterCategory', 'parameterNumber', 'typeOfFirstFixedSurface', 'level')
    with open(path, 'rb') as file:
        while (message := ec.codes_grib_new_from_file(file)) is not None:
            try:
                ec.codes_set(message, 'stepUnits', 'h')
                run = f"{ec.codes_get(message, 'dataDate'):08d}{ec.codes_get(message, 'dataTime'):04d}"
                span = int(ec.codes_get(message, 'startStep')), int(ec.codes_get(message, 'endStep'))
                yield tuple(ec.codes_get(message, k, int) for k in keys), run, span, message
            finally:
                ec.codes_release(message)


def numbers(message):
    import eccodes as ec
    ec.codes_set(message, 'missingValue', 1e30)
    values = ec.codes_get_values(message)
    return np.where(values >= 1e29, np.nan, values).astype(np.float32)


def read_ground(path):
    """The model's grid and the height of its ground, for the whole country."""
    import eccodes as ec
    for what, _, _, message in messages(path):
        if what == GROUND[1]:
            get = lambda key: ec.codes_get(message, key)
            # The last: every other row stored back to front, as NOAA's blend has it. eccodes doesn't turn those, and half the state would get another place's weather.
            if get('gridType') != 'lambert' or get('iScansNegatively') or not get('jScansPositively') or get('alternativeRowScanning'):
                raise Refused('the grid is not the one this was written for')
            grid = {
                'ni': get('Nx'), 'nj': get('Ny'), 'lat': get('latitudeOfFirstGridPointInDegrees'), 'lng': get('longitudeOfFirstGridPointInDegrees') - 360,
                'dx': get('DxInMetres'), 'lat1': get('Latin1InDegrees'), 'lat2': get('Latin2InDegrees'), 'lng0': get('LoVInDegrees') - 360, 'radius': get('radius'),
            }
            lat, lng = ec.codes_get_array(message, 'latitudes'), ec.codes_get_array(message, 'longitudes')
            return grid, lat, np.where(lng > 180, lng - 360, lng), numbers(message)
    raise Incomplete('the height of the ground did not arrive')


def read_run(run, paths, cells):
    """Every field at the chosen cells: {name: array of hours x cells}. A run with anything missing isn't used."""
    out = {name: np.full((HOURS, len(cells)), np.nan, np.float32) for name in FIELDS}
    names = {what: name for name, what in FIELDS.items()}
    for hour, path in paths.items():
        seen = set()
        for what, made, (start, end), message in messages(path):
            name = names.get(what)
            if name is None or made != run.strftime('%Y%m%d%H%M') or end != hour:
                continue
            # Rain over this hour alone; snowfall since the start.
            if name == 'APCP:surface' and start != hour - 1 or name == 'ASNOW:surface' and start != 0:
                continue
            out[name][hour - 1] = numbers(message)[cells]
            seen.add(name)
        if seen != set(FIELDS):
            raise Incomplete(f"hour {hour} has no {', '.join(sorted(set(FIELDS) - seen))}")
    return out


# ---- Cutting and summing up --------------------------------------------------------------------------------------------------

def inside(lat, lng, outline):
    """Which points lie inside a closed ring of [longitude, latitude]."""
    result = np.zeros(lat.shape, bool)
    near = (lat >= min(y for _, y in outline)) & (lat <= max(y for _, y in outline)) & (lng >= min(x for x, _ in outline)) & (lng <= max(x for x, _ in outline))
    y, x = lat[near], lng[near]
    hit = np.zeros(y.shape, bool)
    for (x1, y1), (x2, y2) in zip(outline, outline[1:] + outline[:1]):
        if y1 != y2:
            hit ^= ((y1 > y) != (y2 > y)) & (x < (x2 - x1) * (y - y1) / (y2 - y1) + x1)
    result[near] = hit
    return result


def rows_of(cells, ni):
    """The chosen cells, row by row, as [row, first column, how many, first column, how many, ...]. In the order they are stored."""
    rows = []
    for j in np.unique(cells // ni):
        columns = cells[cells // ni == j] % ni
        starts = np.flatnonzero(np.diff(columns, prepend=-2) != 1)
        ends = np.append(starts[1:], len(columns))
        rows.append([int(j)] + [int(n) for a, b in zip(starts, ends) for n in (columns[a], b - a)])
    return rows


def true_wind(u, v, lng, grid):
    """Wind as the model gives it follows its own grid. This turns it to true north and east: about 14 degrees in California."""
    a, b = np.radians(grid['lat1']), np.radians(grid['lat2'])
    cone = np.sin(a) if a == b else np.log(np.cos(a) / np.cos(b)) / np.log(np.tan(np.pi / 4 + b / 2) / np.tan(np.pi / 4 + a / 2))
    turn = cone * np.radians(lng - grid['lng0'])
    return np.cos(turn) * u + np.sin(turn) * v, -np.sin(turn) * u + np.cos(turn) * v


def hourly(raw, lng, grid):
    """In the units people use: °F, mph, inches, percent, µg/m³."""
    mph, inch = 2.2369363, 39.370079
    east, north = true_wind(raw['UGRD:10 m above ground'], raw['VGRD:10 m above ground'], lng, grid)
    snow = np.diff(raw['ASNOW:surface'], axis=0, prepend=0) * inch  # a running total, so less the hour before
    rain = raw['APCP:surface'] / 25.4  # kg/m² is millimetres of water
    on = lambda name: raw[name] >= 0.5
    bits = RAIN * on('CRAIN:surface') + SNOW * on('CSNOW:surface') + FREEZING * on('CFRZR:surface') + ICE * on('CICEP:surface')
    return {
        'temperature': raw['TMP:2 m above ground'] * 1.8 - 459.67,
        'wind': np.hypot(east, north) * mph, 'from': np.degrees(np.arctan2(-east, -north)) % 360, 'gust': raw['GUST:surface'] * mph,
        'rain': rain, 'snow': snow, 'cloud': raw['TCDC:entire atmosphere'],
        'sky': (bits + LIGHTNING * (raw['LTNG:entire atmosphere'] > 0) + HEAVY * (rain >= HEAVY_RAIN)).astype(np.uint8),
        'smoke': raw['MASSDEN:8 m above ground'] * 1e9,
    }


def check(hours):
    """Refuses numbers that cannot be true in California."""
    limits = {'temperature': (-40, 135), 'wind': (0, 200), 'gust': (0, 200), 'rain': (-0.001, 15), 'snow': (-0.05, 30), 'cloud': (0, 100), 'smoke': (-0.5, 60000)}
    for name, (low, high) in limits.items():
        values = hours[name]
        if not np.isfinite(values).all():
            raise Refused(f'{name}: {int((~np.isfinite(values)).sum())} numbers are missing')
        if values.min() < low or values.max() > high:
            raise Refused(f'{name}: {values.min():.2f} to {values.max():.2f} is outside {low} to {high}')


def summary(hours, first, last):
    """Hours first+1 to last after the run started, summed up. A number for hour h is about the hour that ends then."""
    part = {name: values[first:last] for name, values in hours.items()}
    strongest = part['wind'].argmax(axis=0)[None]
    return {
        'low': part['temperature'].min(axis=0), 'high': part['temperature'].max(axis=0),
        'wind': part['wind'].max(axis=0), 'from': np.rint(np.take_along_axis(part['from'], strongest, 0)[0] / 22.5) % 16, 'gust': part['gust'].max(axis=0),
        'rain': np.maximum(part['rain'].sum(axis=0), 0), 'snow': np.maximum(part['snow'].sum(axis=0), 0),
        'cloud': part['cloud'].mean(axis=0), 'sky': np.bitwise_or.reduce(part['sky'], axis=0), 'smoke': np.maximum(part['smoke'].max(axis=0), 0),
    }


def nights_and_days(run, hours=HOURS):
    """Nights (6 pm to 6 am) and days in Pacific time, as (kind, start, end, first hour, last hour). Only whole ones, and a night that had
    begun when the run started if at least 6 hours of it are left: the app needs no more once those hours have passed."""
    out, end_of_run = [], run + timedelta(hours=hours)
    date = run.astimezone(PACIFIC).date() - timedelta(days=1)
    at = lambda day, hour: datetime(day.year, day.month, day.day, hour, tzinfo=PACIFIC).astimezone(timezone.utc)
    while at(date, 6) < end_of_run:
        after = date + timedelta(days=1)
        for kind, start, end in (('day', at(date, 6), at(date, 18)), ('night', at(date, 18), at(after, 6))):
            first, last = ((t - run) // timedelta(hours=1) for t in (start, end))
            if last <= hours and (first >= 0 or kind == 'night' and last >= 6):
                out.append((kind, start, end, max(first, 0), last))
        date = after
    return out


# ---- Packing -----------------------------------------------------------------------------------------------------------------

def plain(whole, offset, size):
    """Whole numbers as bytes, each less the one before it, which gzip packs far smaller. Two-byte numbers: all low bytes, then all high bytes."""
    whole = np.rint(whole) + offset
    if whole.min() < 0 or whole.max() >= 256 ** size:
        raise Refused(f'{whole.min():.0f} to {whole.max():.0f} does not fit in {size} byte(s)')
    whole = whole.astype(np.uint16)
    return b''.join(np.diff((whole >> 8 * k).astype(np.uint8), prepend=np.uint8(0)).tobytes() for k in range(size))


def pack(run, grid, rows, ground, hours):
    iso = lambda t: t.strftime('%Y-%m-%dT%H:%MZ')
    periods = nights_and_days(run)
    header = {
        'format': FORMAT, 'model': MODEL.upper(), 'run': iso(run), 'cells': int(len(ground)), 'grid': grid, 'rows': rows, 'step': STEP, 'steps': HOURS // STEP,
        # from: when the hours in it begin, for a night that had already begun.
        'periods': [{'kind': kind, 'start': iso(start), 'end': iso(end), 'from': iso(run + timedelta(hours=first))} for kind, start, end, first, _ in periods],
        'fields': [{'name': name, 'unit': unit, 'scale': scale, 'offset': offset, 'bytes': size, **({'plus': base} if base else {})} for name, unit, scale, offset, size, base in PACKED],
        'ground': {'unit': 'm', 'scale': 1, 'offset': 200, 'bytes': 2},
    }
    body = [json.dumps(header, ensure_ascii=False, separators=(',', ':')).encode() + b'\n', plain(ground, 200, 2)]
    for first, last in [(k, k + STEP) for k in range(0, HOURS, STEP)] + [(first, last) for *_, first, last in periods]:
        part = summary(hours, first, last)
        for name, _, scale, offset, size, base in PACKED:
            whole = np.rint(np.asarray(part[name], np.float64) / scale)
            body.append(plain(whole - np.rint(part[base]) if base else whole, offset, size))
    return gzip.compress(b''.join(body), 9, mtime=0)


def make(run, folder):
    paths, ground_path = download(run, folder)
    grid, lat, lng, ground = read_ground(ground_path)
    outline = json.loads((Path(__file__).parent / 'forecast/california.json').read_text())
    cells = np.flatnonzero(inside(lat, lng, outline))
    if len(cells) != CELLS:
        raise Refused(f'{len(cells)} grid cells in California instead of {CELLS}: NOAA changed the grid')
    hours = hourly(read_run(run, paths, cells), lng[cells], grid)
    check(hours)
    return pack(run, grid, rows_of(cells, grid['ni']), ground[cells], hours)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('out', type=Path)
    parser.add_argument('--live', type=lambda text: datetime.strptime(text, '%Y-%m-%dT%H:%MZ').replace(tzinfo=timezone.utc))
    parser.add_argument('--run', type=lambda text: datetime.strptime(text, '%Y-%m-%dT%H:%MZ').replace(tzinfo=timezone.utc), help='this run and no other')
    parser.add_argument('--folder', type=Path, help='keep the downloads here')
    options = parser.parse_args()
    with tempfile.TemporaryDirectory() as folder:
        for run in [options.run] if options.run else runs_to_try(datetime.now(timezone.utc), options.live):
            try:
                packed = make(run, options.folder or folder)
            except Incomplete as problem:
                print(f'{run:%Y-%m-%d %H} UTC: not used, {problem}')
                continue
            except Refused as problem:
                print(f'{run:%Y-%m-%d %H} UTC: REFUSED, {problem}. The old forecast stays.')
                sys.exit(1)
            options.out.write_bytes(packed)
            print(f'{run:%Y-%m-%d %H} UTC: {len(packed) / 1e6:.2f} MB in {options.out}')
            return
    print('No newer run to publish.')


if __name__ == '__main__':
    main()
