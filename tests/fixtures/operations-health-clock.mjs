import {readFileSync,existsSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';

const file=new URL('../../../tk-aurora-3.3.2-audit/recovered/project/background/shopHealth__background__TBfBl.js',import.meta.url);
export const healthReference={skip:existsSync(file)?false:'未配置极光 v3.3.2 本地健康模块'};

// Evaluate only the original health module. Stop exactly where it reserves a
// read so no merchant data is needed and no calls can reach a browser or server.
export function originalHealthClock(state,alarms) {
  const noop=()=>{};
  const factory=runInNewContext(readFileSync(file,'utf8'),{
    _0x503239:noop,_0x3814db:noop,a0_0x3997:noop,chrome:{alarms},
    Date:class extends Date {static now(){return state.time;}}
  },{timeout:1000,contextCodeGeneration:{strings:false,wasm:false}});
  const cache=new Map();
  const stop=new Error('fixture reached first read');
  const owner=state.account.username;
  const authInfo={user_id:owner,seller_ids:[state.shop.bindingKey]};
  let lookups=0;
  const deps={
    '@parcel/transformer-js/src/esmodule-helpers.js':{
      defineInteropFlag:noop,export(obj,key,get){Object.defineProperty(obj,key,{get});}
    },
    '~common/brandConnection':{tenantStorageKey:key=>key},
    '~common/methods':{deriveSellerRegion:()=>state.shop.region},
    '~common/constant':{JG_SELLER_INFO_KEY:'fixture-shop'},
    '~common/utils':{
      async storageLocalGet(name){
        assert.equal(name,'fixture-shop');
        return {seller_id:state.shop.bindingKey,seller:{seller_id:state.shop.sellerId,shop_region:state.shop.region}};
      },
      storageLocal:{
        get:async key=>structuredClone(cache.get(key)),
        async set(key,val) {
          cache.set(key,structuredClone(val));
          if(key.startsWith('jg-shop-health-sync-state:'))throw stop;
        }
      }
    },
    '~api':{
      async getTkPluginSettings() {
        lookups++;
        if(state.settingsError)throw new Error('setting unavailable');
        return {data:{shop_health_enabled:state.enabled}};
      }
    }
  };
  const ref={};
  factory(name=>deps[name]??{}, {},ref);
  return {
    register:ref.registerShopHealthSyncAlarm,
    periods:[ref.SHOP_HEALTH_ENABLED_RECHECK_MS,ref.SHOP_HEALTH_DISABLED_RECHECK_MS,ref.SHOP_HEALTH_SYNC_INTERVAL_MS],
    lookups:()=>lookups,
    checkedAt:()=>cache.get('jg-shop-health-enabled:'+owner+':checked_at'),
    async probe(force=false){
      const result=await ref.collectCurrentShopViolations({authInfo,force});
      if(result.skipped_reason==='feature_disabled')return 'disabled';
      if(result.skipped_reason==='rate_limited')return 'interval';
      // This build reports a storage exception as a skipped result.
      assert.equal(result.skipped_reason,stop.message);
      const key=[owner,state.shop.bindingKey,state.shop.sellerId,state.shop.region].join(':');
      return cache.get('jg-shop-health-sync-state:'+key).nextSyncAt;
    }
  };
}
