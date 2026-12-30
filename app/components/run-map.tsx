'use client'

import 'maplibre-gl/dist/maplibre-gl.css'
import { useEffect, useRef, useState } from 'react'
import { play } from '@anaarsonist/ruido'
import type {
	ExpressionSpecification,
	Map as MapLibreMap,
} from 'maplibre-gl'
import type { Route, RunSample } from 'lib/route'
import { getZoneColor } from 'lib/zones'
import { SoundLink } from './sound-link'

const STYLES = {
	light: 'https://tiles.openfreemap.org/styles/positron',
	dark: 'https://tiles.openfreemap.org/styles/dark',
}
const CREDITS = [
	{ name: 'OpenFreeMap', href: 'https://openfreemap.org' },
	{ name: '© OpenMapTiles', href: 'https://www.openmaptiles.org/' },
	{
		name: '© OpenStreetMap',
		href: 'https://www.openstreetmap.org/copyright',
	},
]
const DRAW_MS = 5000
// How far the glow reaches either side of the active point, as part of the route.
const GLOW_REACH = 0.14
const GLOW_STEPS = 16
// How close the pointer has to be to the route to pick a point on it.
const HOVER_PIXELS = 28
const NO_SAMPLES: RunSample[] = []
// Semitones for each distance marker, climbing a major pentatonic scale.
const MARKER_PITCHES = [0, 2, 4, 7, 9, 12]

// Kept outside the component so it survives moving between pages, which stops
// the animation playing again on the way back. A full reload resets it.
let hasPlayed = false

interface MapControls {
	replay: () => void
	highlight: (index: number | null) => void
}

function createDot(className: string, label?: string) {
	const element = document.createElement('div')
	if (label) {
		element.title = label
		element.setAttribute('aria-label', label)
	}
	// MapLibre controls the marker's own opacity, so the dot inside it fades.
	const dot = document.createElement('div')
	dot.className = `rounded-full transition-opacity duration-200 ${className}`
	element.append(dot)
	return { element, dot }
}

/** Mixes two hex colours into an rgba() colour. */
function mix(from: string, to: string, amount: number, alpha: number) {
	const channels = [1, 3, 5].map((i) => {
		const start = parseInt(from.slice(i, i + 2), 16)
		const end = parseInt(to.slice(i, i + 2), 16)
		return Math.round(start + (end - start) * amount)
	})
	return `rgba(${channels.join(', ')}, ${alpha})`
}

