import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {join} from 'node:path';

const root=process.argv[2]||'_site';
const read=path=>readFileSync(join(root,path),'utf8');

for(const page of ['index.html','produit.html']){
  assert.match(read(page),/<script[^>]+src="\/assets\/audience\.js(?:\?[^"]*)?"/);
}

const audience=read('assets/audience.js');
for(const optedOut of [false,true]){
  const requests=[];
  const location={pathname:'/'};
  const history={pushState(){location.pathname='/categories/high-tech/';},replaceState(){}};
  runInNewContext(audience,{
    location,history,document:{getElementById:()=>null},navigator:{},
    localStorage:{getItem:()=>optedOut?'refused':null},
    window:{addEventListener(){}},queueMicrotask:fn=>fn(),
    fetch:(url,options)=>{
      assert.match(url,/\/page-view$/);
      assert.equal(options.credentials,'omit');
      requests.push(JSON.parse(options.body));
      return Promise.resolve({ok:true});
    }
  });
  history.pushState();
  history.replaceState();
  assert.deepEqual(requests,optedOut?[]:[{path:'/'},{path:'/categories/high-tech/'}]);
}

const admin=read('admin.html');
for(const [,attrs,body] of admin.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)){
  if(!/\bsrc=/.test(attrs)) new Function(body);
}
const render=admin.match(/^function renderAnalytics\(\)\{[\s\S]*?^\}/m)?.[0];
assert.ok(render);
const output={innerHTML:''};
runInNewContext(render+'\nrenderAnalytics();',{
  adminAnalytics:{cities:[{city:'Annecy',country:'FR',visits:2}],automaticPageViews:{today:17,total:32,uniqueVisitors:{today:4}}},
  analyticsCountryName:code=>code,
  $:id=>id==='analyticsContent'?output:null,
  visitsInPeriod:()=>[],visitPeriods:[],visitPeriod:'today',escapeHtmlValue:String
});
assert.doesNotMatch(output.innerHTML,/Pages vues automatiques/);
assert.match(output.innerHTML,/<b>17 .*pages vues/);
assert.match(output.innerHTML,/4 visiteurs uniques \(estimation\)/);
assert.match(output.innerHTML,/<section id="analyticsHistory"/);
assert.match(output.innerHTML,/Villes principales[\s\S]*?Annecy/);
assert.match(output.innerHTML,/Dernières visites/);
