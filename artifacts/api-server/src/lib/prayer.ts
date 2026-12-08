import {
  Coordinates,
  CalculationMethod,
  PrayerTimes,
  type CalculationParameters,
} from "adhan";
import type { Mosque } from "@workspace/db";
import { formatLocalTime } from "./time";

function paramsFor(method: string): CalculationParameters {
  switch (method) {
    case "Kemenag":
    case "JAKIM":
      // Fajr 20°, Isha 18° — matches Kemenag RI and JAKIM conventions.
      return CalculationMethod.Singapore();
    case "ISNA":
      return CalculationMethod.NorthAmerica();
    case "UmmAlQura":
      return CalculationMethod.UmmAlQura();
    case "MWL":
    default:
      return CalculationMethod.MuslimWorldLeague();
  }
}

export interface DailyPrayerTimes {
  date: string;
  subuh: string;
  dzuhur: string;
  maghrib: string;
}

const cache = new Map<string, DailyPrayerTimes>();

type PrayerMosque = Pick<
  Mosque,
  | "id"
  | "latitude"
  | "longitude"
  | "timezone"
  | "prayerMethod"
  | "subuhOverride"
  | "dzuhurOverride"
  | "maghribOverride"
>;

export function computePrayerTimes(
  mosque: PrayerMosque,
  dateStr: string,
): DailyPrayerTimes {
  const key = `${mosque.latitude},${mosque.longitude},${mosque.timezone},${mosque.prayerMethod},${dateStr}`;
  let base = cache.get(key);
  if (!base) {
    const [y, m, d] = dateStr.split("-").map((x) => parseInt(x, 10));
    // adhan reads the calendar Y/M/D components of the given Date.
    const pt = new PrayerTimes(
      new Coordinates(mosque.latitude, mosque.longitude),
      new Date(y, m - 1, d, 12, 0, 0),
      paramsFor(mosque.prayerMethod),
    );
    base = {
      date: dateStr,
      subuh: formatLocalTime(mosque.timezone, pt.fajr),
      dzuhur: formatLocalTime(mosque.timezone, pt.dhuhr),
      maghrib: formatLocalTime(mosque.timezone, pt.maghrib),
    };
    if (cache.size > 5000) cache.clear();
    cache.set(key, base);
  }
  return {
    date: dateStr,
    subuh: mosque.subuhOverride || base.subuh,
    dzuhur: mosque.dzuhurOverride || base.dzuhur,
    maghrib: mosque.maghribOverride || base.maghrib,
  };
}
