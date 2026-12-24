import test from 'node:test';
import assert from 'node:assert/strict';
import { DriveFiles, revisionOf } from '../app/js/ui/drive.js';
import { fakeDrive } from './fakedrive.mjs';
import { garden } from './helpers.mjs';

test('two people on one Drive file: nothing is overwritten', async () => {
  const D = fakeDrive(), as = (who) => new DriveFiles({ fetch: D.fetchAs(who), token: async () => who }), anna = as('Anna'), bo = as('Bo'), p = garden({ name: 'Tuin “één”' });
  const { id } = await anna.create('Tuin.json', p), a = await anna.read(id), b = await bo.read(id);
  assert.deepEqual(a.project, JSON.parse(JSON.stringify(p)));
  assert.equal((await bo.write(id, { ...p, name: 'Bo' }, revisionOf(b.meta))).conflict, false);
  const refused = await anna.write(id, { ...p, name: 'Anna' }, revisionOf(a.meta));
  assert.equal(refused.conflict, true); assert.equal(refused.meta.lastModifyingUser.displayName, 'Bo');
  assert.equal((await anna.read(id)).project.name, 'Bo');
  assert.equal((await anna.write(id, { ...p, name: 'Anna' }, revisionOf(refused.meta))).conflict, false);
  await assert.rejects(anna.read('nothing'), { status: 404 });
});
