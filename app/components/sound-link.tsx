'use client'

import Link from 'next/link'
import type { ComponentProps } from 'react'
import { play } from '@anaarsonist/ruido'

// A faint sound on hover and a tap on click. An element can only mark one
// trigger, so the click plays from code.
const soundProps = {
	'data-ruido': 'select',
	'data-ruido-on': 'hover',
	'data-ruido-emphasis': 'subtle',
	'data-ruido-volume': '0.5',
	'onClick': () => play('tap'),
}

/** A link that opens in a new tab. */
export function SoundLink(props: ComponentProps<'a'>) {
	return (
		<a
			target='_blank'
			rel='noopener noreferrer'
			{...props}
			{...soundProps}
		/>
	)
}

/** A link to another page on this site. */
export function InternalSoundLink(props: ComponentProps<typeof Link>) {
	return <Link {...props} {...soundProps} />
}
