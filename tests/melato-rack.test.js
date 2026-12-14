const {JSDOM}=require('jsdom');
const fs=require('fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const render=require('./helpers/render-rack.cjs');
const source=fs.readFileSync(require.resolve('../assets/melato-rack.js'),'utf8');
async function create(reduced=false){
const dom=new JSDOM(await render(),{url:'https://melato.test/',runScripts:'outside-only',pretendToBeVisual:true});const w=dom.window;
w.matchMedia=q=>({matches:q.includes('reduced')?reduced:true,addEventListener(){}});
w.ResizeObserver=class{observe(){}disconnect(){}};w.IntersectionObserver=class{observe(){}disconnect(){}};
w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};w.HTMLDialogElement.prototype.close=function(){this.open=false;};
w.HTMLImageElement.prototype.decode=()=>Promise.resolve();
const p=w.HTMLElement.prototype;Object.defineProperty(p,'clientWidth',{get(){return this.hasAttribute('data-rack-viewport')?1200:300;}});
Object.defineProperty(p,'offsetWidth',{get(){return 300;}});Object.defineProperty(p,'offsetLeft',{get(){return this.hasAttribute('data-rack-item')?600+Array.from(this.parentNode.children).indexOf(this)*138:0;}});
p.getBoundingClientRect=()=>({left:0,top:0,width:300,height:375,right:300,bottom:375});
p.setPointerCapture=()=>{};p.hasPointerCapture=()=>false;p.releasePointerCapture=()=>{};
vm.runInContext(source,dom.getInternalVMContext());w.document.dispatchEvent(new w.Event('DOMContentLoaded'));return {w,dom,r:w.document.querySelector('[data-melato-rack]').__mrack};
}
function pointer(w,node,type,props){const e=new w.Event(type,{bubbles:true,cancelable:true});Object.assign(e,{pointerId:1,pointerType:'mouse',button:0,clientX:100,clientY:100,...props});node.dispatchEvent(e);}
require('node:test')('rack interaction and media contract', async()=>{let passed=[];const {w,dom,r}=await create();
assert.equal(r.items.length,14);assert.equal(r.data.filter(x=>x.back).length,7);assert.equal(r.data[0].title,'Divididos Track Jacket');passed.push('14 prepared fronts and seven explicit backs');
r.snapTo(0,true);r.next.click();r.next.click();assert.equal(r.nearest(r.target),2);passed.push('rapid arrows advance sequentially');
r.snapTo(4,true);pointer(w,r.viewport,'pointerenter',{clientX:600});pointer(w,r.viewport,'pointermove',{clientX:640});assert.ok(r.target>r.pos);passed.push('hover moves the full rack without a held button');
pointer(w,r.viewport,'pointerdown',{clientX:500,clientY:100});pointer(w,w,'pointermove',{clientX:500,clientY:160});assert.equal(r.drag,null);passed.push('vertical touch motion is not hijacked');
r.snapTo(0,true);pointer(w,r.viewport,'pointerdown',{clientX:100});pointer(w,w,'pointermove',{clientX:30});pointer(w,w,'pointerup',{clientX:30});assert.equal(r.suppressClick,true);r.items[0].querySelector('a').click();assert.equal(r.selected,null);passed.push('drag release does not accidentally open an item');
await r.open(0);assert.equal(r.stage.open,true);assert.equal(r.items[0].classList.contains('is-picked'),true);assert.equal(w.location.pathname,'/');assert.equal(r.turn.max,'360');assert.equal(r.current.angles.length,9);assert.equal(r.current.openViews.length,2);r.setTurn(180);assert.equal(r.rotation,180);r.setTurn(355);assert.match(r.imgFront.getAttribute('src'),/rack-divididos-view-0\.webp/);r.setOpenMode(true);assert.equal(r.isOpenView,true);assert.equal(r.stage.querySelector('[data-rack-side="open"]').getAttribute('aria-pressed'),'true');passed.push('pull-out, 360 wrap-around, inside look and no false product URL');
r.current.angles=[{degrees:0,url:'/front.webp'},{degrees:45,url:'/angle.webp'},{degrees:90,url:'/side.webp'}];r.setTurn(48);assert.equal(r.imgFront.getAttribute('src'),'/angle.webp');assert.equal(r.flip.style.getPropertyValue('--mrack-turn'),'3deg');delete r.current.angles;r.setTurn(0);passed.push('actual angle photographs replace planar rotation when supplied');
await r.change(1);assert.equal(r.selected,1);assert.equal(r.items[0].classList.contains('is-picked'),false);passed.push('next returns previous piece before opening next');
r.openDrawer();let buttons=r.sizes.querySelectorAll('button');assert.equal(buttons[0].disabled,false);buttons[0].click();let posted;
w.fetch=async(url,opts)=>{posted={url,...JSON.parse(opts.body)};return {ok:true,json:async()=>({})};};await r.addToCart();assert.equal(posted.quantity,1);assert.equal(posted.id,r.current.variants[0].id);assert.match(r.msg.textContent,/Added/);passed.push('availability and successful cart payload');
w.fetch=async()=>({ok:false});await r.addToCart();assert.match(r.msg.textContent,/Could not/);assert.equal(r.addBtn.disabled,false);passed.push('cart failure restores the purchase control');
await r.close();assert.equal(r.stage.open,false);assert.equal(r.selected,null);assert.equal(w.document.documentElement.style.overflow,'');passed.push('return restores the rack and scrolling');
await r.open(8);assert.equal(r.stage.querySelector('[data-rack-side="back"]').hidden,true);assert.equal(r.turn.max,'35');await r.close();passed.push('missing back limits rotation and hides reverse control');
const existing=r;vm.runInContext(source,dom.getInternalVMContext());assert.equal(r.root.__mrack,existing);r.destroy();assert.equal(r.root.__mrack,undefined);passed.push('duplicate script and section unload clean-up');dom.window.close();
const second=await create(true);second.r.snapTo(5);assert.equal(second.r.active,5);assert.equal(second.r.raf,0);await second.r.open(0);await second.r.close();second.r.destroy();second.dom.window.close();passed.push('reduced motion uses immediate transitions');
console.log(passed.map((x,i)=>`${i+1}. PASS ${x}`).join('\n'));console.log(`${passed.length} rack behavior checks passed`);
});

