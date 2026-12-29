// Garmin's heart rate zone colours: grey, blue, green, orange and red.
const ZONE_COLORS = ['#a6a6a6', '#3b97f3', '#82c91e', '#f98925', '#d32020']

/**
 * Intervals.icu splits Garmin's top zone into three (5 to 7), so they're all red.
 * Runs without heart rate zones are grey.
 */
export function getZoneColor(zone: number | null): string {
	return ZONE_COLORS[Math.min(zone ?? 1, ZONE_COLORS.length) - 1]
}
