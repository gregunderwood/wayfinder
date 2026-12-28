export const COMMUNITY_MEETING = {
  date: '2027-01-12',
  startTime: '19:00',
  timeZone: 'America/Vancouver',
  name: 'Kaslo Makerspace community meeting',
  heading: 'Come help shape the makerspace',
  when: 'Tuesday, January 12, 2027, at 7:00 PM',
  venue: 'Heritage Hall at St Andrew’s',
  town: 'Kaslo',
  region: 'BC',
  country: 'CA',
  invitation:
    'Hear what it could be, and tell us what you’d make, teach or lend. Everyone is welcome.',
  poster: {
    path: '/images/kaslo-makerspace-meeting-2027-01-12.webp',
    width: 1055,
    height: 1491,
    alt: 'Poster for the Kaslo Makerspace community meeting: Tuesday, January 12, 2027, 7:00 PM, Heritage Hall at St Andrew’s. Come help shape the makerspace.',
  },
} as const;

export const MEETING_STARTS_AT = `${COMMUNITY_MEETING.date}T${COMMUNITY_MEETING.startTime}`;

export const COMMUNITY_PAGE = {
  title: 'Community',
  description:
    'Kaslo Makerspace: a shared workshop for Kaslo, just getting started. What it could be, where it’s at, and how to take part.',
  hero: {
    heading: 'Kaslo Makerspace',
    lead: 'A shared workshop for Kaslo, just getting started',
    introduction:
      'Good ideas often stop at the kitchen table: no part, no tool, or no one to ask. A makerspace is a place to take them. Think of a library, but for tools, with people around who can show you how to use them. Beginners are welcome.',
  },
  possibilities: {
    heading: 'What it could be',
    items: [
      {
        heading: 'Shared tools',
        text: '3D printers, electronics and computers to start with, and bigger machines in time. Sharing keeps the cost down.',
      },
      {
        heading: 'Shared skills',
        text: 'Someone knows wiring, someone knows wood, someone knows code. You learn by working beside them.',
      },
      {
        heading: 'Software too',
        text: 'Building an app or a website is making, just like printing a part. Bring the problem, and get help building the answer.',
      },
    ],
  },
  status: {
    heading: 'Where it’s at',
    text: 'This is the first version of the idea. There is no space to visit yet, and how it will be organized is still open. The plan is to start with a clean, quiet shop for 3D printing, electronics and software, and add a bigger shop for wood, metal and CNC later.',
  },
  invitation: {
    heading: 'What would you make?',
    text: 'Tell me what you’d use it for, what you could teach, or what tools or space could help.',
    action: 'Get in touch',
  },
  talks: {
    heading: 'Talks and tech help',
    text: 'I give talks about making and technology, and I help local people and groups with theirs. If your group would like a talk or a hand, get in touch.',
  },
} as const;

export const COMMUNITY_POINTER = {
  statement: 'I’m helping start a makerspace in Kaslo.',
  linkTextBeforeMeeting: 'Come to the community meeting on January 12.',
  linkTextAfterMeeting: 'See what it could be.',
} as const;
