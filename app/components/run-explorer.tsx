'use client'

import { useCallback, useState } from 'react'
import type { Route, RunSample } from 'lib/route'
import { getZoneColor } from 'lib/zones'
import { RunChart } from './run-chart'
import { RunMap } from './run-map'

function formatPace(secondsPerKm: number | null): string {
	if (secondsPerKm === null) return '–'
	const seconds = String(secondsPerKm % 60).padStart(2, '0')
	return `${Math.floor(secondsPerKm / 60)}:${seconds}`
}

function formatGrade(grade: number): string {
	return `${grade.toFixed(1).replace('-', '−')}%`
}

function describe({ km, zone, heartRate, elevation, pace, grade }: RunSample) {
	return [
		`Kilometre ${km.toFixed(1)}`,
		zone && `zone ${zone}`,
		`${Math.round(heartRate)} beats per minute`,
		pace && `${formatPace(pace)} per kilometre`,
		`${formatGrade(grade)} grade`,
		`${Math.round(elevation)} metres elevation`,
	]
		.filter(Boolean)
		.join(', ')
}

function Reading({
	label,
	value,
	className,
}: {
	label: string
	value: string
	className: string
}) {
	return (
		<span className={`whitespace-nowrap ${className}`}>
			{label}{' '}
			<span className='font-medium text-neutral-700 dark:text-neutral-300'>
				{value}
			</span>
		</span>
	)
}

/** The route and its chart, linked so that pointing at one marks the other. */
export function RunExplorer({
	route,
	samples,
	label,
	averageHeartRate,
	averagePace,
}: {
	route: Route
	samples: RunSample[]
	label: string
	averageHeartRate: number | null
	averagePace: string
}) {
	const [selected, setSelected] = useState<number | null>(null)
	const [drawn, setDrawn] = useState<number | null>(null)
	const active = selected ?? drawn
	const sample = active === null ? null : samples[active]

	const handleDraw = useCallback(
		(progress: number | null) => {
			if (progress === null) return setDrawn(null)
			const next = samples.findIndex((sample) => sample.progress > progress)
			setDrawn(next < 0 ? samples.length - 1 : Math.max(0, next - 1))
		},
		[samples],
	)

	return (
		<div className='grid gap-6 lg:grid-cols-[23rem_minmax(0,1fr)] lg:gap-8'>
			<div>
				<RunMap
					route={route}
					samples={samples}
					active={active}
					label={label}
					onSelect={setSelected}
					onDraw={handleDraw}
				/>
			</div>
			<div className='flex min-w-0 flex-col'>
				<h3 className='text-sm font-medium'>Heart rate and elevation</h3>
				{/* Fixed widths stop the readings shifting as the numbers change. */}
				<p className='mt-1 mb-4 grid grid-cols-2 gap-x-4 gap-y-1 text-[13px] tabular-nums text-neutral-500 sm:flex'>
					<span className='flex items-center whitespace-nowrap sm:w-28'>
						{sample ? (
							<>
								<span className='font-medium text-neutral-700 dark:text-neutral-300'>
									Km {sample.km.toFixed(1)}
								</span>
								{sample.zone && (
									<>
										<span
											className='mr-1 ml-2 size-1.5 rounded-full'
											style={{
												backgroundColor: getZoneColor(
													sample.zone,
												),
											}}
										/>
										Zone {sample.zone}
									</>
								)}
							</>
						) : (
							'Average'
						)}
					</span>
					<Reading
						label='Heart rate'
						value={
							sample
								? `${Math.round(sample.heartRate)} bpm`
								: averageHeartRate
									? `${Math.round(averageHeartRate)} bpm`
									: '–'
						}
						className='sm:w-32'
					/>
					<Reading
						label='Pace'
						value={`${sample ? formatPace(sample.pace) : averagePace} per km`}
						className='sm:w-28'
					/>
					{sample && (
						<Reading
							label='Grade'
							value={formatGrade(sample.grade)}
							className=''
						/>
					)}
				</p>
				<RunChart
					samples={samples}
					active={active}
					drawn={drawn}
					description={
						sample ? describe(sample) : 'No position selected'
					}
					onSelect={setSelected}
				/>
			</div>
		</div>
	)
}
