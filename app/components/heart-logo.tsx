'use client'

import { useRef } from 'react'
import { play } from '@anaarsonist/ruido'
import { HEARTBEAT_GAP, heartbeat } from 'lib/sounds'

const DURATION_MS = 700
const SECOND_BEAT = (HEARTBEAT_GAP * 1000) / DURATION_MS

/** The British Heart Foundation logo, which beats when hovered or pressed. */
export function HeartLogo() {
	const ref = useRef<HTMLImageElement>(null)

	const beat = () => {
		play(heartbeat)
		if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
		ref.current?.animate(
			[
				{ transform: 'scale(1)', offset: 0 },
				{ transform: 'scale(1.35)', offset: 0.1 },
				{ transform: 'scale(1.05)', offset: SECOND_BEAT },
				{ transform: 'scale(1.22)', offset: SECOND_BEAT + 0.1 },
				{ transform: 'scale(1)', offset: 1 },
			],
			{ duration: DURATION_MS, easing: 'ease-out' },
		)
	}

	return (
		<button
			type='button'
			aria-label='British Heart Foundation logo, play a heartbeat'
			className='cursor-pointer align-[-2px]'
			// Touch screens also fire this just before a click.
			onPointerEnter={(event) => event.pointerType === 'mouse' && beat()}
			onClick={beat}>
			<img
				ref={ref}
				src='/bhf-logo.svg'
				alt=''
				width={20}
				height={16}
				className='block h-4 w-5'
			/>
		</button>
	)
}
