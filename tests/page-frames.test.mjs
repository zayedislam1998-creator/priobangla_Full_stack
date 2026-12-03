import test from 'node:test';
import assert from 'node:assert/strict';
import { pageFrames } from '../services/pageFrames.ts';

test('one page frame per resolved gallery, with managed layout priority and independent instances', () => {
  const display = { id:'one', status:'active', kind:'slider', placement:'home_showcase' };
  const displays = [display, {...display, id:'two', placement:'unassigned'}];
  const base = { id:'base', visible:true, order:1, componentName:'HomeSmartGallery' };
  const managed = {...base, id:'custom', builderManaged:true, order:3};
  const other = {...managed, id:'other', gadgetInstanceId:'two', order:2};
  const pinned = {...managed, gadgetInstanceId:'one'};
  assert.deepEqual(pageFrames([base,managed], displays, []), [managed]);
  assert.deepEqual(pageFrames([base,other,pinned], displays, []), [other,pinned]);
  assert.deepEqual(pageFrames([{...managed, visible:false},base], displays, []), [base]);
  assert.deepEqual(pageFrames([{...managed, builderDraft:true},other], [display], []), []);
});
test('project and post defaults share a frame with the same explicitly selected instance', () => {
  for (const [componentName,id] of [['HomeActionProject','p1'],['HomePostGrid','post-grid-default']]) {
    const section = {componentName,visible:true,order:1};
    assert.deepEqual(pageFrames([section,{...section,gadgetInstanceId:id}],[],[{id}]),[section]);
  }
});
