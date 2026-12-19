/**
 * Game clock + deterministic weather. The living world runs on a day/minute
 * clock (start 08:00, day 1). Weather re-rolls every six in-game hours using
 * the seeded RNG so saves reproduce exactly.
 */
import type { Rng } from "../engine/core/rng.ts";
import type { Phase, Weather } from "./content.ts";

export const DAY_MINUTES = 1440;
export const WEATHER_BLOCK = 360;

export interface ClockState {
  day: number;
  /** Minute of day, 0..1439. */
  minute: number;
  weather: Weather;
}

export type ClockEvent =
  | { type: "day"; day: number }
  | { type: "phase"; phase: Phase }
  | { type: "weather"; weather: Weather };

export function createClock(day = 1, minute = 480, weather: Weather = "clear"): ClockState {
  return { day: Math.max(1, Math.floor(day)), minute: ((Math.floor(minute) % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES, weather };
}

export function phaseAt(minute: number): Phase {
  const m = ((minute % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES;
  if (m >= 300 && m < 480) return "dawn";
  if (m >= 480 && m < 1080) return "day";
  if (m >= 1080 && m < 1260) return "evening";
  return "night";
}

export function isNight(phase: Phase): boolean {
  return phase === "night";
}

export function absMinutes(clock: ClockState): number {
  return (clock.day - 1) * DAY_MINUTES + clock.minute;
}

export function formatTime(minute: number): string {
  const m = ((Math.floor(minute) % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES;
  const hh = Math.floor(m / 60);
  const mm = m % 60;
  return `${hh.toString().padStart(2, "0")}:${mm.toString().padStart(2, "0")}`;
}

export function formatAbsTime(abs: number): string {
  const day = Math.floor(abs / DAY_MINUTES) + 1;
  const minute = ((abs % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES;
  return `Day ${day}, ${formatTime(minute)}`;
}

const PHASE_NAMES: Record<Phase, string> = {
  dawn: "Dawn",
  day: "Day",
  evening: "Dusk",
  night: "Night",
};

export function phaseName(phase: Phase): string {
  return PHASE_NAMES[phase];
}

export const WEATHER_NAMES: Record<Weather, string> = {
  clear: "Clear",
  rain: "Rain",
  fog: "Fog",
  snow: "Snow",
};

/** Deterministic weather roll for a six-hour block. */
export function rollWeather(rng: Rng, phase: Phase): Weather {
  const r = rng.next();
  const cold = phase === "night" || phase === "dawn" || phase === "evening";
  if (cold) {
    if (r < 0.34) return "clear";
    if (r < 0.54) return "fog";
    if (r < 0.72) return "rain";
    return "snow";
  }
  if (r < 0.52) return "clear";
  if (r < 0.72) return "rain";
  if (r < 0.84) return "fog";
  return "snow";
}

/**
 * Advance the clock in place. Fires day/phase/weather events in order.
 * Weather is rolled once for every six-hour boundary crossed.
 */
export function advanceClock(clock: ClockState, minutes: number, rng: Rng): ClockEvent[] {
  const events: ClockEvent[] = [];
  if (!(minutes > 0)) return events;
  let remaining = minutes;
  let guard = 0;
  while (remaining > 0 && guard++ < 10000) {
    const prevPhase = phaseAt(clock.minute);
    const toDayEnd = DAY_MINUTES - clock.minute;
    const step = Math.min(remaining, toDayEnd);
    const prevBlock = Math.floor(clock.minute / WEATHER_BLOCK);
    const target = clock.minute + step;
    clock.minute = target;
    remaining -= step;

    if (clock.minute >= DAY_MINUTES) {
      clock.minute = 0;
      clock.day += 1;
      events.push({ type: "day", day: clock.day });
      const w = rollWeather(rng, phaseAt(0));
      if (w !== clock.weather) {
        clock.weather = w;
        events.push({ type: "weather", weather: w });
      }
      const phase = phaseAt(0);
      events.push({ type: "phase", phase });
      continue;
    }
    // Check phase boundary crossing.
    const newPhase = phaseAt(clock.minute);
    if (newPhase !== prevPhase) {
      events.push({ type: "phase", phase: newPhase });
    }
    // Check six-hour weather block crossing.
    if (Math.floor(clock.minute / WEATHER_BLOCK) !== prevBlock && clock.minute > 0) {
      const w = rollWeather(rng, newPhase);
      if (w !== clock.weather) {
        clock.weather = w;
        events.push({ type: "weather", weather: w });
      }
    }
  }
  return events;
}

export function cloneClock(c: ClockState): ClockState {
  return { day: c.day, minute: c.minute, weather: c.weather };
}

/** Which render colormap ("mood") and sky apply for an outdoor location. */
export function outdoorMood(clock: ClockState): string {
  const phase = phaseAt(clock.minute);
  if (clock.weather === "rain") return "rain";
  if (clock.weather === "fog") return "fog";
  if (clock.weather === "snow") return phase === "night" || phase === "dawn" ? "snow_night" : "snow";
  switch (phase) {
    case "night":
      return "night";
    case "dawn":
    case "evening":
      return "dusk";
    default:
      return "day";
  }
}

/** Ambient sector light multiplier for outdoor maps at the current time. */
export function outdoorLight(clock: ClockState): number {
  const phase = phaseAt(clock.minute);
  let base: number;
  switch (phase) {
    case "dawn":
      base = 0.72;
      break;
    case "day":
      base = 1;
      break;
    case "evening":
      base = 0.66;
      break;
    default:
      base = 0.46;
  }
  if (clock.weather === "rain") base *= 0.82;
  else if (clock.weather === "fog") base *= 0.88;
  else if (clock.weather === "snow") base *= 0.9;
  return base;
}
