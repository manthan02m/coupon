const assert = require('assert');
const handler = require('../api/exec');

function resMock() {
  return {
    code: 200, headers: {}, body: null,
    setHeader(k,v) { this.headers[k]=v; return this; },
    status(n) { this.code=n; return this; },
    json(v) { this.body=v; return this; }
  };
}
async function call(req) { const r=resMock(); await handler(req,r); return r; }
(async () => {
  const oldUrl=process.env.APPS_SCRIPT_URL;
  const oldFetch=global.fetch;
  try {
    delete process.env.APPS_SCRIPT_URL;
    let r=await call({method:'POST',headers:{},body:{action:'stalls'}});
    assert.equal(r.code,500); assert.equal(r.body.state,'CONFIG');

    process.env.APPS_SCRIPT_URL='http://evil.example/exec';
    r=await call({method:'POST',headers:{},body:{action:'stalls'}});
    assert.equal(r.code,500); assert.equal(r.body.state,'CONFIG');

    process.env.APPS_SCRIPT_URL='https://script.google.com/macros/s/deploy-id/exec';
    r=await call({method:'GET',headers:{}});
    assert.equal(r.code,405); assert.equal(r.headers.Allow,'POST');

    r=await call({method:'POST',headers:{host:'coupon.vercel.app',origin:'https://attacker.example'},body:{action:'stalls'}});
    assert.equal(r.code,403);

    r=await call({method:'POST',headers:{host:'coupon.vercel.app',origin:'https://coupon.vercel.app'},body:{action:'flush',items:Array(26).fill({code:'X'})}});
    assert.equal(r.code,400);

    r=await call({method:'POST',headers:{host:'coupon.vercel.app',origin:'https://coupon.vercel.app'},body:{action:'nope'}});
    assert.equal(r.code,400);
    r=await call({method:'POST',headers:{host:'coupon.vercel.app',origin:'https://coupon.vercel.app'},body:{action:'toString'}});
    assert.equal(r.code,400);

    let forwarded;
    global.fetch=async (url,options)=>{ forwarded={url,options}; return {ok:true,json:async()=>({stalls:[]})}; };
    r=await call({method:'POST',headers:{host:'coupon.vercel.app',origin:'https://coupon.vercel.app'},body:{action:'stalls'}});
    assert.equal(r.code,200); assert.deepEqual(r.body,{stalls:[]});
    assert.equal(forwarded.url,process.env.APPS_SCRIPT_URL);
    assert.match(forwarded.options.headers['Content-Type'],/text\/plain/);
    assert.equal(r.headers['Cache-Control'],'no-store');

    console.log('PASS proxy method/config/origin/action/flush limits/upstream forwarding');
  } finally {
    global.fetch=oldFetch;
    if (oldUrl===undefined) delete process.env.APPS_SCRIPT_URL; else process.env.APPS_SCRIPT_URL=oldUrl;
  }
})().catch(e=>{ console.error(e); process.exitCode=1; });
