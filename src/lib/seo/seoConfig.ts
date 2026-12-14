export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ||
  process.env.NEXT_PUBLIC_APP_URL ||
  'https://nexusaicall.com'
).replace(/\/$/, '');

export const BUSINESS_INFO = {
  name: 'Nexus AI Calling System',
  shortName: 'Nexus AI',
  phone: '+977 9840077623',
  email: 'nexusaicall@gmail.com',
  website: SITE_URL,
  region: 'Nepal (Kathmandu Valley & nationwide) and global online clients',
  address: 'Srijana Nagar, Sallaghari, Bhaktapur, Nepal',
  openingHours: 'Sun–Fri 09:00 AM – 06:00 PM (09:00–18:00)',
  ogImage: '/images/nexus-hero-visual.jpg',
  logo: '/images/nexus-hero-visual.jpg',
  poweredBy: 'Smart soft & Trade link Pvt.Ltd',
} as const;

export const INDEXNOW_KEY = 'nexus8a4f2c9e1b7d3a6c5e0f4b2d8a1c';

export function buildOrganizationSchema() {
  return {
    '@context': 'https://schema.org',
    '@type': 'LocalBusiness',
    name: BUSINESS_INFO.name,
    alternateName: BUSINESS_INFO.shortName,
    url: BUSINESS_INFO.website,
    logo: `${BUSINESS_INFO.website}${BUSINESS_INFO.logo}`,
    image: `${BUSINESS_INFO.website}${BUSINESS_INFO.ogImage}`,
    email: BUSINESS_INFO.email,
    telephone: BUSINESS_INFO.phone,
    address: {
      '@type': 'PostalAddress',
      streetAddress: 'Srijana Nagar, Sallaghari',
      addressLocality: 'Bhaktapur',
      addressRegion: 'Bagmati',
      addressCountry: 'NP',
    },
    openingHoursSpecification: [
      {
        '@type': 'OpeningHoursSpecification',
        dayOfWeek: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
        opens: '09:00',
        closes: '18:00',
      },
    ],
    areaServed: ['NP', 'Worldwide'],
    contactPoint: {
      '@type': 'ContactPoint',
      telephone: BUSINESS_INFO.phone,
      email: BUSINESS_INFO.email,
      contactType: 'customer service',
      availableLanguage: ['Nepali', 'English'],
    },
  };
}

export function buildWebSiteSchema() {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: BUSINESS_INFO.name,
    url: BUSINESS_INFO.website,
    inLanguage: ['en', 'ne'],
  };
}

export function buildBreadcrumbSchema(items: Array<{ name: string; path: string }>) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      item: `${BUSINESS_INFO.website}${item.path}`,
    })),
  };
}
