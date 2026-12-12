import assert from 'node:assert/strict';
import test from 'node:test';
import { PROJECTS, WORKSPACE_PROJECTS } from '../src/product/projectCatalog.js';
import { createProjectProfile, PROJECT_PROFILE_SCHEMA_VERSION } from '../src/project/ProjectProfile.js';

test('profiles preserve safe defaults without replacing unrelated properties', () => {
  const profile = createProjectProfile({
    topology: { kind: 'high-rise' },
    overview: { configured: true },
  });
  assert.equal(profile.schemaVersion, PROJECT_PROFILE_SCHEMA_VERSION);
  assert.equal(profile.topology.kind, 'high-rise');
  assert.deepEqual(profile.topology.hierarchy, []);
  assert.equal(profile.overview.configured, true);
  assert.deepEqual(profile.overview.groups, []);
  assert.equal(profile.legacyStorage, false);
});

test('project catalog keeps unique route IDs and workspace profiles', () => {
  assert.deepEqual(WORKSPACE_PROJECTS.map(({ id }) => id), ['vinhomes-saigon-park', 'vinhomes-green-paradise']);
  assert.ok(PROJECTS.length > WORKSPACE_PROJECTS.length);
  for (const project of PROJECTS.filter(({ previewOnly }) => previewOnly)) {
    assert.equal(project.status, 'Project preview');
    assert.equal(project.profile.legacyStorage, false);
    assert.equal(project.profile.inventoryWorkspace, undefined);
    assert.equal(project.profile.overview.configured, false);
  }
  const names = new Set(PROJECTS.map(({ name }) => name.trim().toLowerCase()));
  assert.equal(names.size, PROJECTS.length);
  const ids = PROJECTS.map((project) => project.id);
  assert.equal(new Set(ids).size, ids.length, 'project IDs must be unique');
  assert.ok(ids.includes('vinhomes-saigon-park'));
  for (const project of PROJECTS) {
    assert.match(project.id, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    assert.ok(project.name?.trim(), `Missing name: ${project.id}`);
    assert.equal(project.profile.schemaVersion, PROJECT_PROFILE_SCHEMA_VERSION);
    assert.ok(Array.isArray(project.profile.topology.hierarchy));
    assert.ok(project.landing && typeof project.landing === 'object');
  }
});
