import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {Readable} from 'node:stream';
import {PGlite} from '@electric-sql/pglite';
import {createOperationsService} from './server.mjs';

export const extension = {origin:'chrome-extension://' + 'a'.repeat(32)};

export async function fixture(t, {fixtureMode = true, prepare,now,origin='https://operations.invalid',publishSamples=false,adsSamples=false,penaltySamples,selectionSamples=false,selectionEmbed=false,csvSample,sampleSheetKeys,ownerData,referenceRates} = {}) {
  const db = new PGlite();
  t.after(() => db.close());
  if (prepare) await prepare(db);
  const account = {username:'local-fixture', password:randomUUID()};
  let clock = Date.UTC(2026, 11, 15);
  const options = {db, webOrigin:origin, fixtureMode, publishSamples,adsSamples,penaltySamples,selectionSamples,selectionEmbed,csvSample,sampleSheetKeys,ownerData,referenceRates, now:now??(()=>clock)};
  let server = await createOperationsService({...options, ...account});

  // Call the request listener directly. No network, browser profiles or disk database.
  async function request(route, headers, input, expected = 200) {
    const req = Readable.from(input === undefined ? [] : [Buffer.from(JSON.stringify(input))]);
    Object.assign(req, {url:'/api/v1/' + route, method:input === undefined ? 'GET' : 'POST', headers});
    let status, cookie;
    const body = await new Promise(resolve => server.emit('request', req, {
      writeHead(code, values) {
        status = code;
        cookie = new Headers(values).get('set-cookie');
      },
      end:resolve
    }));
    if (Array.isArray(expected)) assert.ok(expected.includes(status), route + ' unexpected HTTP ' + status);
    else assert.equal(status, expected, route + ' HTTP status');
    if (route !== 'login' && route !== 'logout') assert.equal(cookie, null);
    return {data:Buffer.isBuffer(body)&&route.startsWith('export/')?body:JSON.parse(body), cookie, status};
  }

  async function website() {
    const {data, cookie} = await request('login', {origin}, account);
    assert.deepEqual(data, {ok:true});
    assert.match(cookie, /(?:^|; )Max-Age=86400(?:;|$)/);
    return {origin, cookie:cookie.split(';')[0]};
  }
  async function device(browserId = randomUUID(), handoff) {
    const {data} = handoff
      ? await request('device/handoff', extension, {browserId, handoff})
      : await request('device/login', extension, {...account, browserId});
    assert.equal(data.username, account.username);
    assert.ok(data.credential);
    return {authorization:'Bearer ' + data.credential};
  }
  async function issue(web) {
    const {data} = await request('handoff', web, {});
    assert.ok(data.handoff);
    return data.handoff;
  }
  return {
    db, request, website, device, issue,
    // Isolated browser tests pass Playwright-intercepted requests to the
    // same service instance without binding a port or using a real account.
    dispatch(req,res) { server.emit('request',req,res); },
    advance(ms) { clock += ms; },
    async restart() {
      // Recreate the application using the same database, without provisioning the account again.
      server = await createOperationsService({...options, requireOwner:true});
    }
  };
}
