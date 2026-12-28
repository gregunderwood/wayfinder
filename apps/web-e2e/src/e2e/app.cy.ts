const PAGES = [
  { path: '/', heading: /software, systems & innovation/i },
  { path: '/work', heading: /things i’ve built/i },
  { path: '/work/gateway', heading: /gateway/i },
  { path: '/work/lvcc', heading: /lardeau valley community centre/i },
  { path: '/about', heading: /a generalist, on purpose/i },
  { path: '/resume', heading: /greg underwood/i },
  { path: '/community', heading: /kaslo makerspace/i },
];

describe('public pages', () => {
  for (const page of PAGES) {
    it(`renders ${page.path}`, () => {
      cy.visit(page.path);
      cy.get('h1').invoke('text').should('match', page.heading);
      cy.get('link[rel="canonical"]')
        .should('have.attr', 'href')
        .and('contain', 'underwoodstyles.ca');
    });
  }

  it('navigates between pages from the header', () => {
    cy.visit('/');
    cy.get('nav[aria-label="Primary"]').contains('a', 'Work').click();
    cy.location('pathname').should('eq', '/work');
    cy.get('nav[aria-label="Primary"] a[aria-current="page"]').should(
      'contain',
      'Work',
    );
  });

  it('shows a not-found page for unknown routes', () => {
    cy.visit('/no-such-page', { failOnStatusCode: false });
    cy.get('h1').should('contain', 'Page not found');
  });
});
