type Point = [x: number, y: number]

/** Route as [longitude, latitude] pairs. */
export type Route = Point[]

// Cut from each end so the map doesn't show the door a run starts or ends at.
const TRIM_METERS = 500
const TOLERANCE_METERS = 3
const METERS_PER_DEGREE = 111_320

function distanceToSegment(p: Point, a: Point, b: Point): number {
	const dx = b[0] - a[0]
	const dy = b[1] - a[1]
	const lengthSquared = dx * dx + dy * dy
	const t = lengthSquared
		? Math.max(
				0,
				Math.min(
					1,
					((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / lengthSquared,
				),
			)
		: 0

	return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy)
}

// Douglas-Peucker: drop points that don't visibly change the line.
function simplify(points: Point[]): Point[] {
	if (points.length < 3) return points

	const first = points[0]
	const last = points[points.length - 1]
	let furthest = 0
	let maxDistance = 0

	for (let i = 1; i < points.length - 1; i++) {
		const distance = distanceToSegment(points[i], first, last)
		if (distance > maxDistance) {
			maxDistance = distance
			furthest = i
		}
	}

	if (maxDistance <= TOLERANCE_METERS) return [first, last]

	return [
		...simplify(points.slice(0, furthest + 1)).slice(0, -1),
		...simplify(points.slice(furthest)),
	]
}

function trimEnds(points: Point[]): Point[] {
	const travelled = [0]
	for (let i = 1; i < points.length; i++) {
		travelled.push(
			travelled[i - 1] +
				Math.hypot(
					points[i][0] - points[i - 1][0],
					points[i][1] - points[i - 1][1],
				),
		)
	}

	const total = travelled[travelled.length - 1]
	return points.filter(
		(_, i) =>
			travelled[i] >= TRIM_METERS && travelled[i] <= total - TRIM_METERS,
	)
}

/** Trims and simplifies GPS points into a route small enough to send to the browser. */
export function createRoute(
	latitudes: (number | null)[],
	longitudes: (number | null)[],
): Route | null {
	const coordinates: Point[] = []
	latitudes.forEach((lat, i) => {
		const lng = longitudes[i]
		if (lat != null && lng != null) coordinates.push([lng, lat])
	})
	if (coordinates.length < 2) return null

	// Flat projection to metres, which is accurate enough at the scale of a run.
	const [originLng, originLat] = coordinates[0]
	const lngScale = METERS_PER_DEGREE * Math.cos((originLat * Math.PI) / 180)
	const points = trimEnds(
		coordinates.map(([lng, lat]) => [
			(lng - originLng) * lngScale,
			(lat - originLat) * METERS_PER_DEGREE,
		]),
	)
	if (points.length < 2) return null

	return simplify(points).map(([x, y]) => [
		Number((originLng + x / lngScale).toFixed(5)),
		Number((originLat + y / METERS_PER_DEGREE).toFixed(5)),
	])
}
