import test from "node:test";
import assert from "node:assert/strict";
import { createMarketDataService } from "./market-data.js";
import { formatBadgePrice, getFavoriteAsset, favoriteQuoteIsFresh, favoriteQuoteTitle, createFavoriteBadge,
  FAVORITE_DEFAULTS, FAVORITE_REFRESH_ALARM, FAVORITE_EXPIRY_ALARM, FAVORITE_QUOTE_KEY, FAVORITE_MAX_AGE_MS } from "./favorite-badge.js";

const flush = () => new Promise(resolve => setImmediate(resolve));
const deferred = () => { let resolve, reject; const promise = new Promise((a,b) => { resolve=a; reject=b; }); return {promise,resolve,reject}; };

function harness(overrides = {}) {
  let clock = Date.parse("2026-10-17T10:00:00Z"), order = clock;
  const values = { sync: { ...structuredClone(FAVORITE_DEFAULTS), favoriteCoinId: "bitcoin", ...overrides }, session: {} };
  const records = { text: "old", title: "old", calls: [], loads: [], alarms: new Map() };
  const failure = { read: false, session: false, expiry: false, network: false };
  let provider;
  const runtime = {};
  const area = name => ({
    get(keys, callback) {
      if (failure.read && name === "sync") { runtime.lastError = {message:"blocked"}; callback(); delete runtime.lastError; return; }
      const result = typeof keys === "string" ? { [keys]: values[name][keys] } : { ...keys, ...values[name] };
      queueMicrotask(() => callback(structuredClone(result)));
    },
    set(next, callback) {
      if (failure.session && name === "session") { runtime.lastError = {message:"blocked"}; callback?.(); delete runtime.lastError; return; }
      Object.assign(values[name], structuredClone(next)); callback?.();
    },
    remove(key, callback) { delete values[name][key]; callback?.(); }
  });
  const action = Object.fromEntries(["setBadgeText","setTitle","setBadgeBackgroundColor","setBadgeTextColor"].map(method => [method, async value => {
    records.calls.push([method, structuredClone(value)]);
    if (method === "setBadgeText") records.text = value.text;
    if (method === "setTitle") records.title = value.title;
  }]));
  const alarms = {
    async get(name) { return records.alarms.get(name); },
    async create(name, info) {
      if (failure.expiry && name === FAVORITE_EXPIRY_ALARM) throw new Error("Alarm unavailable");
      records.alarms.set(name, { name, ...info });
    },
    async clear(name) { records.alarms.delete(name); }
  };
  const snapshot = (id="bitcoin", currency="usd", price=123.456, age=1000) => ({currency,fetchedAt:clock,requestOrder:++order,
    markets:{[id]:{id,price,updatedAt:clock-age}}});
  const deps = { storage:{sync:area("sync"),session:area("session")},action,alarms,runtime,
    defaultTitle:"ZMetrics",now:()=>clock,loadMarkets:async(currency,ids,force)=>{
      records.loads.push({currency,ids,force});
      if (failure.network) throw new Error("Offline");
      return provider ? provider(currency,ids) : snapshot(ids[0],currency,currency==="usd"?123.456:99.876);
    }};
  const controller = createFavoriteBadge(deps);
  return {controller,deps,values,records,failure,snapshot,advance:ms=>{clock+=ms},clock:()=>clock,
    provider:fn=>{provider=fn},change:async next=>{
      Object.assign(values.sync, next);
      await controller.settingsChanged(Object.fromEntries(Object.entries(next).map(([key,newValue])=>[key,{newValue}])));
    }};
}

test("badge formatting handles high, low and micro prices without displaying a positive quote as zero", () => {
  const cases = [[0,"0"],[82079,"82K"],[2450,"2450"],[1234,"1234"],[999.99,"1000"],[1.23,"1.23"],[0.5,"0.5"],[0.0234,".023"],
    [.00432,"4.3m"],[.00001234,"12µ"],[1.23e-8,"12n"],[1.23e-11,"12p"],[1e-15,"1f"],[1e-20,"<1f"],[1e25,">1T"]];
  for (const [value,text] of cases) assert.equal(formatBadgePrice(value).text,text,String(value));
  for (const value of [NaN,Infinity,-Infinity,-1,null,undefined,"1"]) assert.equal(formatBadgePrice(value).text,"");
  assert.match(formatBadgePrice(.00432).unit,/m = 0.001/);
  assert.match(formatBadgePrice(.00001234).unit,/µ = 0.000001/);
});

