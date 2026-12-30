'use client'

import {
	memo,
	useId,
	useRef,
	type CSSProperties,
	type KeyboardEvent,
	type PointerEvent,
	type ReactNode,
} from 'react'
import type { RunSample } from 'lib/route'
import { getZoneColor } from 'lib/zones'

// Plots are drawn on this grid and stretched to fit, so they need no measuring.
const WIDTH = 1000
const HEIGHT = 100
// How far the glow reaches either side of the active point, in % of the width.
const GLOW_REACH = 14
const LARGE_STEP = 10
// Samples at each end of a zone that blend into its neighbour.
const ZONE_BLEND = 1.5
// Hides the part of a line that hasn't been drawn yet.
const DRAWN_ONLY = '[clip-path:inset(-2rem_var(--hidden)_-2rem_-1rem)]'

type Domain = [min: number, max: number]

/** Rounds outwards to tens, keeping a minimum span so small changes look small. */
function getDomain(values: number[], minSpan: number): Domain {
	let min = Math.floor(Math.min(...values) / 10) * 10
	const max = Math.max(Math.ceil(Math.max(...values) / 10) * 10, min + minSpan)
	// An even number of tens puts the middle label on a round number.
	if ((max - min) % 20 !== 0) min -= 10
	return [min, max]
}

const toPercent = (index: number, count: number) => (index / (count - 1)) * 100

function toPath(values: number[], [min, max]: Domain): string {
	return values
		.map((value, i) => {
			const x = (i / (values.length - 1)) * WIDTH
			const y = HEIGHT - ((value - min) / (max - min)) * HEIGHT
			return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(2)}`
		})
		.join('')
}

function Layer({
	className = '',
	children,
}: {
	className?: string
	children: ReactNode
}) {
	return (
		<svg
			viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
			preserveAspectRatio='none'
			className={`absolute inset-0 size-full overflow-visible ${className}`}
			aria-hidden='true'>
			{children}
		</svg>
	)
}

/** One line, plus a zone-coloured copy that only shows around the active point. */
const Trace = memo(function Trace({
	samples,
	values,
	domain,
	filled = false,
}: {
	samples: RunSample[]
	values: number[]
	domain: Domain
	filled?: boolean
}) {
	const id = useId()
	const path = toPath(values, domain)
	const line = {
		d: path,
		fill: 'none',
		strokeLinejoin: 'round',
		strokeLinecap: 'round',
		vectorEffect: 'non-scaling-stroke',
	} as const
	// Each stretch of one zone keeps its colour, blending only close to its ends.
	const stops: { offset: number; color: string }[] = []
	for (let start = 0, i = 1; i <= samples.length; i++) {
		if (samples[i]?.zone === samples[start].zone) continue
		const end = i - 1
		const inset = Math.min(ZONE_BLEND, (end - start) / 2)
		const color = getZoneColor(samples[start].zone)
		for (const index of [start + inset, end - inset]) {
			stops.push({ offset: toPercent(index, samples.length), color })
		}
		start = i
	}

	return (
		<>
			<Layer className={DRAWN_ONLY}>
				{filled && (
					<path
						d={`${path}L${WIDTH} ${HEIGHT}L0 ${HEIGHT}Z`}
						className='fill-neutral-100 dark:fill-neutral-900'
					/>
				)}
				<path
					{...line}
					strokeWidth={filled ? 1.5 : 2}
					className={`transition-[stroke] duration-200 ${
						filled
							? 'stroke-neutral-400 dark:stroke-neutral-600'
							: 'stroke-neutral-800 group-data-active:stroke-neutral-400 dark:stroke-neutral-200 dark:group-data-active:stroke-neutral-600'
					}`}
				/>
			</Layer>
			<div className='absolute inset-x-0 -inset-y-8 opacity-0 transition-opacity duration-200 [mask-image:linear-gradient(to_right,transparent_calc(var(--x)-var(--reach)),black_var(--x),transparent_calc(var(--x)+var(--reach-ahead)))] group-data-active:opacity-100'>
				<div className='absolute inset-x-0 inset-y-8'>
					<Layer className='blur-md'>
						<defs>
							<linearGradient
								id={id}
								gradientUnits='userSpaceOnUse'
								x1='0'
								x2={WIDTH}
								y1='0'
								y2='0'>
								{stops.map(({ offset, color }, i) => (
									<stop
										key={i}
										offset={`${offset}%`}
										stopColor={color}
									/>
								))}
							</linearGradient>
						</defs>
						<path
							{...line}
							stroke={`url(#${id})`}
							strokeWidth={filled ? 8 : 16}
							strokeOpacity={0.6}
						/>
					</Layer>
					{!filled && (
						<Layer className={DRAWN_ONLY}>
							<path
								{...line}
								strokeWidth={2}
								className='stroke-neutral-800 dark:stroke-neutral-200'
							/>
						</Layer>
					)}
					<Layer className={DRAWN_ONLY}>
						<path
							{...line}
							stroke={`url(#${id})`}
							strokeWidth={filled ? 1.5 : 2}
							strokeOpacity={filled ? 1 : 0.6}
						/>
					</Layer>
				</div>
			</div>
		</>
	)
})

function Plot({
	domain,
	labels,
	unit = '',
	className,
	children,
}: {
	domain: Domain
	labels: number[]
	unit?: string
	className: string
	children: ReactNode
}) {
	return (
		<div className={`relative ${className}`}>
			{labels.map((label) => (
				<span
					key={label}
					className='absolute right-full mr-3 translate-y-1/2 whitespace-nowrap'
					style={{
						bottom: `${((label - domain[0]) / (domain[1] - domain[0])) * 100}%`,
					}}>
					{label}
					{unit}
				</span>
			))}
			{children}
		</div>
	)
}

