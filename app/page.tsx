import { BlogPosts } from 'app/components/posts'
import Experience from './components/experience'
import { HeartLogo } from './components/heart-logo'
import MarathonCountdown from './components/marathon-countdown'
import { RunRoute } from './components/run-route'
import { SoundLink } from './components/sound-link'
import { getLatestActivity } from './about/routes'
import { getCachedRunFromBlob } from 'lib/activity-blob'

// Cached until `/api/cron/activity` calls `revalidatePath('/')` after a successful Blob write.
export const revalidate = false

async function getRun() {
	// Local dev always fetches live, so it doesn't depend on the cron having run.
	if (process.env.NODE_ENV !== 'development') {
		const cachedRun = await getCachedRunFromBlob()
		if (cachedRun) return cachedRun
	}

	try {
		return await getLatestActivity()
	} catch (error) {
		console.error('Failed to load latest activity:', error)
		return null
	}
}

export default async function Page() {
	const run = await getRun()

	return (
		<section>
			<h1 className='mb-8 text-2xl font-semibold tracking-tighter'>
				baran.live
			</h1>
			<div className='my-8'>
				<p className='text-neutral-600 dark:text-neutral-300 mb-6'>
					I'm currently a Full-Stack Software Engineer at PlayStation.
					<br />
					In my spare time I enjoy running, hacking on projects and
					travelling.
					<br />
					<br />
					I'm currently training for the 2027 Brighton Marathon. I'm
					running the race to raise money for the{' '}
					<span className='whitespace-nowrap'>
						<HeartLogo /> British
					</span>{' '}
					Heart Foundation. You can support by{' '}
					<SoundLink
						className='text-neutral-900 underline decoration-neutral-400 decoration-[0.1em] underline-offset-2 transition-colors hover:decoration-current dark:text-neutral-100 dark:decoration-neutral-600'
						href='https://2027brightonmarathonweekend.enthuse.com/pf/baran'>
						donating through my fundraising page
					</SoundLink>
					.
				</p>
				<MarathonCountdown />
				<RunRoute run={run} />
				<Experience />
			</div>
			<div className='my-8'>
				<BlogPosts />
			</div>
		</section>
	)
}
