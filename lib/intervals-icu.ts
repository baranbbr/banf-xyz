import { createTrack, type Route, type RunSample } from 'lib/route'

const API_KEY = process.env.INTERVALS_ICU_API_KEY
const ATHLETE_ID = process.env.INTERVALS_ICU_ATHLETE_ID ?? 'i691810'
const OLDEST_DATE = '2020-01-01'
const STREAM_TYPES = [
	'latlng',
	'distance',
	'heartrate',
	'altitude',
	'fixed_altitude',
	'velocity_smooth',
]
const RUN_TYPES = ['Run', 'TrailRun', 'VirtualRun']

export interface RunData {
	name: string
	distance: string
	time: string
	date: string
	link: string
	pace: string
	// Missing on runs cached before routes were added.
	route?: Route | null
	// Missing on runs cached before the chart was added, or without a sensor.
	samples?: RunSample[] | null
	averageHeartRate?: number | null
	elevationGain?: number | null
}

interface IntervalsIcuActivity {
	id: string
	name?: string
	type?: string
	distance?: number
	moving_time?: number
	start_date?: string
	start_date_local?: string
	average_heartrate?: number | null
	total_elevation_gain?: number | null
	icu_hr_zones?: number[] | null
}

interface IntervalsIcuStream {
	type: string
	data?: (number | null)[]
	data2?: (number | null)[]
}

function assertEnv(name: string, value?: string): string {
	if (!value) {
		throw new Error(`Missing required environment variable: ${name}`)
	}

	return value
}

function getAuthHeader(): string {
	return `Basic ${Buffer.from(
		`API_KEY:${assertEnv('INTERVALS_ICU_API_KEY', API_KEY)}`,
	).toString('base64')}`
}

function calculatePace(distanceInMeters = 0, timeInSeconds = 0): string {
	if (distanceInMeters === 0 || timeInSeconds === 0) return '0:00'

	const secondsPerKm = timeInSeconds / (distanceInMeters / 1000)
	const minutes = Math.floor(secondsPerKm / 60)
	const seconds = Math.floor(secondsPerKm % 60)

	return `${minutes}:${seconds.toString().padStart(2, '0')}`
}

function formatDuration(timeInSeconds = 0): string {
	return new Date(timeInSeconds * 1000).toISOString().substring(11, 19)
}

type Track = ReturnType<typeof createTrack>

async function getTrack({
	id,
	icu_hr_zones,
}: IntervalsIcuActivity): Promise<Track> {
	try {
		const response = await fetch(
			`https://intervals.icu/api/v1/activity/${id}/streams.json?types=${STREAM_TYPES.join(',')}`,
			{
				headers: { Authorization: getAuthHeader() },
				cache: 'no-store',
			},
		)
		if (!response.ok) {
			throw new Error(`Unable to fetch streams (${response.status})`)
		}

		const streams = (await response.json()) as IntervalsIcuStream[]
		const getStream = (type: string) =>
			streams.find((stream) => stream.type === type)
		// Latitudes are in `data`, longitudes in `data2`.
		const latlng = getStream('latlng')
		if (!latlng?.data || !latlng.data2) return null

		return createTrack(
			{
				latitudes: latlng.data,
				longitudes: latlng.data2,
				distance: getStream('distance')?.data,
				heartRate: getStream('heartrate')?.data,
				// Corrected against map data, unlike the watch's own altitude.
				altitude: (getStream('fixed_altitude') ?? getStream('altitude'))
					?.data,
				speed: getStream('velocity_smooth')?.data,
			},
			icu_hr_zones ?? [],
		)
	} catch (error) {
		// The run is still worth showing without its route.
		console.error('Failed to load track:', error)
		return null
	}
}

function normalizeActivity(
	activity: IntervalsIcuActivity,
	track: Track,
): RunData {
	const startedAt = activity.start_date_local ?? activity.start_date

	if (!startedAt) {
		throw new Error('Intervals.icu activity did not include a start date')
	}

	return {
		name: activity.name ?? activity.type ?? 'Activity',
		distance: ((activity.distance ?? 0) / 1000).toFixed(2),
		time: formatDuration(activity.moving_time),
		pace: calculatePace(activity.distance, activity.moving_time),
		date: new Date(startedAt).toLocaleDateString('en-US', {
			weekday: 'long',
			month: 'short',
			day: 'numeric',
			year: 'numeric',
		}),
		link: `https://intervals.icu/activities/${activity.id}`,
		route: track?.route ?? null,
		samples: track?.samples ?? null,
		averageHeartRate: activity.average_heartrate ?? null,
		elevationGain: activity.total_elevation_gain ?? null,
	}
}

export async function getLatestActivity(): Promise<RunData> {
	const params = new URLSearchParams({
		oldest: OLDEST_DATE,
		limit: '10',
		fields: [
			'id',
			'name',
			'type',
			'distance',
			'moving_time',
			'start_date',
			'start_date_local',
			'average_heartrate',
			'total_elevation_gain',
			'icu_hr_zones',
		].join(','),
	})

	const response = await fetch(
		`https://intervals.icu/api/v1/athlete/${ATHLETE_ID}/activities?${params}`,
		{
			headers: { Authorization: getAuthHeader() },
			cache: 'no-store',
		},
	)

	if (!response.ok) {
		throw new Error(
			`Unable to fetch Intervals.icu activities (${response.status})`,
		)
	}

	const activities = (await response.json()) as IntervalsIcuActivity[]
	const latestActivity = activities?.find((activity) =>
		RUN_TYPES.includes(activity.type ?? ''),
	)

	if (!latestActivity) {
		throw new Error('No recent Intervals.icu runs returned for athlete')
	}

	return normalizeActivity(latestActivity, await getTrack(latestActivity))
}
