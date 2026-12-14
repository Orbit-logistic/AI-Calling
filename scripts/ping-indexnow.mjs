#!/usr/bin/env node
const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://nexusaicall.com').replace(/\/$/, '');
const INDEXNOW_KEY = 'nexus8a4f2c9e1b7d3a6c5e0f4b2d8a1c';

const urls = [
  `${SITE_URL}/`,
  `${SITE_URL}/pricing`,
  `${SITE_URL}/integrations`,
  `${SITE_URL}/help`,
  `${SITE_URL}/free-trial`,
  `${SITE_URL}/agents`,
  `${SITE_URL}/privacy-policy`,
  `${SITE_URL}/terms-and-conditions`,
  `${SITE_URL}/help/ai-receptionist-nepali-and-english`,
  `${SITE_URL}/help/sip-pabx-integration-for-office-landlines`,
  `${SITE_URL}/help/nexus-ai-pricing-and-credit-structure`,
  `${SITE_URL}/help/setup-timeline-for-nexus-ai`,
  `${SITE_URL}/help/what-is-included-in-nexus-ai`,
  `${SITE_URL}/help/industry-use-cases-hospitals-hotels-schools-government`,
];

const res = await fetch('https://api.indexnow.org/indexnow', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json; charset=utf-8' },
  body: JSON.stringify({
    host: new URL(SITE_URL).host,
    key: INDEXNOW_KEY,
    keyLocation: `${SITE_URL}/${INDEXNOW_KEY}.txt`,
    urlList: urls,
  }),
});

console.log('IndexNow ping status:', res.status);
if (!res.ok) {
  console.error(await res.text());
  process.exit(1);
}
