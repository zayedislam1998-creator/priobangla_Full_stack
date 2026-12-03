import assert from 'node:assert/strict';
import test from 'node:test';
import { inspectCanvas, emptyStudio, validLink } from '../domain/visual.ts';

test('visual blocks validate nested fields and reject ambiguous original content', () => {
  const page = emptyStudio().draft;
  const grid = {
    type: 'Grid',
    props: {
      id: 'grid',
      theme: 'forest',
      padding: '16',
      gap: '16',
      radius: '12',
      border: 'none',
      motion: 'none',
      columns: '3',
      mobile: '1',
      items: [],
    },
  };
  page.content.push(grid);
  assert.deepEqual(inspectCanvas(page, true), []);
  grid.props.items.push(page.content[0]);
  assert.throws(() => inspectCanvas(page));
  grid.props.items = [{ type: 'Original', props: { id: 'different' } }];
  assert.throws(() => inspectCanvas(page));
  grid.props.items = [{ type: 'Image', props: { id: 'img', mediaId: '', alt: '' } }];
  assert.doesNotThrow(() => inspectCanvas(page));
  assert.throws(() => inspectCanvas(page, true));
  grid.props.items[0].props.mediaId = '12345678-1234-1234-1234-123456789abc';
  grid.props.items[0].props.alt = 'Artwork';
  assert.deepEqual(inspectCanvas(page, true), [grid.props.items[0].props.mediaId]);
  grid.props.extra = 'unsupported';
  assert.throws(() => inspectCanvas(page));
});
test('visual links accept local pages and HTTPS destinations', () => {
  for (const link of ['/events', 'https://example.org/apply']) assert.equal(validLink(link), true);
  for (const link of ['//example.org', 'javascript:void(0)', 'http://example.org', '/\\example.org'])
    assert.equal(validLink(link), false);
});
