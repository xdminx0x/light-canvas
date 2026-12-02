import assert from 'node:assert/strict';import {readFile,writeFile,mkdtemp,rm} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';import {pathToFileURL} from 'node:url';
const {chromium}=await import(process.env.LC_PLAYWRIGHT||'playwright'),temp=await mkdtemp(join(tmpdir(),'lc-caret-')),browser=await chromium.launch({executablePath:process.env.LC_BROWSER,headless:true});
try{
 const html=await readFile(new URL('../../index.html',import.meta.url),'utf8'),match=html.match(/<script id="lc-seed" type="application\/json">(.*?)<\/script>/s),seed=JSON.parse(match[1]);
 seed.state.workspace={w:{id:'w',name:'Caret',version:0,viewport:{x:30,y:30,zoom:1},edges:[],nodes:[{id:'input',type:'canvas',position:{x:100,y:80},data:{kind:'input',mode:'image',label:'Prompt',prompt:'0123456789 abcdefghijklmnopqrstuvwxyz\n中文提示词编辑位置测试，保持光标稳定。\n'+('long prompt words and wrapping 中文换行 '.repeat(25)),providerId:'demo',model:'demo-image',assetIds:[],params:{}}}]}};
 seed.state.workspace.w.nodes.push({id:'second',type:'canvas',position:{x:550,y:80},data:{kind:'note',label:'Second',prompt:'Second note',assetIds:[],params:{}}});
 const file=join(temp,'fixture.html');await writeFile(file,html.replace(match[1],JSON.stringify(seed)));const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());await page.route('https://**',r=>r.abort());await page.goto(pathToFileURL(file).href);await page.getByRole('button',{name:'临时打开',exact:true}).click();const field=page.getByRole('textbox',{name:'提示词',exact:true});await field.waitFor();const nodeBox=await page.locator('[data-id="input"]').boundingBox();await page.mouse.move(nodeBox.x-25,nodeBox.y-25);await page.mouse.down();await page.mouse.move(nodeBox.x+40,nodeBox.y+60,{steps:10});await page.mouse.up();await page.waitForFunction(()=>document.querySelector('[data-id="input"]')?.classList.contains('selected'));
 const dragPoints=await field.evaluate(e=>{
   const rect=e.getBoundingClientRect(),style=getComputedStyle(e);
   const measure=document.createElement('canvas').getContext('2d');
   measure.font=style.font;
   const x=offset=>rect.x+e.clientLeft+parseFloat(style.paddingLeft)+measure.measureText(e.value.slice(0,offset)).width;
   return {start:x(1),end:x(8),y:rect.y+e.clientTop+parseFloat(style.paddingTop)+parseFloat(style.lineHeight)/2};
 });
 await page.mouse.move(dragPoints.start,dragPoints.y);
 await page.mouse.down();
 await page.mouse.move(dragPoints.end,dragPoints.y,{steps:12});
 await page.mouse.up();
 assert.deepEqual(await field.evaluate(e=>[e.selectionStart,e.selectionEnd]),[1,8],'mouse drag selects text in a selected node');
 assert.equal(await field.evaluate(e=>getComputedStyle(e,'::selection').backgroundColor),'rgb(36, 89, 169)','selected prompt text has a visible blue highlight');
 const clickOffset=async(offset)=>{
   await page.locator('.canvas-container').focus();await field.evaluate(e=>{e.scrollTop=0});
   const before=await field.evaluate((e,offset)=>{const s=getComputedStyle(e),r=e.getBoundingClientRect(),canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');ctx.font=s.font;const scale=r.width/e.offsetWidth,lines=e.value.slice(0,offset).split('\n');return {x:r.x+(parseFloat(s.paddingLeft)+ctx.measureText(lines.at(-1)).width+0.5)*scale,y:r.y+parseFloat(s.lineHeight)*(lines.length-0.5)*scale,padding:s.paddingLeft,height:e.scrollHeight,viewport:document.querySelector('.react-flow__viewport').style.transform}},offset);
   await page.mouse.click(before.x,before.y);await page.waitForTimeout(100);
   const after=await field.evaluate(e=>({focused:document.activeElement===e,caret:e.selectionStart,end:e.selectionEnd,padding:getComputedStyle(e).paddingLeft,height:e.scrollHeight,viewport:document.querySelector('.react-flow__viewport').style.transform}));
   assert.equal(after.focused,true,'selected node allows prompt focus');assert.equal(after.caret,offset,'click should keep the caret at the character shown before focus');assert.equal(after.end,offset);assert.equal(after.padding,before.padding,'focus must not change text padding');assert.equal(after.height,before.height,'focus must not reflow wrapped lines');assert.equal(after.viewport,before.viewport);return after.caret;
 };
 for(const offset of [1,5,10,18,43])await clickOffset(offset);
 for(const action of ['缩小画布','放大画布']){await page.getByRole('button',{name:action,exact:true}).click();await page.waitForTimeout(350);for(const offset of [5,18,43])await clickOffset(offset)}
 const originalBox=await field.boundingBox();await page.mouse.move(originalBox.x+originalBox.width-3,originalBox.y+originalBox.height-3);await page.mouse.down();await page.mouse.move(originalBox.x+originalBox.width-3,originalBox.y+originalBox.height+180,{steps:12});await page.mouse.up();assert.ok((await field.boundingBox()).height>originalBox.height+100,'textarea is genuinely resized by its native resize handle');
 for(const offset of [5,18,43])await clickOffset(offset);
 // Native textarea scrolling must also stay still when focus is regained.
 await field.evaluate(e=>{e.scrollTop=180});await page.locator('.canvas-container').focus();const scrolled=await field.evaluate(e=>({top:e.scrollTop,padding:getComputedStyle(e).paddingLeft}));const box=await field.boundingBox();await page.mouse.click(box.x+80,box.y+30);const caret=await field.evaluate(e=>e.selectionStart);await page.waitForTimeout(700);assert.equal(await field.evaluate(e=>e.selectionStart),caret,'scrolling and focus do not overwrite the clicked caret');assert.equal(await field.evaluate(e=>e.scrollTop),scrolled.top);assert.equal(await field.evaluate(e=>getComputedStyle(e).paddingLeft),scrolled.padding);
 await clickOffset(18);
 await page.waitForTimeout(700);assert.equal(await field.evaluate(e=>e.selectionStart),18,'autosave keeps the clicked position');await page.keyboard.insertText('编辑');assert.ok((await field.inputValue()).startsWith('0123456789 abcdefg编辑'));
 const cdp=await page.context().newCDPSession(page);await cdp.send('Input.imeSetComposition',{text:'ceshi',selectionStart:5,selectionEnd:5});await cdp.send('Input.insertText',{text:'中文输入'});await page.waitForTimeout(700);assert.ok((await field.inputValue()).includes('中文输入'));assert.equal(await field.evaluate(e=>e===document.activeElement),true);
 const firstBox=await page.locator('[data-id="input"]').boundingBox(),secondBox=await page.locator('[data-id="second"]').boundingBox();
 await page.mouse.move(firstBox.x-20,Math.min(firstBox.y,secondBox.y)-20);await page.mouse.down();await page.mouse.move(secondBox.x+secondBox.width+15,Math.min(firstBox.y,secondBox.y)+40,{steps:12});await page.mouse.up();
 await page.waitForFunction(()=>document.querySelectorAll('.react-flow__node.selected').length===2);
 await clickOffset(5);const prior=await field.inputValue();await page.keyboard.insertText('GROUP');assert.equal(await field.inputValue(),prior.slice(0,5)+'GROUP'+prior.slice(5));
 const positions=()=>page.evaluate(()=>Object.fromEntries(window.__lcBackend.getState().workspace.w.nodes.map(n=>[n.id,n.position])));
 await page.waitForTimeout(650);const beforeGroup=await positions(),head=await page.locator('[data-id="input"] .node-drag-handle').boundingBox();await page.keyboard.down('Alt');await page.mouse.move(head.x+110,head.y+22);await page.mouse.down();await page.mouse.move(head.x+170,head.y+62,{steps:12});await page.mouse.up();await page.keyboard.up('Alt');await page.waitForTimeout(650);const afterGroup=await positions();
 assert.ok(afterGroup.input.x>beforeGroup.input.x+20,'header still drags selected nodes');assert.ok(Math.abs((afterGroup.input.x-beforeGroup.input.x)-(afterGroup.second.x-beforeGroup.second.x))<.1,'group x offsets preserved');assert.ok(Math.abs((afterGroup.input.y-beforeGroup.input.y)-(afterGroup.second.y-beforeGroup.second.y))<.1,'group y offsets preserved');
 assert.deepEqual(errors,[]);
 if(process.env.LC_SCREENSHOT_DIR)await page.screenshot({path:process.env.LC_SCREENSHOT_DIR+'/caret-focus.png'});
 console.log('Prompt caret passed: marquee-selected nodes remain editable, exact caret offsets after resize/zoom/scroll, Chinese IME, multi-selection editing and group header dragging.');
}finally{await browser.close();await rm(temp,{recursive:true,force:true})}
