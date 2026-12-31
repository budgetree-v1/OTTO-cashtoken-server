import {
  aggregateScansByRegion,
  cityOf,
  cityOptions,
  INDIA,
  INDIAN_CITY_CENTERS,
  roundHalfDown,
  summarizeCities,
  UNKNOWN_LOCATION,
} from './constants/indian-city-boundaries';

const clusters = [
  // Bareilly: three GPS spots, one city
  { lat: 28.367, lon: 79.43, scans: 15 },
  { lat: 28.371, lon: 79.425, scans: 5 },
  { lat: 28.35, lon: 79.44, scans: 2 },
  { lat: 26.847, lon: 80.946, scans: 18 }, // Lucknow
  { lat: 19.076, lon: 72.878, scans: 3 }, // Mumbai
  { lat: 15, lon: 88, scans: 2 }, // Bay of Bengal: near no city
];

describe('city metrics', () => {
  const summary = summarizeCities(clusters);

  it('counts cities, not GPS spots, and never an unknown place', () => {
    expect(summary.totalCities).toBe(3);
    expect(summary.cities.map((c) => c.city)).toEqual([
      'Bareilly',
      'Lucknow',
      'Mumbai',
    ]);
    expect(summary.unknownLocationScans).toBe(2);
  });

  it('averages over the same cities it counts, shown as a whole number', () => {
    expect(summary.avgScansPerCity).toBe(14);
    expect(summary.avgScansPerCityExact).toBeCloseTo(43 / 3);
  });

  it.each([
    [7.3, 7],
    [7.5, 7],
    [7.6, 8],
    [7, 7],
    [0, 0],
  ])('shows an average of %p as %p', (exact, shown) => {
    expect(roundHalfDown(exact)).toBe(shown);
  });

  it('city, unknown and region totals all add up to the scan total', () => {
    const cityScans = summary.cities.reduce((sum, c) => sum + c.scans, 0);
    const regions = aggregateScansByRegion(clusters);
    expect(summary.totalScans).toBe(45);
    expect(cityScans + summary.unknownLocationScans).toBe(45);
    expect(Object.fromEntries(regions)).toEqual({
      Metro: 3,
      'Tier 1': 18,
      'Tier 2/3': 22,
      [UNKNOWN_LOCATION]: 2,
    });
  });

  it('handles no scans', () => {
    expect(summarizeCities([])).toMatchObject({
      totalScans: 0,
      totalCities: 0,
      avgScansPerCity: 0,
    });
  });
});

describe('city names', () => {
  it.each([
    ['Leh', 34.15, 77.57],
    ['Port Blair', 11.65, 92.73],
    ['Delhi', 28.6315, 77.2167], // Connaught Place
    ['Delhi', 28.5245, 77.1855], // Qutub Minar, nearer Delhi than Faridabad
    ['Ghaziabad', 28.67, 77.44],
    ['Noida', 28.57, 77.36],
    ['Kochi', 9.97, 76.28],
  ])('finds %s', (city, lat, lon) => {
    expect(cityOf(String(lat), String(lon))).toBe(city);
  });

  it.each([
    ['0', '0'],
    ['', ''],
    [undefined, undefined],
    ['51.5', '-0.12'], // London
    ['15', '88'],
  ])('calls %p, %p an unknown location', (lat, lon) => {
    expect(cityOf(lat, lon)).toBe(UNKNOWN_LOCATION);
  });

  it('lists every city once, inside India', () => {
    const names = INDIAN_CITY_CENTERS.map((row) => row.city);
    expect(new Set(names).size).toBe(names.length);
    for (const { city, lat, lon } of INDIAN_CITY_CENTERS) {
      expect(lat).toBeGreaterThan(INDIA.minLat);
      expect(lat).toBeLessThan(INDIA.maxLat);
      expect(lon).toBeGreaterThan(INDIA.minLon);
      expect(lon).toBeLessThan(INDIA.maxLon);
      expect(cityOf(lat, lon)).toBe(city);
    }
  });

  it('puts unknown places last in a filter', () => {
    expect(cityOptions(['Pune', UNKNOWN_LOCATION, 'Agra', 'Pune'])).toEqual([
      'Agra',
      'Pune',
      UNKNOWN_LOCATION,
    ]);
  });
});
