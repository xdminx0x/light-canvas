import assert from 'node:assert/strict';
import {readFile,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';import {join} from 'node:path';import {pathToFileURL} from 'node:url';import vm from 'node:vm';
const ctx={window:{}};vm.runInNewContext(await readFile(new URL('../image-sizing.js',import.meta.url),'utf8'),ctx);const sizing=ctx.window.LightCanvasSizing;
for(const model of sizing.modelIds)for(const ratio of ['1:1','16:9','9:16','21:9','9:21','4:3','3:4','3:2','2:3'])for(const tier of ['1k','2k','4k']){
 const p=sizing.plan(model,{imageAspectRatio:ratio,imageResolution:tier});
 const [w,h]=p.apiSize.split('x').map(Number),[a,b]=ratio.split(':').map(Number);assert.equal(w*b,h*a);assert.equal(w%16,0);assert.equal(h%16,0);assert.ok(w*h>=655360&&w*h<=8294400);assert.ok(Math.max(w,h)<=3840);assert.equal(p.method,'native');assert.equal(p.verified,true);
}
for(const model of sizing.modelIds){
 assert.equal(sizing.plan(model,{imageAspectRatio:'16:9',imageResolution:'4k'}).apiSize,'3840x2160');
 assert.equal(sizing.plan(model,{imageAspectRatio:'9:16',imageResolution:'4k'}).apiSize,'2160x3840');
 assert.equal(sizing.plan(model,{imageAspectRatio:'1:1',imageResolution:'4k'}).apiSize,'2880x2880');
 assert.equal(sizing.plan(model,{imageAspectRatio:'auto',imageResolution:'4k'}).apiSize,'3840x2160');
 assert.equal(sizing.plan(model,{imageResolution:'custom',size:'3200 × 2400'}).apiSize,'3200x2400');
 assert.throws(()=>sizing.plan(model,{imageResolution:'custom',size:'3840x3840'}),/总像素/);
 assert.throws(()=>sizing.plan(model,{imageResolution:'custom',size:'3840x2162'}),/16 的倍数/);
}
assert.equal(sizing.plan('gpt-image-2',{imageAspectRatio:'21:9',imageResolution:'2k'}).apiSize,'2016x864');
assert.throws(()=>sizing.plan('gpt-image-1.5',{imageAspectRatio:'21:9'}));
assert.throws(()=>sizing.outputOptions('gpt-image-2',{quality:'xhigh'}),/细节等级/);
assert.throws(()=>sizing.outputOptions('gpt-image-2.5-flare',{outputFormat:'gif'}),/输出格式/);
assert.throws(()=>sizing.outputOptions('gpt-image-2.6-flare',{outputFormat:'svg',n:2}),/只支持 1 张/);
assert.equal(sizing.outputOptions('gpt-image-2.6-flare',{outputFormat:'gif',frameCount:6,frameDuration:100}).frame_count,6);
assert.equal(sizing.plan('gpt-image-2.6-flare',{outputFormat:'gif',imageResolution:'custom',size:'512x512'}).apiSize,'512x512');
const {chromium}=await import(process.env.LC_PLAYWRIGHT||'playwright');const dir=await mkdtemp(join(tmpdir(),'lc-native-'));const browser=await chromium.launch({executablePath:process.env.LC_BROWSER,headless:true});
try{
 let html=await readFile(new URL('../../index.html',import.meta.url),'utf8'),match=html.match(/<script id="lc-seed" type="application\/json">(.*?)<\/script>/s),seed=JSON.parse(match[1]);
 seed.state.provider={'openai-images':{id:'openai-images',name:'Mock API',protocol:'images',baseUrl:'https://api.openai.com/v1',models:['gpt-image-2'],imageInput:true,imageEdit:true,enabled:true}};seed.state.keys={'openai-images':'test-placeholder'};
 seed.state.workspace={w:{id:'w',name:'Native sizing test',nodes:[{id:'input',type:'canvas',position:{x:100,y:130},data:{kind:'input',mode:'image',label:'Input',prompt:'Test',model:'gpt-image-2',providerId:'openai-images',params:{},assetIds:[]}}],edges:[],viewport:{x:0,y:0,zoom:1},version:0}};
 const file=join(dir,'fixture.html');await writeFile(file,html.replace(match[1],JSON.stringify(seed)));const page=await browser.newPage({viewport:{width:1440,height:656}}),errors=[];page.setDefaultTimeout(10000);page.on('pageerror',e=>errors.push(e.message));await page.route('https://**',route=>route.abort());await page.addInitScript(()=>{const original=window.fetch.bind(window);window.fetch=(url,init)=>String(url).startsWith('https://api.openai.com/v1/images/')?(window.mockRequest=init,new Promise(resolve=>window.resolveApi=resolve)):original(url,init)});
 await page.goto(pathToFileURL(file).href);await page.getByRole('button',{name:'临时打开',exact:true}).click();await page.locator('.app-shell').waitFor();
 const input=page.locator('[data-id="input"]');
 await input.getByLabel('模型与图片设置',{exact:true}).click();
 assert.equal(await input.locator('select[aria-label="节点模型"] option').count(),sizing.modelIds.length);
 await input.getByRole('button',{name:'分辨率：4K',exact:true}).click();
 await input.getByText('3840 × 2160 像素',{exact:true}).waitFor();
 await input.getByRole('button',{name:'画面比例：1:1',exact:true}).click();
 await input.getByText('2880 × 2880 像素',{exact:true}).waitFor();
 await input.getByRole('button',{name:'自定义尺寸',exact:true}).click();
 await input.getByRole('textbox',{name:'自定义宽高',exact:true}).fill('3840x2160');
 await input.getByText('3840 × 2160 像素',{exact:true}).waitFor();
 await input.getByLabel('模型与图片设置',{exact:true}).click();
 await input.locator('.canvas-card').evaluate(e=>e.style.minHeight='1021px');
 await input.locator('.prompt-input').press('Control+Enter');await page.waitForFunction(()=>window.mockRequest);await page.waitForTimeout(800);
 assert.equal(await page.evaluate(()=>JSON.parse(window.mockRequest.body).size),'3840x2160');
 const checkEdges=async()=>{await page.locator('.react-flow__edge-path').waitFor({state:'attached'});assert.equal(await page.locator('.react-flow__edge-path').count(),1);const info=await page.locator('.react-flow__node .canvas-handle.source').first().evaluate(e=>({y:e.getBoundingClientRect().y,offset:e.offsetTop}));assert.equal(info.offset,25);assert.ok(info.y>0&&info.y<656,'source port remains visible for a tall prompt card');};await checkEdges();
 if(process.env.LC_SCREENSHOT_DIR)await page.screenshot({path:process.env.LC_SCREENSHOT_DIR+'/running-edge.png'});
 const png=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=160;c.height=90;return c.toDataURL('image/png').split(',')[1]});await page.evaluate(png=>window.resolveApi(new Response(JSON.stringify({data:[{b64_json:png}]}),{status:200,headers:{'Content-Type':'application/json'}})),png);await page.waitForFunction(()=>Object.values(window.__lcBackend.getState().run).some(r=>r.status==='completed'));await page.waitForTimeout(500);await checkEdges();
 const result=await page.evaluate(async()=>{const run=Object.values(window.__lcBackend.getState().run)[0],item=run.imageDelivery[0];return {item,bytes:[...new Uint8Array(await fetch('/api/assets/'+item.finalAssetId).then(r=>r.arrayBuffer()))]}});assert.equal(result.item.width,160);assert.equal(result.item.height,90);assert.match(result.item.warning,/3840x2160/);assert.equal(result.item.finalAssetId,result.item.originalAssetId);assert.deepEqual(result.bytes,[...Buffer.from(png,'base64')]);assert.ok(await page.getByText(result.item.warning,{exact:true}).count()>0);assert.deepEqual(errors,[]);
 const advanced=await page.evaluate(async ({png,svg})=>{
  const put=(path,method,data)=>fetch(path,{method,body:JSON.stringify(data)});
  const workspace=structuredClone(window.__lcBackend.getState().workspace.w);
  const node=workspace.nodes.find(item=>item.id==='input');
  const reference=await put('/api/assets','POST',{base64:png,name:'reference.png',mime:'image/png'}).then(res=>res.json());
  node.data.assetIds=[reference.id];
  node.data.model='gpt-image-2.6-sunburst';
  node.data.params={outputFormat:'svg',complexity:'low',quality:'max',n:1,svgModel:'test-author',svgEffort:'minimal'};
  await put('/api/workspaces/w','PUT',workspace);
  window.mockRequest=null;
  const response=await put('/api/runs','POST',{id:'svg-test',workspaceId:'w',nodeId:'input'});
  if(!response.ok)throw Error(await response.text());
  const form=window.mockRequest.body;
  const fields=Object.fromEntries([...form].filter(([,value])=>typeof value==='string'));
  const inputBytes=[...new Uint8Array(await form.get('image').arrayBuffer())];
  window.resolveApi(new Response(JSON.stringify({output_format:'svg',data:[{b64_json:svg}]}),{status:200}));
  return {fields,inputBytes};
 },{png,svg:Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="160" height="90"><rect width="160" height="90" fill="blue"/></svg>').toString('base64')});
 assert.deepEqual(advanced.fields,{model:'gpt-image-2.6-sunburst',prompt:'Test',n:'1',quality:'max',output_format:'svg',complexity:'low','svg[model]':'test-author','svg[reasoning][effort]':'minimal'});
 assert.deepEqual(advanced.inputBytes,[...Buffer.from(png,'base64')]);
 await page.waitForFunction(()=>window.__lcBackend.getState().run['svg-test']?.status==='completed');
 const svgAsset=await page.evaluate(()=>window.__lcBackend.getState().run['svg-test'].imageDelivery[0]);
 assert.equal(svgAsset.finalMime,'image/svg+xml');assert.match(svgAsset.finalName,/\.svg$/);assert.equal(svgAsset.width,160);
 assert.deepEqual(errors,[]);
 console.log('Native sizing and edges passed: 4K presets, custom size, catalog, JSON generation, SVG multipart edit, result metadata and original bytes.');
}finally{await browser.close();await rm(dir,{recursive:true,force:true})}
