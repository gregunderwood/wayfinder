export interface ProjectLink {
  slug: string;
  label: string;
}

export interface Highlight {
  text: string;
  projects?: ProjectLink[];
}

export interface Role {
  company: string;
  /** Former names or acquirers, shown after the company. */
  companyNote?: string;
  title: string;
  location: string;
  period: string;
  summary: string;
  highlights: Highlight[];
}

export interface EarlierRole {
  company: string;
  period: string;
  line: string;
  projects?: ProjectLink[];
}

export interface Education {
  school: string;
  credential?: string;
  period: string;
}

export const ROLES: Role[] = [
  {
    company: 'Sign In Solutions',
    companyNote: 'formerly Traction Guest',
    title: 'Senior Full-Stack Software Engineer',
    location: 'Burnaby, BC · Remote',
    period: 'Feb 2019 – 2026',
    summary:
      'Lead developer on an enterprise visitor-management platform, owning features from architecture and proof of concept through CI, testing and living documentation. Joined when it was Traction Guest, building one enterprise product. After the 2021 acquisition, the work became connecting a family of products.',
    highlights: [
      {
        text: 'Senior engineer on the team that put several building access systems behind one service that all the company’s products could use; added C•CURE with AI tools, then worked on a pipeline to automate new vendors.',
        projects: [{ slug: 'access-control', label: 'Access control' }],
      },
      {
        text: 'Started and led the AngularJS to Angular migration of a live admin application with over a dozen parts, about 90% complete when I left.',
        projects: [{ slug: 'angular-migration', label: 'Angular migration' }],
      },
      {
        text: 'Built the receiving side of the event messaging (AWS SNS and SQS) that first linked two products and is now used by many more.',
        projects: [{ slug: 'service-messaging', label: 'Product messaging' }],
      },
      {
        text: 'One of two primary developers of the single sign-on portal for the product suite.',
        projects: [{ slug: 'gateway', label: 'Sign-on portal' }],
      },
      {
        text: 'Drove AI adoption across the organization: wiring AI into products, documentation and developer environments.',
      },
      {
        text: 'Architected the embedded Sisense analytics integration: a Ruby API client, JWT single sign-on, and a multi-tenant microservice so many instances shared one reporting server.',
      },
      {
        text: 'Built the Angular front end for “Sparks” workflow triggers, including an architecture for deeply nested dynamic forms.',
      },
      {
        text: 'Became the authentication subject-matter expert: OAuth 2.0, shared sessions across AngularJS and Angular, and per-domain SAML.',
      },
    ],
  },
  {
    company: 'BMC Software',
    companyNote: 'acquired Partnerpedia',
    title: 'Staff Product Developer',
    location: 'Vancouver, BC',
    period: 'Jan 2013 – Feb 2019',
    summary:
      'Joined Partnerpedia as an intermediate developer six months before the BMC acquisition and grew into the lead developer for every Marketplace product.',
    highlights: [
      {
        text: 'Led two to three developers in rebuilding the BMC Marketplace on a maintenance budget.',
        projects: [{ slug: 'bmc-marketplace', label: 'BMC Marketplace' }],
      },
      {
        text: 'Kept four marketplaces from one codebase running for VMware, Cisco, Avaya and Citrix.',
        projects: [
          { slug: 'partner-marketplaces', label: 'Partner marketplaces' },
        ],
      },
    ],
  },
  {
    company: 'Spruik',
    title: 'Lead Software Developer (contract)',
    location: 'Vancouver, BC',
    period: 'Mar 2012 – Dec 2012',
    summary:
      'Built the proof of concept for a referral-sharing app with micropayments, from start to demo in five months.',
    highlights: [
      {
        text: 'Rails API with a mobile-first Backbone.js front end on Foundation, built heavily on the Google Maps APIs.',
      },
    ],
  },
];

export const EARLIER_ROLES: EarlierRole[] = [
  {
    company: 'Officepools',
    period: '2010 – 2011',
    line: 'Live stats and peak-season performance for a busy hockey-pool site.',
    projects: [{ slug: 'officepools', label: 'Officepools' }],
  },
  {
    company: 'Xomo Digital',
    period: '2009 – 2010',
    line: 'The BlackBerry version of the official Vancouver 2010 Olympic guide.',
    projects: [
      { slug: 'vancouver-2010-event-guide', label: 'Olympic event guide' },
    ],
  },
  {
    company: 'Blast Radius',
    period: '2009',
    line: 'Back end for the Starbucks VIA launch site in .NET MVC, against a four-week deadline.',
  },
  {
    company: 'Consensus Medical Systems',
    period: '2009',
    line: 'Started the web rewrite of a vascular-study system with NHibernate and Silverlight.',
  },
  {
    company: 'Resilience Software',
    period: '2005 – 2009',
    line: 'Medical activity tracking on the web, Palm, Pocket PC and BlackBerry.',
    projects: [
      { slug: 't-res', label: 'T-Res' },
      { slug: 'surgical-case-log', label: 'Surgical case log' },
    ],
  },
];

export const EDUCATION: Education[] = [
  {
    school: 'British Columbia Institute of Technology',
    credential: 'Diploma, Computer Systems Technology — Client/Server Systems',
    period: '2004 – 2006',
  },
  {
    school: 'University College of the Cariboo',
    period: '2001 – 2004',
  },
];
