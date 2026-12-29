import type { Project } from '@wayfinder/domain';
import { COMMUNITY_MEETING, MEETING_STARTS_AT } from '../content/community';
import { SERVICES } from '../content/services';
import { CONTACT_PATH, PERSON, SITE_URL, absoluteUrl } from './site.config';

const PERSON_ID = `${SITE_URL}/#person`;

export function buildPersonJsonLd(): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'Person',
    '@id': PERSON_ID,
    name: PERSON.name,
    jobTitle: PERSON.jobTitle,
    url: `${SITE_URL}/`,
    contactPoint: { '@type': 'ContactPoint', url: absoluteUrl(CONTACT_PATH) },
    address: {
      '@type': 'PostalAddress',
      addressLocality: PERSON.locality,
      addressRegion: PERSON.region,
      addressCountry: PERSON.country,
    },
  };
}

// The shared job title also prints on the résumé, so only the home page words it differently.
export function buildHomePersonJsonLd(
  description: string,
): Record<string, unknown> {
  return {
    ...buildPersonJsonLd(),
    jobTitle: 'Software Engineer',
    description,
    knowsAbout: SERVICES.map((service) => service.name),
  };
}

export function buildMeetingJsonLd(): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'Event',
    name: COMMUNITY_MEETING.name,
    description: COMMUNITY_MEETING.heading,
    startDate: MEETING_STARTS_AT,
    location: {
      '@type': 'Place',
      name: COMMUNITY_MEETING.venue,
      address: {
        '@type': 'PostalAddress',
        addressLocality: COMMUNITY_MEETING.town,
        addressRegion: COMMUNITY_MEETING.region,
        addressCountry: COMMUNITY_MEETING.country,
      },
    },
    image: absoluteUrl(COMMUNITY_MEETING.poster.path),
  };
}

export function buildProjectJsonLd(project: Project): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'CreativeWork',
    name: project.name,
    description: project.tagline,
    url: absoluteUrl(`/work/${project.slug}`),
    creator: { '@id': PERSON_ID },
    keywords: project.stack.join(', '),
    ...(project.liveUrl ? { sameAs: project.liveUrl } : {}),
  };
}
