import type { T } from "./i18n";

// ----------------------------------------------------------------------------
// FIT Sport enum
// ----------------------------------------------------------------------------
// Map FIT sport codes to i18n keys. Codes 0-48 + 53 are part of the FIT
// profile (Garmin SDK). Anything outside this set is either pre-spec or a
// manufacturer extension; we display the device-provided sport_name text or
// the raw code as a fallback.

export const SPORT_I18N_KEYS: Record<number, string> = {
  0: "sport.generic",
  1: "sport.running",
  2: "sport.cycling",
  3: "sport.transition",
  4: "sport.fitnessEquipment",
  5: "sport.swimming",
  6: "sport.basketball",
  7: "sport.soccer",
  8: "sport.tennis",
  9: "sport.americanFootball",
  10: "sport.training",
  11: "sport.walking",
  12: "sport.crossCountrySkiing",
  13: "sport.alpineSkiing",
  14: "sport.snowboarding",
  15: "sport.rowing",
  16: "sport.mountaineering",
  17: "sport.hiking",
  18: "sport.multisport",
  19: "sport.paddling",
  20: "sport.flying",
  21: "sport.eBiking",
  22: "sport.motorcycling",
  23: "sport.boating",
  24: "sport.driving",
  25: "sport.golf",
  26: "sport.hangGliding",
  27: "sport.horsebackRiding",
  28: "sport.hunting",
  29: "sport.fishing",
  30: "sport.inlineSkating",
  31: "sport.rockClimbing",
  32: "sport.sailing",
  33: "sport.iceSkating",
  34: "sport.skyDiving",
  35: "sport.snowshoeing",
  36: "sport.snowmobiling",
  37: "sport.standUpPaddleboarding",
  38: "sport.surfing",
  39: "sport.wakeboarding",
  40: "sport.waterSkiing",
  41: "sport.kayaking",
  42: "sport.rafting",
  43: "sport.windsurfing",
  44: "sport.kitesurfing",
  45: "sport.tactical",
  46: "sport.jumpmaster",
  47: "sport.boxing",
  48: "sport.floorClimbing",
  53: "sport.diving",
};

/**
 * Resolve a sport code to a localized human-readable name.
 *
 *  - When the device populated `customName` (the `SportMessage.sport_name`
 *    free-text field) AND the integer code is GENERIC (0), prefer the text:
 *    smartwatches and fitness apps that don't bother with the enum often
 *    encode the real activity in this field.
 *  - For known codes we always use the localized FIT name (more reliable
 *    than text from a foreign-language device).
 *  - For unknown codes we fall back to the device text, then to the raw
 *    integer.
 */
export function sportName(
  t: T,
  code: number | null | undefined,
  customName?: string | null,
): string {
  const trimmed = customName?.trim() || "";
  if (code == null) return trimmed || "—";
  if (code === 0 && trimmed) return trimmed;
  const key = SPORT_I18N_KEYS[code];
  if (key) return t(key);
  return trimmed || `#${code}`;
}

// FIT file type codes (file_id.type).
export const FILE_TYPES: Record<number, string> = {
  1: "Device",
  2: "Settings",
  3: "Sport",
  4: "Activity",
  5: "Workout",
  6: "Course",
  7: "Schedules",
  9: "Weight",
  10: "Totals",
  11: "Goals",
};

// FIT manufacturer codes. Brand names are not localized.
export const MANUFACTURERS: Record<number, string> = {
  1: "Garmin",
  2: "Garmin FR405 Antfs",
  3: "Zephyr",
  4: "Dayton",
  5: "IDT",
  6: "SRM",
  7: "Quarq",
  8: "iBike",
  9: "Saris",
  15: "Dynastream",
  32: "Wahoo Fitness",
  38: "Suunto",
  48: "Magellan",
  54: "Polar",
  67: "Stages Cycling",
  68: "Sigma Sport",
  76: "Favero",
  89: "Strava",
  95: "Bryton",
  107: "Lezyne",
  255: "Development",
  263: "Zwift",
  267: "Bkool",
};

