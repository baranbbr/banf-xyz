'use client'

import 'maplibre-gl/dist/maplibre-gl.css'
import { useEffect, useRef, useState } from 'react'
import { play } from '@anaarsonist/ruido'
import type { Map as MapLibreMap } from 'maplibre-gl'
import type { Route } from 'lib/route'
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
const DRAW_MS = 2400
// Semitones for each distance marker, climbing a major pentatonic scale.
const MARKER_PITCHES = [0, 2, 4, 7, 9, 12]

// Kept outside the component so it survives moving between pages, which stops
// the animation playing again on the way back. A full reload resets it.
let hasPlayed = false

function createPin(label: string, isSolid: boolean) {
	const element = document.createElement('div')
	element.title = label
	element.setAttribute('aria-label', label)
	element.className = 'text-black dark:text-white'
	// The outline is the page colour, so the pin stands out from the route.
	element.innerHTML = `
		<svg width="20" height="26" viewBox="0 0 20 26" class="block transition-opacity duration-200" aria-hidden="true">
			<path d="M10 25C10 25 18.5 15.5 18.5 9.5a8.5 8.5 0 0 0-17 0C1.5 15.5 10 25 10 25Z" fill="currentColor" class="stroke-white dark:stroke-black" stroke-width="1.5" />
			${isSolid ? '' : '<circle cx="10" cy="9.5" r="4" class="fill-white dark:fill-black" />'}
		</svg>`
	return element
}

async function createMap(
	container: HTMLElement,
	route: Route,
	signal: AbortSignal,
	onReady: (replay: () => void) => void,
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

	const startPin = createPin('Start', false)
	const endPin = createPin('Finish', true)
	new Marker({ element: startPin, anchor: 'bottom' })
		.setLngLat(route[0])
		.addTo(map)
	new Marker({ element: endPin, anchor: 'bottom' })
		.setLngLat(route[route.length - 1])
		.addTo(map)
	// MapLibre controls the pin's own opacity, so fade the drawing inside it.
	const showEndPin = (isShown: boolean) =>
		endPin.firstElementChild?.classList.toggle('opacity-0', !isShown)

	let frame = 0
	const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
	// Browsers block sound until someone interacts with the page, so the
	// animation waits for that too. Until then the whole route is shown.
	const canAutoPlay = !reducedMotion && !hasPlayed
	let drawOnLoad =
		canAutoPlay && Boolean(navigator.userActivation?.hasBeenActive)

	const kilometres =
		route.reduce(
			(total, point, i) =>
				i === 0
					? 0
					: total +
						new LngLat(...route[i - 1]).distanceTo(
							new LngLat(...point),
						),
			0,
		) / 1000
	// One tick per km, or per 5 km on long runs so it doesn't become a rattle.
	const kilometresPerTick = kilometres > 12 ? 5 : 1

	const drawTo = (progress: number) =>
		map.setPaintProperty('run', 'line-gradient', [
			'step',
			['line-progress'],
			getColor(),
			progress,
			'rgba(0, 0, 0, 0)',
		])

	const draw = () => {
		cancelAnimationFrame(frame)
		document.removeEventListener('click', drawOnFirstClick)
		hasPlayed = true
		showEndPin(false)
		const startedAt = performance.now()
		let ticks = 0
		const tick = (now: number) => {
			// The style can be swapped out halfway through.
			if (!map.getLayer('run')) return
			const progress = Math.max(0, (now - startedAt) / DRAW_MS)
			if (progress >= 1) {
				map.setPaintProperty('run', 'line-gradient', undefined)
				showEndPin(true)
				play('success')
				return
			}
			drawTo(progress)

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

	if (drawOnLoad) showEndPin(false)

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
		map.addLayer({
			id: 'run',
			type: 'line',
			source: 'run',
			layout: { 'line-cap': 'round', 'line-join': 'round' },
			paint: { 'line-color': getColor(), 'line-width': 3 },
		})
		if (drawOnLoad) drawTo(0)
	})

	map.once('idle', () => {
		if (drawOnLoad) {
			drawOnLoad = false
			draw()
		} else if (canAutoPlay) {
			document.addEventListener('click', drawOnFirstClick, { signal })
		}
		onReady(() => {
			// Bring the route back into view if the map has been moved.
			map.fitBounds(bounds, { ...fitBoundsOptions, duration: 300 })
			draw()
		})
	})

	darkMode.addEventListener(
		'change',
		() => {
			cancelAnimationFrame(frame)
			drawOnLoad = false
			showEndPin(true)
			map.setStyle(getStyle(), { diff: false })
		},
		{ signal },
	)
	signal.addEventListener('abort', () => {
		cancelAnimationFrame(frame)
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

export function RunMap({ route, label }: { route: Route; label: string }) {
	const ref = useRef<HTMLDivElement>(null)
	const [replay, setReplay] = useState<(() => void) | null>(null)

	useEffect(() => {
		const container = ref.current
		if (!container) return

		const controller = new AbortController()
		const observer = new IntersectionObserver(
			([entry]) => {
				if (!entry.isIntersecting) return
				observer.disconnect()
				createMap(container, route, controller.signal, (replay) =>
					setReplay(() => replay),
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
			setReplay(null)
		}
	}, [route])

	return (
		<>
			<div
				ref={ref}
				role='region'
				aria-label={label}
				className='h-80 w-full bg-neutral-100 dark:bg-neutral-900'
			/>
			<div className='mt-1 mb-3 flex items-center justify-between text-[11px] text-neutral-500'>
				<button
					type='button'
					data-ruido='tap'
					data-ruido-release=''
					data-ruido-emphasis='subtle'
					onClick={() => replay?.()}
					aria-label='Replay route'
					title='Replay route'
					className={`-ml-1.5 cursor-pointer p-1.5 transition-colors hover:text-neutral-900 dark:hover:text-neutral-100 ${replay ? '' : 'invisible'}`}>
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