test("four-character numeric abbreviations stay within 5% and extreme quotes use honest bounds", () => {
  const scale = {"":1,K:1e3,M:1e6,B:1e9,T:1e12,m:1e-3,"µ":1e-6,n:1e-9,p:1e-12,f:1e-15};
  for(let exponent=-18;exponent<=18;exponent++) for(const coefficient of [1,1.049,1.251,2.45,5.55,9.999,99.99]) {
    const value=coefficient*10**exponent, {text}=formatBadgePrice(value);
    assert.ok(text.length<=4,text);
    assert.notEqual(text,"0");
    if(text==="<1f") { assert.ok(value<1e-15); continue; }
    if(text===">1T") { assert.ok(value>1e12); continue; }
    const match=text.match(/^(\d*\.?\d+)([KMBTmµnpf]?)$/); assert.ok(match,text);
    const represented=Number(match[1])*scale[match[2]];
    assert.ok(Math.abs(represented-value)/value<.05001,`${value} -> ${text}`);
  }
});

test("only a valid, enabled, undeleted single asset can be the favorite", () => {
  const base={...FAVORITE_DEFAULTS,favoriteCoinId:"bitcoin"};
  assert.deepEqual(getFavoriteAsset(base),{id:"bitcoin",symbol:"BTC"});
  for(const value of [null,{},[],"","bad,id","unknown"]) assert.equal(getFavoriteAsset({...base,favoriteCoinId:value}),null);
  assert.equal(getFavoriteAsset({...base,enabledCoinIds:[]}),null);
  assert.equal(getFavoriteAsset({...base,deletedBaseIds:["bitcoin"]}),null);
  assert.deepEqual(getFavoriteAsset({...base,favoriteCoinId:"custom",enabledCoinIds:["custom"],customCoins:[null,{id:"custom",symbol:"NEW\nCOIN"}]}),{id:"custom",symbol:"NEW COIN"});
});

test("a base asset removed then re-added from search is a valid favorite with its visible custom metadata", () => {
  for (const id of FAVORITE_DEFAULTS.enabledCoinIds) {
    const values={...FAVORITE_DEFAULTS,favoriteCoinId:id,deletedBaseIds:[id],customCoins:[{id,symbol:"RESTORED"}]};
    assert.deepEqual(getFavoriteAsset(values),{id,symbol:"RESTORED"});
    assert.equal(getFavoriteAsset({...values,enabledCoinIds:[]}),null);
    assert.equal(getFavoriteAsset({...values,customCoins:[]}),null);
  }
});

test("restored XRP can be selected, switched to, restored across worker restart and cleared when disabled", async () => {
  const h=harness({favoriteCoinId:"ripple",deletedBaseIds:["ripple"],customCoins:[{id:"ripple",symbol:"XRP"}]});
  await h.controller.start();
  assert.equal(h.values.sync.favoriteCoinId,"ripple"); assert.match(h.records.title,/XRP · USD/);
  assert.equal(h.records.text,"123");
  await createFavoriteBadge(h.deps).start(); assert.equal(h.records.loads.length,1);
  await h.change({favoriteCoinId:"bitcoin"}); assert.match(h.records.title,/BTC · USD/);
  await h.change({favoriteCoinId:"ripple"}); assert.equal(h.values.sync.favoriteCoinId,"ripple");
  assert.match(h.records.title,/XRP · USD/);
  await h.change({enabledCoinIds:["bitcoin"]});
  assert.equal(h.values.sync.favoriteCoinId,null); assert.equal(h.records.text,"");
});

test("no favorite clears the action, restores the original title and creates no alarms or HTTP requests", async () => {
  const h=harness({favoriteCoinId:null}); await h.controller.start();
  assert.equal(h.records.text,""); assert.equal(h.records.title,"ZMetrics");
  assert.equal(h.records.loads.length,0); assert.equal(h.records.alarms.size,0);
});

