export default function robots() {
  return {
    rules: {
      userAgent: '*',
      allow: ['/', '/api/media/'],
      disallow: ['/admin', '/api/'],
    },
    sitemap: 'https://www.sanjilibas.com/sitemap.xml',
  };
}
