import type { ReactNode } from 'react'
import type { RunData } from 'lib/intervals-icu'
import { RunExplorer } from './run-explorer'
import { RunMap } from './run-map'

const ICONS = {
	distance: <path d='M1 3.5 5.5 2v10.5L1 14zM6.5 2l3 1.5V14l-3-1.5zM10.5 3.5 15 2v10.5L10.5 14z' />,
	time: (
		<path
			fillRule='evenodd'
			d='M8 1a7 7 0 1 0 0 14A7 7 0 0 0 8 1m.75 3.5h-1.5v4l2.75 2.05.9-1.2-2.15-1.6z'
		/>
	),
	heart: <path d='M8 14.5 2.2 8.7a3.9 3.9 0 0 1 5.5-5.5l.3.3.3-.3a3.9 3.9 0 0 1 5.5 5.5z' />,
	elevation: <path d='M2.5 1.5H4v1h9.5L11.5 6l2 3.5H4v5H2.5z' />,
}

function Stat({
	icon,
	label,
	children,
}: {
	icon: ReactNode
	label: string
	children: ReactNode
}) {
	return (
		<div>
			<dt className='flex items-center gap-1.5 text-[13px] text-neutral-500'>
				<svg
					viewBox='0 0 16 16'
					className='size-3.5 shrink-0 fill-neutral-400 dark:fill-neutral-600'
					aria-hidden='true'>
					{icon}
				</svg>
				{label}
			</dt>
			<dd className='mt-0.5 text-lg font-medium tracking-tight tabular-nums'>
				{children}
			</dd>
		</div>
	)
}

export function RunRoute({ run }: { run: RunData | null }) {
	if (!run) return null

	const date = run.date.replace(/, \d{4}$/, '')
	const time = run.time.replace(/^00:/, '')
	const label = `Map of my latest run: ${run.name}`

	if (run.route && run.samples) {
		return (
			// Wider than the text on large screens, to fit the chart beside the map.
			<section
				aria-label='My latest run'
				className='my-12 lg:-mx-48 lg:rounded-3xl lg:border lg:border-neutral-200 lg:p-6 dark:lg:border-neutral-800'>
				<div className='mb-6 flex flex-col justify-between gap-5 lg:flex-row'>
					<div>
						<h2 className='text-lg font-medium tracking-tight'>
							{run.name}
						</h2>
						<p className='text-sm text-neutral-500'>{date}</p>
					</div>
					<dl className='grid grid-cols-2 gap-x-8 gap-y-4 sm:flex'>
						<Stat icon={ICONS.distance} label='Distance'>
							{run.distance} km
						</Stat>
						<Stat icon={ICONS.time} label='Moving time'>
							{time}
						</Stat>
						{run.averageHeartRate != null && (
							<Stat icon={ICONS.heart} label='Average heart rate'>
								{Math.round(run.averageHeartRate)} bpm
							</Stat>
						)}
						{run.elevationGain != null && (
							<Stat icon={ICONS.elevation} label='Elevation gain'>
								{Math.round(run.elevationGain)} m
							</Stat>
						)}
					</dl>
				</div>
				<RunExplorer
					route={run.route}
					samples={run.samples}
					label={label}
					averageHeartRate={run.averageHeartRate ?? null}
					averagePace={run.pace}
				/>
			</section>
		)
	}

	return (
		<figure className='my-12'>
			{run.route && <RunMap route={run.route} label={label} />}
			<figcaption className='text-sm tabular-nums text-neutral-600 dark:text-neutral-400'>
				{run.name}, {date}. {run.distance} km in {time} ({run.pace}{' '}
				min/km).
			</figcaption>
		</figure>
	)
}
