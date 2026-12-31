const PAGES = [
  { path: '/', heading: /software, systems & innovation/i },
  { path: '/work', heading: /things i’ve built/i },
  { path: '/work/professional', heading: /built for companies/i },
  { path: '/work/volunteer', heading: /built as a volunteer/i },
  { path: '/work/personal', heading: /built for myself/i },
  { path: '/work/agenda-to-minutes', heading: /agenda to minutes/i },
  { path: '/work/young-agrarians-map', heading: /farm resource map/i },
  { path: '/work/gateway', heading: /gateway/i },
  { path: '/work/tempestas', heading: /tempestas/i },
  { path: '/work/nuwa', heading: /nuwa/i },
  { path: '/work/ptah', heading: /ptah/i },
  { path: '/work/access-control', heading: /access control integrations/i },
  { path: '/work/angular-migration', heading: /angularjs to angular/i },
  { path: '/work/service-messaging', heading: /messaging between products/i },
  { path: '/work/bmc-marketplace', heading: /bmc marketplace/i },
  { path: '/work/partner-marketplaces', heading: /partner marketplaces/i },
  { path: '/work/officepools', heading: /officepools/i },
  { path: '/work/vancouver-2010-event-guide', heading: /vancouver 2010/i },
  { path: '/work/t-res', heading: /t-res/i },
  { path: '/work/surgical-case-log', heading: /surgical case log/i },
  { path: '/about', heading: /a generalist, on purpose/i },
  { path: '/resume', heading: /greg underwood/i },
  { path: '/community', heading: /kaslo makerspace/i },
  { path: '/contact', heading: /send me a message/i },
];

const EMAIL_ADDRESS = /[\w.+-]+@[\w-]+\.[a-z]{2,}/i;

describe('public pages', () => {
  for (const page of PAGES) {
    it(`renders ${page.path}`, () => {
      cy.visit(page.path);
      cy.get('h1').invoke('text').should('match', page.heading);
      cy.get('link[rel="canonical"]')
        .should('have.attr', 'href')
        .and('equal', `https://underwoodstyles.ca${page.path}`);
      cy.request(page.path).its('body').should('not.match', EMAIL_ADDRESS);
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

  it('groups the work by company, with personal projects last', () => {
    cy.visit('/work');
    cy.get('main h2').then((headings) => {
      expect(headings.toArray().map((heading) => heading.innerText)).to.deep.eq(
        [
          'Sign In Solutions',
          'BMC Software and Partnerpedia',
          'Officepools',
          'Xomo Digital',
          'Resilience Software',
          'Volunteer work',
          'Personal projects',
        ],
      );
    });
  });

  it('switches from all the work to only the volunteer projects', () => {
    cy.visit('/work');
    cy.get('nav[aria-label="Projects by type"]')
      .contains('a', 'Volunteer')
      .click();

    cy.location('pathname').should('eq', '/work/volunteer');
    cy.get('nav[aria-label="Projects by type"] a[aria-current="page"]').should(
      'have.text',
      'Volunteer',
    );
    cy.get('main h3').then((headings) => {
      expect(headings.toArray().map((heading) => heading.innerText)).to.deep.eq(
        ['Agenda to Minutes', 'Young Agrarians: Farm Resource Map'],
      );
    });
  });

  it('opens a page for every project the résumé links to', () => {
    cy.visit('/resume');
    cy.get('wf-project-links a')
      .should('have.length', 10)
      .each((link) => {
        cy.request(link.prop('href')).its('status').should('eq', 200);
      });
  });

  it('answers not found for a project that is no longer published', () => {
    cy.request({ url: '/work/lvcc', failOnStatusCode: false })
      .its('status')
      .should('eq', 404);
  });

  it('shows a not-found page for unknown routes', () => {
    cy.visit('/no-such-page', { failOnStatusCode: false });
    cy.get('h1').should('contain', 'Page not found');
  });
});

describe('the contact form on a slow connection', () => {
  const TYPED_EARLY = {
    name: 'Ada Example',
    email: 'ada@example.com',
    message: 'Could you build a booking app for our hall?',
  };

  it('holds the button until Angular takes over, then sends what was typed before', () => {
    let couldSendTooEarly: boolean | undefined;
    cy.intercept('POST', '/api/contact-messages', { statusCode: 201 }).as(
      'send',
    );
    cy.visit('/contact', {
      onBeforeLoad: ({ document }) =>
        beforeDeferredScriptsRun(document, () => {
          couldSendTooEarly = !findSubmitButton(document).disabled;
          typeWithoutAngular(document, TYPED_EARLY);
        }),
    });

    cy.contains('button', 'Send message').should('be.enabled').click();

    cy.wait('@send').its('request.body').should('deep.equal', TYPED_EARLY);
    cy.then(() => expect(couldSendTooEarly).to.equal(false));
  });

  // Browsers turn "interactive" after parsing the page and before running its deferred scripts.
  function beforeDeferredScriptsRun(page: Document, action: () => void): void {
    page.addEventListener('readystatechange', () => {
      if (page.readyState === 'interactive') {
        action();
      }
    });
  }

  function findSubmitButton(page: Document): HTMLButtonElement {
    return page.querySelector('button[type="submit"]') as HTMLButtonElement;
  }

  function typeWithoutAngular(
    page: Document,
    typed: Record<string, string>,
  ): void {
    for (const [field, value] of Object.entries(typed)) {
      const input = page.querySelector(`#contact-${field}`) as HTMLInputElement;
      input.value = value;
    }
  }
});