function Dot({
	value,
	domain,
	color,
	small = false,
}: {
	value: number
	domain: Domain
	color: string
	small?: boolean
}) {
	return (
		<span
			className={`absolute left-(--x) -translate-x-1/2 translate-y-1/2 rounded-full ${
				small
					? 'size-2'
					: 'size-3 border-2 bg-white dark:bg-black'
			}`}
			style={{
				bottom: `${((value - domain[0]) / (domain[1] - domain[0])) * 100}%`,
				...(small ? { backgroundColor: color } : { borderColor: color }),
			}}
		/>
	)
}

function getKmTicks(samples: RunSample[]): number[] {
	const first = samples[0].km
	const last = samples[samples.length - 1].km
	const step = [1, 2, 5, 10].find((step) => (last - first) / step <= 7) ?? 20
	const ticks: number[] = []
	for (let km = Math.ceil(first / step) * step; km <= last; km += step) {
		ticks.push(km)
	}
	return ticks
}

/** Heart rate and elevation over distance. Pointing at it picks a sample. */
export function RunChart({
	samples,
	active,
	drawn,
	description,
	onSelect,
}: {
	samples: RunSample[]
	active: number | null
	/** Last sample to show while the route is being drawn. */
	drawn: number | null
	/** The active sample in words, for screen readers. */
	description: string
	onSelect: (index: number | null) => void
}) {
	const plotRef = useRef<HTMLDivElement>(null)
	const lastIndex = samples.length - 1
	const sample = active === null ? null : samples[active]
	const color = getZoneColor(sample?.zone ?? null)

	const heartRates = samples.map(({ heartRate }) => heartRate)
	const elevations = samples.map(({ elevation }) => elevation)
	const heartRateDomain = getDomain(heartRates, 40)
	const elevationDomain = getDomain(elevations, 20)
	const firstKm = samples[0].km
	const kmSpan = samples[lastIndex].km - firstKm

	const selectAt = ({ clientX }: PointerEvent) => {
		const { left, width } = plotRef.current!.getBoundingClientRect()
		const ratio = Math.max(0, Math.min(1, (clientX - left) / width))
		onSelect(Math.round(ratio * lastIndex))
	}

	const selectWithKey = (event: KeyboardEvent) => {
		const current = active ?? 0
		const targets: Record<string, number | null> = {
			ArrowRight: current + 1,
			ArrowUp: current + 1,
			ArrowLeft: current - 1,
			ArrowDown: current - 1,
			PageUp: current + LARGE_STEP,
			PageDown: current - LARGE_STEP,
			Home: 0,
			End: lastIndex,
			Escape: null,
		}
		if (!(event.key in targets)) return
		event.preventDefault()
		const target = targets[event.key]
		onSelect(
			target === null ? null : Math.max(0, Math.min(lastIndex, target)),
		)
	}

	return (
		<div
			role='slider'
			tabIndex={0}
			aria-label='Position along the run'
			aria-valuemin={0}
			aria-valuemax={lastIndex}
			aria-valuenow={active ?? 0}
			aria-valuetext={description}
			data-active={sample ? '' : undefined}
			onPointerDown={selectAt}
			onPointerMove={selectAt}
			// A finger has nowhere to hover, so its last position stays selected.
			onPointerLeave={({ pointerType }) => {
				if (pointerType === 'mouse') onSelect(null)
			}}
			onBlur={() => onSelect(null)}
			onKeyDown={selectWithKey}
			className='group flex flex-1 cursor-crosshair touch-pan-y flex-col rounded-md pt-2 pr-1.5 pl-11 text-xs tabular-nums text-neutral-500 outline-offset-4 select-none'
			style={
				{
					'--x': `${toPercent(active ?? 0, samples.length)}%`,
					'--reach': `${GLOW_REACH}%`,
					// While drawing, the glow only trails behind the point.
					'--reach-ahead': `${drawn === null ? GLOW_REACH : 2}%`,
					'--hidden':
						drawn === null
							? '-1rem'
							: `${100 - toPercent(drawn, samples.length)}%`,
				} as CSSProperties
			}>
			<div
				ref={plotRef}
				className='relative flex flex-1 flex-col gap-10'>
				{sample && (
					<span className='absolute inset-y-0 left-(--x) w-px -translate-x-1/2 bg-neutral-200 dark:bg-neutral-800' />
				)}
				<Plot
					domain={heartRateDomain}
					labels={[
						heartRateDomain[0],
						(heartRateDomain[0] + heartRateDomain[1]) / 2,
						heartRateDomain[1],
					]}
					className='min-h-44 flex-1'>
					<Trace
						samples={samples}
						values={heartRates}
						domain={heartRateDomain}
					/>
					{sample && (
						<Dot
							value={sample.heartRate}
							domain={heartRateDomain}
							color={color}
						/>
					)}
				</Plot>
				<Plot
					domain={elevationDomain}
					labels={elevationDomain}
					unit=' m'
					className='h-14'>
					<Trace
						samples={samples}
						values={elevations}
						domain={elevationDomain}
						filled
					/>
					{sample && (
						<Dot
							value={sample.elevation}
							domain={elevationDomain}
							color={color}
							small
						/>
					)}
				</Plot>
			</div>
			<div className='relative mt-3 h-4'>
				{getKmTicks(samples).map((km, i) => (
					<span
						key={km}
						className='absolute -translate-x-1/2 whitespace-nowrap'
						style={{ left: `${((km - firstKm) / kmSpan) * 100}%` }}>
						{km}
						{i === 0 && ' km'}
					</span>
				))}
			</div>
		</div>
	)
}