test("selection fetches once, uses native badge/title and sets refresh plus expiry before displaying price", async () => {
  const h=harness(); await Promise.all([h.controller.start(),h.controller.start()]);
  assert.equal(h.records.loads.length,1); assert.equal(h.records.text,"123");
  assert.match(h.records.title,/BTC · USD\nLast quote: \$123.456 USD/);
  assert.match(h.records.title,/Updated: 2026-10-17T09:59:59.000Z/);
  assert.equal(h.records.alarms.get(FAVORITE_REFRESH_ALARM).periodInMinutes,5);
  assert.equal(h.records.alarms.get(FAVORITE_EXPIRY_ALARM).when,h.clock()-1000+FAVORITE_MAX_AGE_MS-30000);
  assert.deepEqual(Object.keys(h.values.session),[FAVORITE_QUOTE_KEY]);
  assert.ok(!h.records.calls.some(([method])=>method==="setIcon"));
  const q=h.values.session[FAVORITE_QUOTE_KEY];
  assert.ok(favoriteQuoteIsFresh(q,{id:"bitcoin"},"usd",h.clock()));
  assert.equal(favoriteQuoteIsFresh(q,{id:"bitcoin"},"eur",h.clock()),false);
  assert.equal(favoriteQuoteIsFresh(q,{id:"bitcoin"},"usd",q.updatedAt+FAVORITE_MAX_AGE_MS),false);
  assert.match(favoriteQuoteTitle({symbol:"BTC"},"usd",{...q,price:1.23e-8}),/0\.0000000123 USD[\s\S]*n = 0.000000001 USD/);
});

test("alarms refresh with UI closed, expiry removes numbers, and public popup quotes refresh the badge without fetching", async () => {
  const h=harness(); await h.controller.start();
  const next=deferred(); h.provider(()=>next.promise);
  h.advance(270000); const expiry=h.controller.alarmFired({name:FAVORITE_EXPIRY_ALARM}); await flush();
  assert.equal(h.records.text,""); assert.equal(h.records.loads.length,2);
  next.resolve(h.snapshot()); await expiry; h.provider(null);
  h.advance(30000); await h.controller.alarmFired({name:FAVORITE_REFRESH_ALARM});
  assert.equal(h.records.text,"123"); assert.equal(h.records.loads.length,2);
  await h.controller.acceptSnapshot(h.snapshot("bitcoin","usd",82079));
  assert.equal(h.records.text,"82K"); assert.equal(h.records.loads.length,2);
  await h.controller.alarmFired({name:FAVORITE_EXPIRY_ALARM}); // An older delivered expiry cannot clear a newer quote.
  assert.equal(h.records.text,"82K");
});

test("offline/API failures clear the number without breaking retries; malformed, missing and stale quotes cannot appear current", async () => {
  const h=harness(); await h.controller.start(); h.failure.network=true;
  h.advance(FAVORITE_MAX_AGE_MS);
  await h.controller.alarmFired({name:FAVORITE_REFRESH_ALARM});
  assert.equal(h.records.text,""); assert.match(h.records.title,/Could not refresh/);
  assert.ok(h.records.alarms.has(FAVORITE_REFRESH_ALARM));
  h.failure.network=false; await h.controller.alarmFired({name:FAVORITE_REFRESH_ALARM});
  assert.equal(h.records.text,"123");
  for(const value of [null,NaN,-1]) { await h.controller.acceptSnapshot(h.snapshot("bitcoin","usd",value)); assert.equal(h.records.text,""); }
  await h.controller.acceptSnapshot(h.snapshot("bitcoin","usd",100,FAVORITE_MAX_AGE_MS+1)); assert.equal(h.records.text,"");
  const future=h.snapshot(); future.markets.bitcoin.updatedAt=h.clock()+1;
  await h.controller.acceptSnapshot(future); assert.equal(h.records.text,"");
  await h.controller.acceptSnapshot({currency:"usd",markets:{}}); assert.equal(h.records.text,"");
});

