import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {contentHash} from '../src/local/canonical.ts';

test('Go context fixture uses the legacy canonical digest', () => {
  const fixture = JSON.parse(readFileSync(new URL('../../../api/compat/execution-context.json', import.meta.url), 'utf8'));
  const aliases = [...fixture.content.repository.aliases];
  fixture.content.repository.aliases = aliases.reverse().sort();
  assert.equal(contentHash(fixture.content), fixture.sha256);
});
