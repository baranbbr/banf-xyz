import { formatDate, getBlogPosts } from 'app/blog/utils'
import { InternalSoundLink } from './sound-link'

export function BlogPosts() {
	let allBlogs = getBlogPosts()

	return (
		<div>
			<h1 className='font-semibold text-2xl mb-8 tracking-tighter'>
				Blog
			</h1>
			{allBlogs
				.sort((a, b) => {
					if (
						new Date(a.metadata.publishedAt) >
						new Date(b.metadata.publishedAt)
					) {
						return -1
					}
					return 1
				})
				.map((post) => (
					<InternalSoundLink
						key={post.slug}
						className='group flex flex-col space-y-1 mb-4'
						href={`/blog/${post.slug}`}>
						<div className='w-full flex flex-col md:flex-row space-x-0 md:space-x-2'>
							<p className='text-neutral-600 dark:text-neutral-400 w-[100px] tabular-nums'>
								{formatDate(post.metadata.publishedAt, false)}
							</p>
							<p className='text-neutral-900 dark:text-neutral-100 tracking-tight decoration-neutral-400 decoration-[0.1em] underline-offset-2 group-hover:underline dark:decoration-neutral-600'>
								{post.metadata.title}
							</p>
						</div>
					</InternalSoundLink>
				))}
		</div>
	)
}
