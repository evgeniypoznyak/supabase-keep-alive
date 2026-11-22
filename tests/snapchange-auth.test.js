const {test} = require('node:test');
const assert = require('node:assert/strict');
const {checkSnapChange} = require('../snapchange');
const config = {supabase:{configured:true,url:'https://yomqhnktzlovtholeqgp.supabase.co',publishableKey:'public-test-key'}};
const bodies = [config, [{id:1}], {version:'v2'}, {external:{google:true}}];
function mock(values) {let i=0;return async (_url, options)=>{assert.equal(options.redirect,'error');assert.equal(options.cache,'no-store');return Response.json(values[i++]);};}
test('production configuration and both database and auth must pass',async()=>{await checkSnapChange(mock(bodies));});
for (const [label,index,body] of [['wrong project',0,{supabase:{...config.supabase,url:'https://other.supabase.co'}}],['empty database',1,[]],['invalid auth',2,{}],['Google disabled',3,{external:{google:false}}]]) {
 test(label,async()=>{const values=[...bodies];values[index]=body;await assert.rejects(checkSnapChange(mock(values)));});
}
test('HTTP failure is not a successful check',async()=>{await assert.rejects(checkSnapChange(async()=>new Response('Unavailable',{status:503})));});
