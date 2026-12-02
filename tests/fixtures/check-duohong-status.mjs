import assert from 'node:assert/strict';

export async function checkNativeOrderStatus(native, rpc) {
  const initial = await rpc('read');
  assert.ok(initial.ok, initial.error);
  assert.deepEqual(initial.data.orders[0].notes, [
    {kind: 'flag', text: '待买家回复'},
    {kind: 'buyer', text: 'La personalización sería: S.Y'}
  ]);
  assert.doesNotMatch(JSON.stringify(initial.data), /PRIVATE-FIXTURE-/);

  await native.evaluate(() => {
    const tbody = document.querySelector('#fixture-order');
    const [header, lines] = Array.from(tbody.rows, row => row.cloneNode(true));
    const id = Array.from(header.cells[0].childNodes).find(node => node.nodeType === Node.TEXT_NODE && node.data.trim());
    id.data = ' 987654321098765499';
    header.cells[header.cells.length - 1].innerHTML = '<div>PRIVATE-FIXTURE-NEIGHBOUR</div><p><i class="fa fa-flag">&#xf024;</i> 字母“KL”</p>';
    header.dataset.testNeighbour = lines.dataset.testNeighbour = 'yes';
    tbody.append(header, lines);
  });
  try {
    const neighbours = await rpc('read');
    assert.ok(neighbours.ok, neighbours.error);
    assert.deepEqual(neighbours.data.orders.map(order => order.notes), [
      initial.data.orders[0].notes, [{kind: 'flag', text: '字母“KL”'}]
    ]);
    assert.doesNotMatch(JSON.stringify(neighbours), /PRIVATE-FIXTURE-/);
  } finally {
    await native.evaluate(() => document.querySelectorAll('[data-test-neighbour]').forEach(node => node.remove()));
  }

  await native.evaluate(() => document.querySelector('[data-status="推送失败"]').setAttribute('aria-disabled', 'true'));
  const statusRead = await rpc('read');
  assert.ok(statusRead.ok, statusRead.error);
  assert.ok(statusRead.data.statusOptions.includes('售后完成') && statusRead.data.statusOptions.includes('待确认'));
  assert.ok(!statusRead.data.statusOptions.includes('推送失败'));
  const invalid = await rpc('status', {status: '推送失败', connection: statusRead.data.connection});
  assert.equal(invalid.code, 'DUOHONG_STATUS');
  assert.equal(await native.evaluate(() => window.fixtureStatusClicks), 0);
  await native.evaluate(() => document.querySelector('[data-status="推送失败"]').removeAttribute('aria-disabled'));

  const fresh = await rpc('read');
  const changed = await rpc('status', {status: '待确认', connection: fresh.data.connection});
  assert.ok(changed.ok, changed.error);
  assert.notEqual(changed.data.connection.scope, fresh.data.connection.scope);
  assert.equal(changed.data.status, '待确认');
  assert.equal(changed.data.orders[0].id, '987654321098765432');
  assert.deepEqual(changed.data.orders[0].notes, [{kind: 'flag', text: '定制款，待联系买家'}]);
  const stale = await rpc('status', {status: '全部', connection: fresh.data.connection});
  assert.equal(stale.code, 'DUOHONG_SCOPE');
  const empty = await rpc('status', {status: '售后完成', connection: changed.data.connection});
  assert.ok(empty.ok, empty.error);
  assert.equal(empty.data.status, '售后完成');
  assert.equal(empty.data.page, null);
  assert.equal(empty.data.total, 0);
  const restored = await rpc('status', {status: '待审核', connection: empty.data.connection});
  assert.ok(restored.ok, restored.error);
  assert.equal(restored.data.orders[0].id, initial.data.orders[0].id);
  assert.equal(await native.evaluate(() => window.fixtureStatusClicks), 3);
}
