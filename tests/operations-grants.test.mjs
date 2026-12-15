import test from 'node:test';
import assert from 'node:assert/strict';
import {operationsPending} from '../src/operations-model.js';
import {renderOperationsOverview} from '../src/operations-ui.js';

test('79, 90: the retained extension dashboard excludes shelved grants only from reminders and their coverage', () => {
  const now = Date.now();
  const shops = [{}, {shelved:true}, {ignored:true}].map((flags,i) => ({
    ...flags, key:String(i), name:'模拟 ' + i, sellerId:String(i), region:'TH',
    snapshot:{
      violations:{complete:i===0, observedAt:now, records:[{record_id:String(i), can_appeal:true, appeal_deadline:now+86400000}]},
      reviews:{complete:i===0, observedAt:now, records:[{review_id:String(i), is_replied:false, review_time:now-1000}]}
    }
  }));
  const overview = renderOperationsOverview({shops});
  assert.match(overview, /3 家已绑定/);
  assert.equal(overview.match(/覆盖 1 家/g)?.length, 2);
  for (const type of ['violations','reviews']) {
    assert.deepEqual(operationsPending(shops,type,now).map(r => r.shop.key), ['0']);
    assert.match(renderOperationsOverview({shops}, {type,shop:'1'}), /data-ops-store="1"/);
    assert.doesNotMatch(renderOperationsOverview({shops}, {type,pending:true}), /data-ops-store="1"/);
  }
});
