/** Route as [longitude, latitude] pairs. */
export type Route = [longitude: number, latitude: number][]

/** One evenly spaced step along the part of a run that is shown on the map. */
export interface RunSample {
	km: number
	/** How far along the drawn route this is, from 0 to 1. */
	progress: number
	heartRate: number
	/** Starts at 1. Missing if the run has no heart rate zones. */
	zone: number | null
	/** Metres above sea level. */
	elevation: number
	/** Seconds per km. Missing while standing still. */
	pace: number | null
	/** Slope in percent. */
	grade: number
}

type Stream = (number | null)[]

export interface RunStreams {
	latitudes: Stream
	longitudes: Stream
	/** Metres from the start. */
	distance?: Stream
	heartRate?: Stream
	altitude?: Stream
	/** Metres per second. */
	speed?: Stream
}

interface Point {
	x: number
	y: number
	/** Metres covered by the GPS line so far. */
	travelled: number
	/** Position in the streams. */
	index: number
}

// Cut from each end so the map doesn't show the door a run starts or ends at.
const TRIM_METERS = 500
const TOLERANCE_METERS = 3
const METERS_PER_DEGREE = 111_320
const SAMPLE_COUNT = 240
// Readings this close to a sample are averaged, which hides sensor noise.
const SMOOTHING_METERS = 40
// Slope is measured over this distance either side of a sample.
const GRADE_METERS = 100
const STANDING_STILL_SPEED = 0.5

function distanceToSegment(p: Point, a: Point, b: Point): number {
	const dx = b.x - a.x
	const dy = b.y - a.y
	const lengthSquared = dx * dx + dy * dy
	const t = lengthSquared
		? Math.max(
				0,
				Math.min(
					1,
					((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSquared,
				),
			)
		: 0

	return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy)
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

/** Returns a function that finds how far along `line`, from 0 to 1, a point is. */
function createProgress(line: Point[]) {
	const lengths = [0]
	for (let i = 1; i < line.length; i++) {
		lengths.push(
			lengths[i - 1] +
				Math.hypot(line[i].x - line[i - 1].x, line[i].y - line[i - 1].y),
		)
	}
	const total = lengths[lengths.length - 1]

	return ({ travelled }: Point) => {
		const next = line.findIndex((point) => point.travelled >= travelled)
		if (next <= 0 || total === 0) return 0
		const from = line[next - 1]
		const ratio =
			(travelled - from.travelled) / (line[next].travelled - from.travelled)

		return (
			(lengths[next - 1] + ratio * (lengths[next] - lengths[next - 1])) /
			total
		)
	}
}

function round(value: number, digits: number): number {
	return Number(value.toFixed(digits))
}

function createSamples(
	points: Point[],
	line: Point[],
	{ distance, heartRate, altitude, speed }: RunStreams,
	heartRateZones: number[],
): RunSample[] | null {
	if (!distance || !heartRate || !altitude || !speed) return null

	const records = points.flatMap((point) => {
		const metres = distance[point.index]
		return metres == null ? [] : [{ point, metres }]
	})
	if (records.length < 2) return null

	const start = records[0].metres
	const step =
		(records[records.length - 1].metres - start) / (SAMPLE_COUNT - 1)
	if (step <= 0) return null

	const getProgress = createProgress(line)
	const radius = Math.max(SMOOTHING_METERS, step)

	const averageNear = (stream: Stream, metres: number): number | null => {
		let sum = 0
		let count = 0
		for (const record of records) {
			const value = stream[record.point.index]
			if (value == null || Math.abs(record.metres - metres) > radius) continue
			sum += value
			count++
		}
		return count ? sum / count : null
	}

	const samples: RunSample[] = []
	for (let i = 0; i < SAMPLE_COUNT; i++) {
		const metres = start + i * step
		const { point } =
			records.find((record) => record.metres >= metres) ??
			records[records.length - 1]
		const previous = samples[i - 1]
		// Carry the last reading over gaps where a sensor dropped out.
		const bpm = averageNear(heartRate, metres) ?? previous?.heartRate
		const elevation = averageNear(altitude, metres) ?? previous?.elevation
		if (bpm == null || elevation == null) return null

		const metresPerSecond = averageNear(speed, metres) ?? 0
		// Each zone is stored as its highest heart rate.
		const zone = heartRateZones.findIndex((max) => Math.round(bpm) <= max)

		samples.push({
			km: round(metres / 1000, 3),
			progress: round(getProgress(point), 4),
			heartRate: round(bpm, 1),
			zone: heartRateZones.length
				? (zone < 0 ? heartRateZones.length - 1 : zone) + 1
				: null,
			elevation: round(elevation, 1),
			pace:
				metresPerSecond > STANDING_STILL_SPEED
					? Math.round(1000 / metresPerSecond)
					: null,
			grade: 0,
		})
	}

	const reach = Math.max(1, Math.round(GRADE_METERS / step))
	return samples.map((sample, i) => {
		const from = samples[Math.max(0, i - reach)]
		const to = samples[Math.min(samples.length - 1, i + reach)]
		const rise = to.elevation - from.elevation
		return {
			...sample,
			grade: round(rise / ((to.km - from.km) * 10), 1),
		}
	})
}

/** Turns GPS and sensor streams into a route and samples small enough to send to the browser. */
export function createTrack(
	streams: RunStreams,
	heartRateZones: number[] = [],
): { route: Route; samples: RunSample[] | null } | null {
	const { latitudes, longitudes } = streams
	const originIndex = latitudes.findIndex(
		(lat, i) => lat != null && longitudes[i] != null,
	)
	if (originIndex < 0) return null

	// Flat projection to metres, which is accurate enough at the scale of a run.
	const originLat = latitudes[originIndex]!
	const originLng = longitudes[originIndex]!
	const lngScale = METERS_PER_DEGREE * Math.cos((originLat * Math.PI) / 180)

	const points: Point[] = []
	latitudes.forEach((lat, index) => {
		const lng = longitudes[index]
		if (lat == null || lng == null) return
		const x = (lng - originLng) * lngScale
		const y = (lat - originLat) * METERS_PER_DEGREE
		const previous = points[points.length - 1]
		const travelled = previous
			? previous.travelled + Math.hypot(x - previous.x, y - previous.y)
			: 0
		points.push({ x, y, travelled, index })
	})

	const total = points[points.length - 1].travelled
	const shown = points.filter(
		({ travelled }) =>
			travelled >= TRIM_METERS && travelled <= total - TRIM_METERS,
	)
	if (shown.length < 2) return null

	const line = simplify(shown)

	return {
		route: line.map(({ x, y }) => [
			round(originLng + x / lngScale, 5),
			round(originLat + y / METERS_PER_DEGREE, 5),
		]),
		// Only made from the shown points, so nothing about the trimmed ends leaks.
		samples: createSamples(shown, line, streams, heartRateZones),
	}
}
