import {
  type AdminProfile,
  type AdminProject,
  ProjectKind,
  ProjectStatus,
} from '@wayfinder/domain';

const ADMIN: AdminProfile = {
  id: '7d3c1f9e-8a52-4b7e-9c11-2f6a0d4e5b83',
  email: 'owner@example.com',
  lastLoginAt: null,
};

const PROJECT: AdminProject = {
  id: '7d3c1f9e-8a52-4b7e-9c11-2f6a0d4e5b83',
  slug: 'booking-desk',
  name: 'Booking Desk',
  company: 'Example Halls',
  tagline: 'Bookings for a village hall.',
  kind: ProjectKind.Employment,
  role: 'Lead developer',
  period: '2024 – 2025',
  stack: ['Angular', 'NestJS'],
  bodyMarkdown: 'Volunteers take bookings from a phone.',
  featured: false,
  sortOrder: 10,
  status: ProjectStatus.Published,
  publishedAt: '2026-11-02T09:00:00.000Z',
  createdAt: '2026-11-01T09:00:00.000Z',
  updatedAt: '2026-11-02T09:00:00.000Z',
};

const VIEWPORTS = [
  { name: 'desktop', width: 1280, height: 900 },
  { name: 'phone', width: 390, height: 844 },
];

describe('a project’s company in the admin, stubbed', () => {
  for (const { name, width, height } of VIEWPORTS) {
    it(`shows it, and clears it, at ${name} width`, () => {
      cy.viewport(width, height);
      cy.intercept('GET', '/api/auth/me', ADMIN);
      cy.intercept('GET', `/api/admin/projects/${PROJECT.id}`, PROJECT);
      cy.intercept('PATCH', `/api/admin/projects/${PROJECT.id}`, {
        ...PROJECT,
        company: undefined,
      }).as('save');
      cy.visit(`/admin/projects/${PROJECT.id}`);

      cy.get('[formControlName="company"]').should(
        'have.value',
        'Example Halls',
      );
      cy.screenshot(`admin-project-company-${name}`, {
        capture: 'fullPage',
        overwrite: true,
      });

      cy.get('[formControlName="company"]').clear();
      cy.contains('button', 'Save').click();
      cy.wait('@save').its('request.body').should('include', { company: null });
    });
  }
});