require('node:test')('custom side photos preserve a verified back at 180 degrees', async () => {
  const {dom,r}=await create(true);
  const originalBack=r.data[0].back;
  assert.ok(originalBack);
  r.data[0].angles=[{degrees:0,url:r.data[0].front},{degrees:60,url:'/rack-side-60.webp'}];
  await r.open(0);
  assert.equal(r.turn.max,'180');
  assert.equal(r.stage.querySelector('[data-rack-side="back"]').hidden,false);
  r.setTurn(60);
  assert.equal(r.imgFront.getAttribute('src'),'/rack-side-60.webp');
  r.setTurn(180);
  assert.equal(r.imgFront.getAttribute('src'),originalBack);
  assert.equal(r.stage.querySelector('[data-rack-side="back"]').getAttribute('aria-pressed'),'true');
  await r.close();
  r.data[0].back=null;
  r.data[0].angles=[{degrees:0,url:r.data[0].front},{degrees:90,url:'/rack-side-90.webp'},{degrees:180,url:'/rack-back-180.webp'}];
  await r.open(0);
  assert.equal(r.stage.querySelector('[data-rack-side="back"]').hidden,false);
  r.setTurn(180);
  assert.equal(r.imgFront.getAttribute('src'),'/rack-back-180.webp');
  await r.close();r.destroy();dom.window.close();
  const snippet=fs.readFileSync('snippets/melato-rack-item.liquid','utf8');
  assert.match(snippet,/if angle_block.settings.angle_30 or angle_block.settings.angle_60 or angle_block.settings.angle_90/);
  assert.match(snippet,/elsif has_custom_angles and front_url/);
});

require('node:test')('empty rack survives Shopify lifecycle without half-constructed instance', () => {
  const dom=new JSDOM('<section data-melato-rack></section>',{url:'https://melato.test/',runScripts:'outside-only'});
  const w=dom.window;
  w.matchMedia=()=>({matches:false,addEventListener(){}});
  vm.runInContext(source,dom.getInternalVMContext());w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
  const root=w.document.querySelector('[data-melato-rack]');
  assert.equal(root.__mrack,undefined);
  w.document.dispatchEvent(new w.Event('shopify:section:unload'));
  assert.equal(root.__mrack,undefined);
  dom.window.close();
});
