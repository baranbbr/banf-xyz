'use client'

import { useEffect, useState } from 'react'
import { play, setEnabled, unlock } from '@anaarsonist/ruido'
import { useBind, useTheme } from '@anaarsonist/ruido/react'
import { wood } from '@anaarsonist/ruido/themes'

const STORAGE_KEY = 'sound'

function readPreference() {
	try {
		return localStorage.getItem(STORAGE_KEY) !== 'off'
	} catch {
		// Storage can be blocked by the browser.
		return true
	}
}

function savePreference(isOn: boolean) {
	try {
		localStorage.setItem(STORAGE_KEY, isOn ? 'on' : 'off')
	} catch {
		// The switch still works until the page is reloaded.
	}
}

/** Sets up sounds for the whole site and lets visitors turn them off. */
export function SoundSwitch() {
	const [isOn, setIsOn] = useState(true)
	useBind()
	useTheme(wood)

	useEffect(() => {
		const saved = readPreference()
		setEnabled(saved)
		setIsOn(saved)
	}, [])

	const toggle = async () => {
		const next = !isOn
		setIsOn(next)
		savePreference(next)
		setEnabled(next)
		if (!next) return
		await unlock()
		play('toggle')
	}

	return (
		<button
			type='button'
			role='switch'
			aria-checked={isOn}
			aria-label='Sound'
			onClick={toggle}
			className='block cursor-pointer whitespace-nowrap transition-all hover:text-neutral-800 dark:hover:text-neutral-100'>
			sound {isOn ? 'on' : 'off'}
		</button>
	)
}
