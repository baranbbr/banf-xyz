import type { RunData } from 'lib/intervals-icu'
import { RunMap } from './run-map'

export function RunRoute({ run }: { run: RunData | null }) {
	if (!run) return null

	const date = run.date.replace(/, \d{4}$/, '')
	const time = run.time.replace(/^00:/, '')

	return (
		<figure className='my-12'>
			{run.route && (
				<RunMap
					route={run.route}
					label={`Map of my latest run: ${run.name}`}
				/>
			)}
			<figcaption className='text-sm tabular-nums text-neutral-600 dark:text-neutral-400'>
				{run.name}, {date}. {run.distance} km in {time} ({run.pace}{' '}
				min/km).
			</figcaption>
		</figure>
	)
}
