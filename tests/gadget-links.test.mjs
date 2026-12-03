import assert from 'node:assert/strict';
import test from 'node:test';
import { retainsSections, usesGadget } from '../server/gadget-links.ts';

test('moving section five to four preserves both IDs and their sources', () => {
  const sections = [1,2,3,4,5].map(id=>({id:String(id), gadgetId:'showcase-gallery',gadgetInstanceId:'slider-'+id}));
  const layout = items => [{pageId:'Home',sections:items}];
  const next = sections.slice();
  next.splice(3,0,next.pop());
  assert.equal(retainsSections(layout(sections),layout(next)),true);
  assert.equal(retainsSections(layout(sections),layout(next.slice(1))),false);
  assert.equal(retainsSections(layout(sections),layout([...next,next[0]])),false);
  const entries=[{kind:'layout',published:layout(next)}];
  assert.ok(usesGadget(entries,'display','slider-5'));
  assert.equal(usesGadget(entries,'display','other'),false);
});

test('default placements, project sources and nested saved layouts protect their gadgets',()=>{
  const layout=[{kind:'layout',published:[{sections:[{gadgetId:'action-project'},{gadgetId:'showcase-gallery'}]}]}];
  assert.ok(usesGadget(layout,'project-gadget','p',null,'p'));
  assert.ok(usesGadget(layout,'display','d',{kind:'slider',placement:'home_showcase'}));
  const block={type:'Grid',props:{items:[{type:'Posts',props:{source:'post'}}]}};
  for(const slot of ['canvas','previous','draft','live']){
    const entries=[{kind:'visual',draft:{[slot]:{content:[block]}}}];
    assert.ok(usesGadget(entries,'post-gadget','post'));
    assert.equal(usesGadget(entries,'display','post'),false);
  }
});
