'use client'

import { useSyncExternalStore } from 'react'
import { formatDate } from 'lib/format-date'

const RACE_DAY = Date.UTC(2027, 3, 4)
const DAY_MS = 86_400_000

const subscribe = () => () => {}

function getDaysLeft() {
	const now = new Date()
	const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
	return Math.round((RACE_DAY - today) / DAY_MS)
}

export default function MarathonCountdown() {
	// Worked out in the browser, because the static page can be a day old.
	const daysLeft = useSyncExternalStore(subscribe, getDaysLeft, () => null)

	if (daysLeft !== null && daysLeft < 0) return null

	return (
		// Hidden until the date is known, but still holding its space.
		<div className={`my-10 ${daysLeft === null ? 'invisible' : ''}`}>
			<p className='text-4xl font-semibold tracking-tighter tabular-nums'>
				{daysLeft === 0
					? 'Race day'
					: `${daysLeft ?? 0} ${daysLeft === 1 ? 'day' : 'days'}`}
			</p>
			<p className='mt-1 text-sm text-neutral-600 dark:text-neutral-400'>
				{daysLeft === 0 ? 'at' : 'until'} the Brighton Marathon -{' '}
				{formatDate(RACE_DAY, { timeZone: 'UTC' })}
			</p>
		</div>
	)
}
