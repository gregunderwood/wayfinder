import type { AdminProfile, ContactMessage } from '@wayfinder/domain';

const ADMIN: AdminProfile = {
  id: '7d3c1f9e-8a52-4b7e-9c11-2f6a0d4e5b83',
  email: 'owner@example.com',
  lastLoginAt: null,
};

const MESSAGES: ContactMessage[] = [
  {
    id: '0b7c1d52-3f0e-4a86-9d0b-5a2f6c1e7a01',
    isReadable: true,
    name: 'Ada Example',
    email: 'ada@example.com',
    phone: '555 0100',
    message:
      'Our hall takes bookings on paper, and we lose some.\n\nCould you build something simple the volunteers could use from a phone?',
    receivedAt: '2026-11-03T17:20:00.000Z',
    isRead: false,
    isArchived: false,
  },
  {
    id: '0b7c1d52-3f0e-4a86-9d0b-5a2f6c1e7a02',
    isReadable: true,
    name: 'Grace Sample',
    email: 'grace@example.com',
    message: 'Are you open to a three-month contract starting in the spring?',
    receivedAt: '2026-11-02T21:05:00.000Z',
    isRead: true,
    isArchived: false,
  },
  {
    id: '0b7c1d52-3f0e-4a86-9d0b-5a2f6c1e7a03',
    isReadable: true,
    name: 'Alan Specimen',
    email: 'alan@example.com',
    message: 'Thank you, the new site is working well.',
    receivedAt: '2026-10-28T15:42:00.000Z',
    isRead: true,
    isArchived: true,
  },
];

const VIEWPORTS = [
  { name: 'desktop', width: 1280, height: 900 },
  { name: 'phone', width: 390, height: 844 },
];

const UNREADABLE_MESSAGE: ContactMessage = {
  id: '0b7c1d52-3f0e-4a86-9d0b-5a2f6c1e7a04',
  isReadable: false,
  receivedAt: '2026-11-04T08:10:00.000Z',
  isRead: false,
  isArchived: false,
};

describe('the admin’s messages, stubbed', () => {
  for (const { name, width, height } of VIEWPORTS) {
    it(`marks the unread one and keeps the archive apart at ${name} width`, () => {
      cy.viewport(width, height);
      cy.intercept('GET', '/api/auth/me', ADMIN);
      cy.intercept('GET', '/api/admin/contact-messages', MESSAGES);
      cy.visit('/admin/messages');

      cy.get('[aria-labelledby="inbox"] article').should('have.length', 2);
      cy.contains('article', 'Ada Example').should('contain', 'Unread');
      cy.contains('article', 'Grace Sample').should('not.contain', 'Unread');
      cy.get('[aria-labelledby="archived"]').should('contain', 'Alan Specimen');
      cy.screenshot(`admin-messages-${name}`, {
        capture: 'fullPage',
        overwrite: true,
      });
    });

    it(`lists one it cannot decrypt beside the rest at ${name} width`, () => {
      cy.viewport(width, height);
      cy.intercept('GET', '/api/auth/me', ADMIN);
      cy.intercept('GET', '/api/admin/contact-messages', [
        UNREADABLE_MESSAGE,
        ...MESSAGES,
      ]);
      cy.visit('/admin/messages');

      cy.get('[aria-labelledby="inbox"] article').should('have.length', 3);
      cy.contains('article', 'Unreadable message').should(
        'contain',
        'cannot be decrypted',
      );
      cy.screenshot(`admin-messages-unreadable-${name}`, {
        capture: 'fullPage',
        overwrite: true,
      });
    });
  }
});