async function createMap(
	container: HTMLElement,
	route: Route,
	samples: RunSample[],
	signal: AbortSignal,
	onReady: (controls: MapControls) => void,
	onSelect?: (index: number | null) => void,
	onDraw?: (progress: number | null) => void,
) {
	const { LngLat, LngLatBounds, Map, Marker, setWorkerUrl } = await import('maplibre-gl')
	if (signal.aborted) return

	// Bundling moves the library, so it can't find its worker file by itself.
	setWorkerUrl(
		new URL('maplibre-gl/dist/maplibre-gl-worker.mjs', import.meta.url)
			.href,
	)

	const darkMode = matchMedia('(prefers-color-scheme: dark)')
	const getStyle = () => (darkMode.matches ? STYLES.dark : STYLES.light)

	const getColor = () => (darkMode.matches ? '#ffffff' : '#000000')
	const bounds = route.reduce(
		(bounds, point) => bounds.extend(point),
		new LngLatBounds(route[0], route[0]),
	)
	const fitBoundsOptions = { padding: 32 }

	const map: MapLibreMap = new Map({
		container,
		style: getStyle(),
		bounds,
		fitBoundsOptions,
		// Credited below the map instead, where it doesn't cover the route.
		attributionControl: false,
		// Page scrolling shouldn't get caught by the map.
		cooperativeGestures: true,
		dragRotate: false,
		pitchWithRotate: false,
	})

	const start = createDot('size-3 border-2 border-white bg-black dark:border-black dark:bg-white', 'Start')
	const finish = createDot('size-3 border-3 border-black bg-white dark:border-white dark:bg-black', 'Finish')
	const cursor = createDot('size-4 border-2 bg-white opacity-0 dark:bg-black')
	// Would otherwise sit between the pointer and the map.
	cursor.element.style.pointerEvents = 'none'
	new Marker({ element: start.element }).setLngLat(route[0]).addTo(map)
	new Marker({ element: finish.element })
		.setLngLat(route[route.length - 1])
		.addTo(map)
	const cursorMarker = new Marker({ element: cursor.element })
		.setLngLat(route[0])
		.addTo(map)

	let frame = 0
	const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
	// Browsers block sound until someone interacts with the page, so the
	// animation waits for that too. Until then the whole route is shown.
	const canAutoPlay = !reducedMotion && !hasPlayed
	let drawOnLoad =
		canAutoPlay && Boolean(navigator.userActivation?.hasBeenActive)

	const travelled = [0]
	for (let i = 1; i < route.length; i++) {
		travelled.push(
			travelled[i - 1] +
				new LngLat(...route[i - 1]).distanceTo(new LngLat(...route[i])),
		)
	}
	const length = travelled[travelled.length - 1]
	const kilometres = length / 1000

	const positionAt = (progress: number): [number, number] => {
		const target = progress * length
		const next = travelled.findIndex((metres) => metres >= target)
		if (next <= 0) return route[next === 0 ? 0 : route.length - 1]
		const from = route[next - 1]
		const to = route[next]
		const ratio =
			(target - travelled[next - 1]) / (travelled[next] - travelled[next - 1])
		return [
			from[0] + (to[0] - from[0]) * ratio,
			from[1] + (to[1] - from[1]) * ratio,
		]
	}
	const positions = samples.map(({ progress }) => positionAt(progress))
	// The first sample of every new km, which is where its dot goes.
	const kilometreMarks = positions.filter(
		(_, i) =>
			i > 0 && Math.floor(samples[i].km) > Math.floor(samples[i - 1].km),
	)

	let highlighted: number | null = null
	// How much of the route is showing, which is less than 1 while drawing.
	let shown = 1

	const showMarks = (isShown: boolean) => {
		finish.dot.classList.toggle('opacity-0', !isShown)
		if (!map.getLayer('run-marks')) return
		map.setPaintProperty('run-marks', 'circle-opacity', isShown ? 1 : 0)
		map.setPaintProperty(
			'run-marks',
			'circle-stroke-opacity',
			isShown ? 1 : 0,
		)
	}

	/** A gradient in the zone colours that fades out away from a sample. */
	const createTint = (index: number): ExpressionSpecification => {
		const { progress } = samples[index]
		const stops: (number | string)[] = []
		for (let i = 0; i <= GLOW_STEPS; i++) {
			const offset = (i / GLOW_STEPS) * 2 - 1
			const at = progress + offset * GLOW_REACH
			if (at < 0 || at > shown) continue
			const next = samples.findIndex((sample) => sample.progress >= at)
			const { zone } = samples[next < 0 ? samples.length - 1 : next]
			stops.push(
				at,
				mix(
					getColor(),
					getZoneColor(zone),
					0.6,
					1 - Math.abs(offset),
				),
			)
		}
		// Nothing is tinted ahead of the line while it's being drawn.
		if (shown < 1) stops.push(shown + 0.0001, 'rgba(0, 0, 0, 0)')
		return [
			'interpolate',
			['linear'],
			['line-progress'],
			...stops,
		] as unknown as ExpressionSpecification
	}

	const updateGlow = (index: number | null) => {
		map.removeFeatureState({ source: 'run-glow' })
		if (index === null) return
		samples.forEach(({ progress }, id) => {
			const distance = Math.abs(progress - samples[index].progress)
			if (distance >= GLOW_REACH || progress > shown) return
			map.setFeatureState(
				{ source: 'run-glow', id },
				{ glow: 1 - distance / GLOW_REACH },
			)
		})
	}

	const highlight = (index: number | null) => {
		highlighted = index
		cursor.dot.classList.toggle('opacity-0', index === null)
		if (index !== null) {
			cursorMarker.setLngLat(positions[index])
			cursor.dot.style.borderColor = getZoneColor(samples[index].zone)
		}
		if (!map.getLayer('run')) return
		const isActive = index !== null
		map.setPaintProperty('run', 'line-opacity', isActive ? 0.45 : 1)
		map.setPaintProperty('run-active', 'line-opacity', isActive ? 1 : 0)
		updateGlow(index)
		if (index === null) return
		map.setPaintProperty('run-active', 'line-gradient', createTint(index))
	}

	// One tick per km, or per 5 km on long runs so it doesn't become a rattle.
	const kilometresPerTick = kilometres > 12 ? 5 : 1

	const drawTo = (progress: number) => {
		shown = progress
		map.setPaintProperty('run', 'line-gradient', [
			'step',
			['line-progress'],
			getColor(),
			progress,
			'rgba(0, 0, 0, 0)',
		])
	}

	const stopDrawing = () => {
		cancelAnimationFrame(frame)
		shown = 1
		showMarks(true)
		onDraw?.(null)
	}

	const draw = () => {
		cancelAnimationFrame(frame)
		document.removeEventListener('click', drawOnFirstClick)
		hasPlayed = true
		showMarks(false)
		const startedAt = performance.now()
		let ticks = 0
		const tick = (now: number) => {
			// The style can be swapped out halfway through.
			if (!map.getLayer('run')) return stopDrawing()
			const progress = Math.max(0, (now - startedAt) / DRAW_MS)
			if (progress >= 1) {
				map.setPaintProperty('run', 'line-gradient', undefined)
				stopDrawing()
				play('success')
				return
			}
			drawTo(progress)
			onDraw?.(progress)

			const passed = Math.floor(
				(progress * kilometres) / kilometresPerTick,
			)
			// A tick right at the end would blur into the finishing sound.
			if (passed > ticks && progress < 0.9) {
				ticks = passed
				const step = Math.min(passed, MARKER_PITCHES.length) - 1
				play('select', {
					emphasis: 'subtle',
					pitch: MARKER_PITCHES[step],
				})
			}
			frame = requestAnimationFrame(tick)
		}
		frame = requestAnimationFrame(tick)
	}

	const drawOnFirstClick = ({ target }: MouseEvent) => {
		// Links and buttons have their own job, so wait for another click.
		if (target instanceof Element && target.closest('a, button')) return
		const { top, bottom } = container.getBoundingClientRect()
		if (bottom > 0 && top < window.innerHeight) draw()
	}

	if (drawOnLoad) showMarks(false)

	// Runs again after a theme change, because a new style drops added layers.
	map.on('style.load', () => {
		map.addSource('run', {
			type: 'geojson',
			lineMetrics: true,
			data: {
				type: 'Feature',
				properties: {},
				geometry: { type: 'LineString', coordinates: route },
			},
		})
		map.addSource('run-glow', {
			type: 'geojson',
			data: {
				type: 'FeatureCollection',
				features: positions.map((coordinates, id) => ({
					type: 'Feature',
					id,
					properties: { color: getZoneColor(samples[id].zone) },
					geometry: { type: 'Point', coordinates },
				})),
			},
		})
		map.addSource('run-marks', {
			type: 'geojson',
			data: {
				type: 'Feature',
				properties: {},
				geometry: { type: 'MultiPoint', coordinates: kilometreMarks },
			},
		})
		const line = {
			type: 'line',
			source: 'run',
			layout: { 'line-cap': 'round', 'line-join': 'round' },
		} as const
		// Overlapping soft dots, because a wide blurred line shows spikes at corners.
		map.addLayer({
			id: 'run-glow',
			type: 'circle',
			source: 'run-glow',
			paint: {
				'circle-radius': 18,
				'circle-blur': 1,
				'circle-color': ['get', 'color'],
				'circle-opacity': [
					'*',
					0.16,
					['coalesce', ['feature-state', 'glow'], 0],
				],
			},
		})
		map.addLayer({
			...line,
			id: 'run',
			paint: { 'line-color': getColor(), 'line-width': 3 },
		})
		map.addLayer({
			...line,
			id: 'run-active',
			paint: { 'line-width': 3, 'line-opacity': 0 },
		})
		map.addLayer({
			id: 'run-marks',
			type: 'circle',
			source: 'run-marks',
			paint: {
				'circle-radius': 2.5,
				'circle-color': darkMode.matches ? '#000000' : '#ffffff',
				'circle-stroke-color': getColor(),
				'circle-stroke-width': 1.25,
			},
		})
		if (drawOnLoad) {
			drawTo(0)
			showMarks(false)
		}
		highlight(highlighted)
	})

	if (onSelect && samples.length > 0) {
		map.on('mousemove', ({ point }) => {
			let nearest: number | null = null
			let nearestDistance = HOVER_PIXELS
			positions.forEach((position, i) => {
				const distance = map.project(position).dist(point)
				if (distance < nearestDistance) {
					nearestDistance = distance
					nearest = i
				}
			})
			onSelect(nearest)
		})
		map.on('mouseout', () => onSelect(null))
	}

	map.once('idle', () => {
		if (drawOnLoad) {
			drawOnLoad = false
			draw()
		} else if (canAutoPlay) {
			document.addEventListener('click', drawOnFirstClick, { signal })
		}
		onReady({
			replay: () => {
				// Bring the route back into view if the map has been moved.
				map.fitBounds(bounds, { ...fitBoundsOptions, duration: 300 })
				draw()
			},
			highlight,
		})
	})

	darkMode.addEventListener(
		'change',
		() => {
			drawOnLoad = false
			stopDrawing()
			map.setStyle(getStyle(), { diff: false })
		},
		{ signal },
	)
	signal.addEventListener('abort', () => {
		cancelAnimationFrame(frame)
		onDraw?.(null)
		map.remove()
	})
}

