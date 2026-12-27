import { defineCue } from '@anaarsonist/ruido'
import { knock, thud } from '@anaarsonist/ruido/layers'

/** Seconds between the two halves of a heartbeat, shared with its animation. */
export const HEARTBEAT_GAP = 0.2

/** "Lub-dub": a low knock, then a lighter one slightly higher. */
export const heartbeat = defineCue({
	gain: 0.55,
	layers: [
		knock(196, { decay: 0.12, peak: 0.3 }),
		thud(320, { decay: 0.06, peak: 0.25 }),
		knock(247, { decay: 0.09, peak: 0.2, offset: HEARTBEAT_GAP }),
		thud(420, { decay: 0.04, peak: 0.15, offset: HEARTBEAT_GAP }),
	],
})
