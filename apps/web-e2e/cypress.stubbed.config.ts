import { defineConfig } from 'cypress';

// Admin pages in states the real app cannot be asked for, with the API's answers stubbed and every person invented.
export default defineConfig({
  e2e: {
    baseUrl: 'http://localhost:4000',
    specPattern: 'src/stubbed/**/*.cy.ts',
    supportFile: 'src/support/e2e.ts',
    fixturesFolder: 'src/fixtures',
    screenshotsFolder: '../../dist/cypress/web-e2e/stubbed/screenshots',
    video: false,
  },
});