function ReplayIcon() {
	return (
		<svg
			width='16'
			height='16'
			viewBox='0 0 24 24'
			fill='none'
			stroke='currentColor'
			strokeWidth='2'
			strokeLinecap='round'
			strokeLinejoin='round'
			aria-hidden='true'>
			<path d='M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8' />
			<path d='M3 3v5h5' />
		</svg>
	)
}

export function RunMap({
	route,
	label,
	samples = NO_SAMPLES,
	active = null,
	onSelect,
	onDraw,
}: {
	route: Route
	label: string
	samples?: RunSample[]
	/** The sample to mark on the route. */
	active?: number | null
	onSelect?: (index: number | null) => void
	/** Called with how much of the route is drawn, then null once it's done. */
	onDraw?: (progress: number | null) => void
}) {
	const ref = useRef<HTMLDivElement>(null)
	const [controls, setControls] = useState<MapControls | null>(null)

	useEffect(() => {
		const container = ref.current
		if (!container) return

		const controller = new AbortController()
		const observer = new IntersectionObserver(
			([entry]) => {
				if (!entry.isIntersecting) return
				observer.disconnect()
				createMap(
					container,
					route,
					samples,
					controller.signal,
					setControls,
					onSelect,
					onDraw,
				).catch((error) =>
					console.error('Failed to load run map:', error),
				)
			},
			{ rootMargin: '200px' },
		)
		observer.observe(container)

		return () => {
			observer.disconnect()
			controller.abort()
			setControls(null)
		}
	}, [route, samples, onSelect, onDraw])

	useEffect(() => controls?.highlight(active), [controls, active])

	return (
		<>
			<div
				ref={ref}
				role='region'
				aria-label={label}
				className='h-80 w-full overflow-hidden rounded-xl bg-neutral-100 lg:h-92 dark:bg-neutral-900'
			/>
			<div className='mt-1 mb-3 flex items-center justify-between text-[11px] text-neutral-500'>
				<button
					type='button'
					data-ruido='tap'
					data-ruido-release=''
					data-ruido-emphasis='subtle'
					onClick={() => controls?.replay()}
					aria-label='Replay route'
					title='Replay route'
					className={`-ml-1.5 cursor-pointer p-1.5 transition-colors hover:text-neutral-900 dark:hover:text-neutral-100 ${controls ? '' : 'invisible'}`}>
					<ReplayIcon />
				</button>
				<p className='text-right'>
					{CREDITS.map(({ name, href }, i) => (
						<span key={name}>
							{i > 0 && ', '}
							<SoundLink className='hover:underline' href={href}>
								{name}
							</SoundLink>
						</span>
					))}
				</p>
			</div>
		</>
	)
}