export function fileTypeName(code: number | null | undefined): string {
  if (code == null) return "—";
  return FILE_TYPES[code] ?? `#${code}`;
}

export function manufacturerName(code: number | null | undefined): string {
  if (code == null) return "—";
  return MANUFACTURERS[code] ?? `#${code}`;
}

// ----------------------------------------------------------------------------
// Swim stroke enum
// ----------------------------------------------------------------------------

export const SWIM_STROKE_I18N_KEYS: Record<number, string> = {
  0: "swimStroke.freestyle",
  1: "swimStroke.backstroke",
  2: "swimStroke.breaststroke",
  3: "swimStroke.butterfly",
  4: "swimStroke.drill",
  5: "swimStroke.mixed",
  6: "swimStroke.im",
};

export const SWIM_STROKE_SHORT: Record<number, string> = {
  0: "Fr",
  1: "Ba",
  2: "Br",
  3: "Bu",
  4: "Dr",
  5: "Mx",
  6: "IM",
};

export const SWIM_STROKE_COLOR: Record<number, string> = {
  0: "#a78bfa", // freestyle purple
  1: "#60a5fa", // backstroke blue
  2: "#22d3ee", // breaststroke cyan
  3: "#fb923c", // butterfly orange
  4: "#f472b6", // drill pink
  5: "#34d399", // mixed teal (emerald-400, matches app accent)
  6: "#fbbf24", // IM amber
};

export function swimStrokeShort(code: number | null | undefined): string {
  if (code == null) return "–";
  return SWIM_STROKE_SHORT[code] ?? `#${code}`;
}

export function swimStrokeColor(code: number | null | undefined): string {
  if (code == null) return "#94a3b8"; // slate fallback
  return SWIM_STROKE_COLOR[code] ?? "#94a3b8";
}

export function swimStrokeName(t: T, code: number | null | undefined): string {
  if (code == null) return "—";
  const key = SWIM_STROKE_I18N_KEYS[code];
  return key ? t(key) : `#${code}`;
}

// ----------------------------------------------------------------------------
// Pool length unit + length type
// ----------------------------------------------------------------------------

export const POOL_LENGTH_UNIT_KEYS: Record<number, string> = {
  0: "poolUnit.meters",
  1: "poolUnit.yards",
};
// Short suffix for compact display ("25m", "50y").
export const POOL_LENGTH_UNIT_SUFFIX: Record<number, string> = { 0: "m", 1: "y" };

export function poolLengthUnitName(t: T, code: number | null | undefined): string {
  if (code == null) return t("poolUnit.meters");
  const key = POOL_LENGTH_UNIT_KEYS[code];
  return key ? t(key) : "";
}

export function poolLengthUnitSuffix(code: number | null | undefined): string {
  return POOL_LENGTH_UNIT_SUFFIX[code ?? 0] ?? "m";
}

export const LENGTH_TYPE_KEYS: Record<number, string> = {
  0: "lengthType.idle",
  1: "lengthType.active",
};

export function lengthTypeName(t: T, code: number | null | undefined): string {
  if (code == null) return "—";
  const key = LENGTH_TYPE_KEYS[code];
  return key ? t(key) : `#${code}`;
}

// ----------------------------------------------------------------------------
// Constants used across the app
// ----------------------------------------------------------------------------

export const SPORT_CODES = {
  GENERIC: 0,
  RUNNING: 1,
  CYCLING: 2,
  SWIMMING: 5,
  TRAINING: 10,
  HIKING: 17,
} as const;

export function isSwimming(sport: number | null | undefined): boolean {
  return sport === SPORT_CODES.SWIMMING;
}

/** Build a list of (code, localized name) pairs suitable for a select control. */
export function sportOptions(t: T): { code: number; name: string }[] {
  return Object.entries(SPORT_I18N_KEYS)
    .map(([code, key]) => ({ code: Number(code), name: t(key) }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
