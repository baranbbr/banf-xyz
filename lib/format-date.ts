/** Formats a date like "Sunday, Apr 4, 2027". */
export function formatDate(
	date: number | string,
	options?: { timeZone: string },
): string {
	return new Date(date).toLocaleDateString('en-US', {
		weekday: 'long',
		month: 'short',
		day: 'numeric',
		year: 'numeric',
		...options,
	})
}
