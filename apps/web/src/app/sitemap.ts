import { MetadataRoute } from 'next'
import { readLiveArticles } from '@/lib/blog'
import { readCaseStudies } from '@/lib/case-studies'

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? 'https://www.novahorizon.com').replace(/\/$/, '')

  const routes = [
    '',
    '/about',
    '/partnership',
    '/tools/consultant',
    '/brand',
    '/services',
    '/work',
    '/pricing',
    '/team',
    '/careers',
    '/faq',
    '/contact',
    '/book',
    '/process',
    '/security',
    '/sla-guarantee',
    '/work/testimonials',
    '/tools/audit',
    '/tools/estimator',
    '/blog',
    '/guides',
    '/industries',
    '/locations',
    '/glossary', // Added glossary
  ].map((route) => ({
    url: `${baseUrl}${route}`,
    lastModified: new Date(),
    changeFrequency: 'weekly' as const,
    priority: route === '' ? 1 : 0.8,
  }))

  // Dynamic service pages
  const servicePages = [
    'web-development', 'software-development', 'app-development', 'ecommerce',
    'ui-ux', 'ai-automation', 'seo', 'devops', 'maintenance', 'website-redesign', 'mvp-development'
  ].map((slug) => ({
    url: `${baseUrl}/services/${slug}`,
    lastModified: new Date(),
    changeFrequency: 'monthly' as const,
    priority: 0.7,
  }))

  // Dynamic location pages
  const locationPages = ['delhi', 'mumbai', 'bengaluru', 'varanasi', 'dubai'].map((slug) => ({
    url: `${baseUrl}/locations/${slug}`,
    lastModified: new Date(),
    changeFrequency: 'monthly' as const,
    priority: 0.7,
  }))

  // Every live blog article, across all pages of the list
  const articlePages: MetadataRoute.Sitemap = []
  for (let page = 1; page <= 50; page++) {
    const batch = await readLiveArticles({ page, pageSize: 50 })
    if (!batch) break
    for (const a of batch.items) {
      articlePages.push({
        url: `${baseUrl}/blog/${a.slug}`,
        lastModified: new Date(a.publishedAt),
        changeFrequency: 'monthly' as const,
        priority: 0.6,
      })
    }
    if (page * batch.pageSize >= batch.total) break
  }

  // Every published case study in the portfolio
  const studies = (await readCaseStudies()) ?? []
  const caseEntries: MetadataRoute.Sitemap = [
    { url: `${baseUrl}/case-studies`, lastModified: new Date(), changeFrequency: 'weekly' as const, priority: 0.8 },
    ...studies.map((c) => ({
      url: `${baseUrl}/case-studies/${c.slug}`,
      lastModified: new Date(c.publishedAt),
      changeFrequency: 'monthly' as const,
      priority: 0.7,
    })),
  ]

  return [...routes, ...servicePages, ...locationPages, ...articlePages, ...caseEntries]
}
