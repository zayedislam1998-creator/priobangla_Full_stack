import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

test('public routes resolve project slugs, article slugs, and standard pages bidirectionally', () => {
  const script = `
    import assert from 'node:assert/strict';
    import { pageToPath, pathToRoute } from './lib/routes.ts';
    import { Page } from './types.ts';
    assert.deepEqual(pathToRoute('/'), { page: Page.HOME, projectSlug: null, articleSlug: null });
    assert.deepEqual(pathToRoute('/projects'), { page: Page.PROJECTS, projectSlug: null, articleSlug: null });
    assert.deepEqual(pathToRoute('/projects/street-festival-2027'), { page: Page.PROJECTS, projectSlug: 'street-festival-2027', articleSlug: null });
    assert.deepEqual(pathToRoute('/projects/medical-support'), { page: Page.MEDICAL_SUPPORT, projectSlug: null, articleSlug: null });
    assert.deepEqual(pathToRoute('/articles/cultural-night-recap'), { page: Page.ARTICLE, projectSlug: null, articleSlug: 'cultural-night-recap' });
    assert.equal(pageToPath(Page.PROJECTS, { projectSlug: 'imld-2027' }), '/projects/imld-2027');
    assert.equal(pageToPath(Page.ARTICLE, { articleSlug: 'hello-world' }), '/articles/hello-world');
    assert.equal(pageToPath(Page.EVENTS), '/events');
    assert.equal(pageToPath(Page.DASHBOARD), '/dashboard');
  `;
  execFileSync(process.execPath, ['--experimental-transform-types', '--input-type=module', '-e', script], {
    cwd: new URL('..', import.meta.url),
    stdio: 'inherit',
  });
});

test('projects generate human-readable slugs and open full project pages instead of photo-only dialogs', async () => {
  const serverProjects = await readFile(new URL('../server/local-projects.ts', import.meta.url), 'utf8');
  const projectsPage = await readFile(new URL('../components/ProjectsPage.tsx', import.meta.url), 'utf8');
  const postGrid = await readFile(new URL('../components/post/PostGridGadget.tsx', import.meta.url), 'utf8');
  const layout = await readFile(new URL('../components/Layout.tsx', import.meta.url), 'utf8');
  const app = await readFile(new URL('../App.tsx', import.meta.url), 'utf8');

  assert.match(serverProjects, /function slugifyProject/);
  assert.match(serverProjects, /uniqueProjectSlug/);
  assert.doesNotMatch(projectsPage, /<dialog\b/);
  assert.match(projectsPage, /ProjectDetailPage/);
  assert.match(projectsPage, /Project Overview/);
  assert.match(postGrid, /onNavigatePath\('\/articles\/'/);
  assert.match(layout, /handleSearchSubmit/);
  assert.match(app, /pathToRoute/);
});
