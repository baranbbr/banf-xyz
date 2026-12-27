import { SoundLink } from './sound-link'
import { SoundSwitch } from './sound-switch'

function ArrowIcon() {
	return (
		<svg
			width='12'
			height='12'
			viewBox='0 0 12 12'
			fill='none'
			xmlns='http://www.w3.org/2000/svg'>
			<path
				d='M2.07102 11.3494L0.963068 10.2415L9.2017 1.98864H2.83807L2.85227 0.454545H11.8438V9.46023H10.2955L10.3097 3.09659L2.07102 11.3494Z'
				fill='currentColor'
			/>
		</svg>
	)
}

export default function Links() {
	return (
		<section className='mb-6'>
			<ul className='font-sm mt-6 flex space-y-2 text-neutral-600 space-x-4 md:space-y-0 dark:text-neutral-300'>
				<li>
					<SoundLink
						className='flex items-center transition-all hover:text-neutral-800 dark:hover:text-neutral-100'
						href='/rss'>
						<ArrowIcon />
						<p className='ml-2 h-7'>rss</p>
					</SoundLink>
				</li>
				<li>
					<SoundLink
						className='flex items-center transition-all hover:text-neutral-800 dark:hover:text-neutral-100'
						href='https://github.com/baranbbr/banf-xyz'>
						<ArrowIcon />
						<p className='ml-2 h-7'>github</p>
					</SoundLink>
				</li>
				<li>
					<SoundLink
						className='flex items-center transition-all hover:text-neutral-800 dark:hover:text-neutral-100'
						href='https://x.com/____baran'>
						<ArrowIcon />
						<p className='ml-2 h-7'>x.com</p>
					</SoundLink>
				</li>
				<li className='ml-auto'>
					<SoundSwitch />
				</li>
			</ul>
		</section>
	)
}
