import { FormBuilder } from '@angular/forms';
import {
  type AdminProject,
  ProjectKind,
  ProjectStatus,
} from '@wayfinder/domain';
import { buildProjectForm, toFormValue, toPayload } from './project-form';

const PROJECT: AdminProject = {
  id: '7d3c1f9e-8a52-4b7e-9c11-2f6a0d4e5b83',
  slug: 'tempestas',
  name: 'Tempestas',
  company: 'Example Growers',
  tagline: 'A greenhouse controller.',
  kind: ProjectKind.Personal,
  role: 'Sole developer',
  period: '2026 – present',
  stack: ['NestJS', 'MQTT', 'Raspberry Pi'],
  bodyMarkdown: 'Runs a greenhouse.',
  repoUrl: 'https://github.com/example/tempestas',
  featured: true,
  sortOrder: 2,
  status: ProjectStatus.Published,
  publishedAt: '2026-11-02T09:00:00.000Z',
  createdAt: '2026-11-01T09:00:00.000Z',
  updatedAt: '2026-11-02T09:00:00.000Z',
};

describe('the project form', () => {
  it('turns a saved project back into the same payload', () => {
    expect(toPayload(toFormValue(PROJECT))).toEqual({
      slug: 'tempestas',
      name: 'Tempestas',
      company: 'Example Growers',
      tagline: 'A greenhouse controller.',
      kind: ProjectKind.Personal,
      role: 'Sole developer',
      period: '2026 – present',
      stack: ['NestJS', 'MQTT', 'Raspberry Pi'],
      bodyMarkdown: 'Runs a greenhouse.',
      liveUrl: null,
      repoUrl: 'https://github.com/example/tempestas',
      docsUrl: null,
      featured: true,
      sortOrder: 2,
      status: ProjectStatus.Published,
    });
  });

  it('removes a company or link that was cleared, and tidies the stack and text', () => {
    const payload = toPayload({
      ...toFormValue(PROJECT),
      name: '  Tempestas  ',
      company: ' ',
      repoUrl: '   ',
      stack: ' NestJS ,, MQTT , ',
    });

    expect(payload.name).toBe('Tempestas');
    expect(payload.company).toBeNull();
    expect(payload.repoUrl).toBeNull();
    expect(payload.stack).toEqual(['NestJS', 'MQTT']);
  });

  it.each([
    ['volunteer', true],
    ['volunteer-map', false],
  ])('for the slug %s, says it is reserved: %s', (slug, isReserved) => {
    const { slug: slugControl } = buildProjectForm(
      new FormBuilder().nonNullable,
    ).controls;
    slugControl.setValue(slug);

    expect(slugControl.hasError('slugReserved')).toBe(isReserved);
  });
});
