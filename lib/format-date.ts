/** Formats a date like "Sunday 4 April 2027". */
export function formatDate(
	date: number | string,
	options?: { timeZone: string },
): string {
	const value = new Date(date)
	// Formatted apart, because browsers disagree on a comma after the weekday.
	const weekday = value.toLocaleDateString('en-GB', {
		weekday: 'long',
		...options,
	})
	const day = value.toLocaleDateString('en-GB', {
		day: 'numeric',
		month: 'long',
		year: 'numeric',
		...options,
	})

	return `${weekday} ${day}`
}
