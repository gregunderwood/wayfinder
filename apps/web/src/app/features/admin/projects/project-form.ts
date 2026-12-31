import {
  type AbstractControl,
  type FormControl,
  type FormGroup,
  type NonNullableFormBuilder,
  type ValidationErrors,
  Validators,
} from '@angular/forms';
import {
  type AdminProject,
  type CreateProjectPayload,
  PROJECT_SLUG_PATTERN,
  PROJECT_TAGLINE_MAX_LENGTH,
  ProjectKind,
  ProjectStatus,
  RESERVED_PROJECT_SLUGS,
} from '@wayfinder/domain';

const STACK_SEPARATOR = ',';

export interface ProjectForm {
  slug: FormControl<string>;
  name: FormControl<string>;
  company: FormControl<string>;
  tagline: FormControl<string>;
  kind: FormControl<ProjectKind>;
  role: FormControl<string>;
  period: FormControl<string>;
  stack: FormControl<string>;
  bodyMarkdown: FormControl<string>;
  liveUrl: FormControl<string>;
  repoUrl: FormControl<string>;
  docsUrl: FormControl<string>;
  featured: FormControl<boolean>;
  sortOrder: FormControl<number>;
  status: FormControl<ProjectStatus>;
}

export type ProjectFormValue = ReturnType<
  FormGroup<ProjectForm>['getRawValue']
>;

function refuseReservedSlug(
  slug: AbstractControl<string>,
): ValidationErrors | null {
  const isReserved = RESERVED_PROJECT_SLUGS.includes(slug.value.trim());
  return isReserved ? { slugReserved: true } : null;
}

export function buildProjectForm(
  builder: NonNullableFormBuilder,
): FormGroup<ProjectForm> {
  return builder.group({
    slug: [
      '',
      [
        Validators.required,
        Validators.pattern(PROJECT_SLUG_PATTERN),
        refuseReservedSlug,
      ],
    ],
    name: ['', Validators.required],
    company: [''],
    tagline: [
      '',
      [Validators.required, Validators.maxLength(PROJECT_TAGLINE_MAX_LENGTH)],
    ],
    kind: [ProjectKind.Personal],
    role: ['', Validators.required],
    period: ['', Validators.required],
    stack: [''],
    bodyMarkdown: [''],
    liveUrl: [''],
    repoUrl: [''],
    docsUrl: [''],
    featured: [false],
    sortOrder: [0, [Validators.required, Validators.min(0)]],
    status: [ProjectStatus.Draft],
  });
}

export function toFormValue(project: AdminProject): ProjectFormValue {
  return {
    slug: project.slug,
    name: project.name,
    company: project.company ?? '',
    tagline: project.tagline,
    kind: project.kind,
    role: project.role,
    period: project.period,
    stack: project.stack.join(`${STACK_SEPARATOR} `),
    bodyMarkdown: project.bodyMarkdown,
    liveUrl: project.liveUrl ?? '',
    repoUrl: project.repoUrl ?? '',
    docsUrl: project.docsUrl ?? '',
    featured: project.featured,
    sortOrder: project.sortOrder,
    status: project.status,
  };
}

export function toPayload(value: ProjectFormValue): CreateProjectPayload {
  return {
    slug: value.slug.trim(),
    name: value.name.trim(),
    company: textOrNull(value.company),
    tagline: value.tagline.trim(),
    kind: value.kind,
    role: value.role.trim(),
    period: value.period.trim(),
    stack: value.stack
      .split(STACK_SEPARATOR)
      .map((technology) => technology.trim())
      .filter((technology) => technology.length > 0),
    bodyMarkdown: value.bodyMarkdown,
    liveUrl: textOrNull(value.liveUrl),
    repoUrl: textOrNull(value.repoUrl),
    docsUrl: textOrNull(value.docsUrl),
    featured: value.featured,
    sortOrder: value.sortOrder,
    status: value.status,
  };
}

function textOrNull(text: string): string | null {
  const trimmed = text.trim();
  return trimmed.length > 0 ? trimmed : null;
}