test("currency/favorite switching clears immediately and rejects old in-flight responses and errors", async () => {
  const h=harness(), first=deferred(), second=deferred();
  h.provider(currency=>currency==="usd"?first.promise:second.promise);
  const initial=h.controller.start(); await flush();
  const switched=h.change({favoriteCoinId:"ethereum",selectedCurrency:"eur"}); await flush();
  assert.equal(h.records.text,"");
  second.resolve(h.snapshot("ethereum","eur",2450.1234)); await switched;
  assert.equal(h.records.text,"2450"); assert.match(h.records.title,/ETH · EUR[\s\S]*€2450.1234 EUR/);
  first.resolve(h.snapshot("bitcoin","usd",99999)); await initial;
  assert.match(h.records.title,/ETH · EUR/); assert.equal(h.records.text,"2450");
  const before=h.records.loads.length;
  await h.change({favoriteCoinId:null}); assert.equal(h.records.text,""); assert.equal(h.records.title,"ZMetrics");
  assert.equal(h.records.alarms.size,0); assert.equal(h.values.session[FAVORITE_QUOTE_KEY],undefined);
  await h.controller.acceptSnapshot(h.snapshot("bitcoin","usd",80000));
  assert.equal(h.records.text,""); assert.equal(h.records.loads.length,before);
});

test("disabling or deleting the favorite normalizes its synced ID and leaves unrelated preferences intact", async () => {
  for(const change of [{enabledCoinIds:["ethereum"]},{deletedBaseIds:["bitcoin"]}]) {
    const h=harness({unrelated:"keep"}); await h.controller.start(); await h.change(change);
    assert.equal(h.values.sync.favoriteCoinId,null); assert.equal(h.values.sync.unrelated,"keep");
    assert.equal(h.records.text,""); assert.equal(h.records.alarms.size,0);
  }
});

test("worker restart restores a still-fresh session quote without HTTP; missing alarms are recreated and browser restart refetches", async () => {
  const h=harness(); await h.controller.start(); const old=h.values.session[FAVORITE_QUOTE_KEY];
  h.records.alarms.clear(); h.advance(30000);
  const restarted=createFavoriteBadge(h.deps); await restarted.start();
  assert.equal(h.records.loads.length,1); assert.equal(h.records.text,"123");
  assert.equal(h.records.alarms.get(FAVORITE_REFRESH_ALARM).periodInMinutes,5);
  assert.equal(h.values.session[FAVORITE_QUOTE_KEY].updatedAt,old.updatedAt);
  delete h.values.session[FAVORITE_QUOTE_KEY]; h.advance(30000);
  const browserRestart=createFavoriteBadge(h.deps); await browserRestart.start();
  assert.equal(h.records.loads.length,2); assert.equal(h.records.text,"123");
});

test("nearly expired cache is refetched; storage errors recover and failed expiry scheduling never leaves a numeric badge", async () => {
  const h=harness(); await h.controller.start(); h.advance(280000);
  await createFavoriteBadge(h.deps).start(); assert.equal(h.records.loads.length,2);
  h.failure.expiry=true; await h.controller.acceptSnapshot(h.snapshot("bitcoin","usd",80000));
  assert.equal(h.records.text,""); assert.match(h.records.title,/Expiry scheduling unavailable/);
  const failing=harness(); failing.failure.read=true; await failing.controller.start();
  assert.equal(failing.records.text,""); failing.failure.read=false;
  await failing.controller.alarmFired({name:FAVORITE_REFRESH_ALARM}); assert.equal(failing.records.text,"123");
  const optional=harness(); optional.failure.session=true; await optional.controller.start();
  assert.equal(optional.records.text,"123"); assert.ok(optional.records.alarms.has(FAVORITE_EXPIRY_ALARM));
});

test("older broadcasts cannot regress or clear a newer quote; unrelated preference changes do not fetch", async () => {
  const h=harness(); await h.controller.start(); const old=h.snapshot("bitcoin","usd",10);
  const latest=h.snapshot("bitcoin","usd",200); await h.controller.acceptSnapshot(latest);
  old.markets.bitcoin.updatedAt=h.clock()-FAVORITE_MAX_AGE_MS-1;
  await h.controller.acceptSnapshot(old); assert.equal(h.records.text,"200");
  const before=h.records.loads.length;
  await h.controller.settingsChanged({coinOrder:{newValue:["ethereum","bitcoin"]}});
  await h.change({customCoins:[{id:"new",symbol:"NEW"}]});
  assert.equal(h.records.loads.length,before); assert.equal(h.records.text,"200");
});

test("an initial storage-read race uses the latest selection instead of restoring the older favorite", async () => {
  const h=harness(), gate=deferred();
  const original=h.deps.storage.sync.get;
  let first=true;
  h.deps.storage.sync.get=(keys,callback)=>{
    if(first) {first=false;gate.promise.then(()=>callback(structuredClone({...FAVORITE_DEFAULTS,favoriteCoinId:"bitcoin"})));}
    else original(keys,callback);
  };
  const start=h.controller.start();
  const changed=h.change({favoriteCoinId:"ethereum",selectedCurrency:"eur"});
  gate.resolve(); await Promise.all([start,changed]);
  assert.equal(h.records.loads.length,1); assert.deepEqual(h.records.loads[0].ids,["ethereum"]);
  assert.match(h.records.title,/ETH · EUR/);
});

test("a preference event after a delayed alarm revalidates an expired quote instead of retaining its badge", async () => {
  const h=harness(); await h.controller.start(); h.advance(FAVORITE_MAX_AGE_MS);
  const pending=deferred(); h.provider(()=>pending.promise);
  const changed=h.change({customCoins:[{id:"new",symbol:"NEW"}]}); await flush();
  assert.equal(h.records.text,"");
  pending.resolve(h.snapshot()); await changed;
  assert.equal(h.records.loads.length,2); assert.equal(h.records.text,"123");
});

test("removing a favorite during an outstanding request cannot resurrect its badge", async () => {
  const h=harness(), pending=deferred(); h.provider(()=>pending.promise);
  const start=h.controller.start(); await flush();
  await h.change({enabledCoinIds:[]});
  pending.resolve(h.snapshot()); await start;
  assert.equal(h.records.text,""); assert.equal(h.records.title,"ZMetrics"); assert.equal(h.records.alarms.size,0);
});

test("action writes are serialized so a delayed old title cannot leave the wrong currency/favorite", async () => {
  const h=harness(); await h.controller.start();
  const gate=deferred(), original=h.deps.action.setTitle;
  let pause=true;
  h.deps.action.setTitle=async value=>{
    if(pause&&value.title.includes("Last quote")) {pause=false; await gate.promise;}
    await original(value);
  };
  const old=h.controller.acceptSnapshot(h.snapshot("bitcoin","usd",500)); await flush();
  const switched=h.change({favoriteCoinId:"ethereum",selectedCurrency:"eur"}); await flush();
  gate.resolve(); await Promise.all([old,switched]); await h.controller.idle();
  assert.match(h.records.title,/ETH · EUR/); assert.equal(h.records.text,"99.9");
});

test("missing provider timestamps, wrong currencies and obsolete failures never overwrite a current quote", async () => {
  const h=harness(), old=deferred(); h.provider(()=>old.promise);
  const initial=h.controller.start(); await flush();
  h.provider(null); await h.change({favoriteCoinId:"ethereum"});
  old.reject(new Error("old offline")); await initial;
  assert.match(h.records.title,/ETH · USD/); assert.equal(h.records.text,"123");
  await h.controller.acceptSnapshot(h.snapshot("ethereum","eur",90)); assert.match(h.records.title,/ETH · USD/);
  const malformed=h.snapshot("ethereum"); delete malformed.markets.ethereum.updatedAt;
  await h.controller.acceptSnapshot(malformed); assert.equal(h.records.text,"");
});

test("expiry bypasses the fetch cache when a recently fetched provider quote has already aged out", async () => {
  const h=harness(); let calls=0, providerAge=260000;
  const service=createMarketDataService({now:h.clock,fetchImpl:async()=>{
    calls++; return {ok:true,json:async()=>[{id:"bitcoin",current_price:80000,last_updated:new Date(h.clock()-providerAge).toISOString()}]};
  }});
  const controller=createFavoriteBadge({...h.deps,loadMarkets:(...args)=>service.load(...args,true)});
  await controller.start(); assert.equal(calls,1); assert.equal(h.records.text,"80K");
  h.advance(11000); providerAge=1000;
  await controller.alarmFired({name:FAVORITE_EXPIRY_ALARM});
  assert.equal(calls,2,"The cached fetched-at age is recent but its provider quote is expired");
  assert.equal(h.records.text,"80K");
  assert.equal(h.values.session[FAVORITE_QUOTE_KEY].updatedAt,h.clock()-1000);
});

test("native tooltip retains tiny quote digits and provider attribution", () => {
  const title = favoriteQuoteTitle({symbol:"MICRO"},"usd",{price:1.234e-18,updatedAt:0});
  assert.match(title, /\$0\.000000000000000001234 USD/);
  assert.match(title, /Powered by CoinGecko/);
});
