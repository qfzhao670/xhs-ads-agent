const {app,BrowserWindow}=require('electron');const fs=require('node:fs/promises');const path=require('node:path');const assert=require('node:assert/strict');const {execFileSync}=require('node:child_process');
const repo=path.dirname(__dirname);const {registerVideoHandlers}=require(repo+'/electron/video-workflow.cjs');
app.setPath('userData',require('node:fs').mkdtempSync(path.join(require('node:os').tmpdir(),'polish-electron-')));
app.on('window-all-closed',()=>{});
app.whenReady().then(async()=>{try{
 const root=await fs.mkdtemp(path.join(require('node:os').tmpdir(),'polish-smoke-'));console.log('ARTIFACTS',root);
 const ffmpeg=process.platform==='darwin'?'/opt/homebrew/bin/ffmpeg':'ffmpeg';
 const source=path.join(root,'source.mp4'),backgroundFile=path.join(root,'background.jpg');
 execFileSync(ffmpeg,['-hide_banner','-loglevel','error','-f','lavfi','-i','color=c=0x234567:s=640x360:r=30','-f','lavfi','-i','sine=frequency=440:sample_rate=48000','-t','4','-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac','-y',source]);
 execFileSync(ffmpeg,['-hide_banner','-loglevel','error','-i',source,'-frames:v','1','-y',backgroundFile]);
 const visual=new BrowserWindow({show:false,webPreferences:{sandbox:true,contextIsolation:true}});await visual.loadFile(repo+'/electron/title-assets/title.html');await visual.webContents.executeJavaScript('window.prepareTitle()');
 const background='data:image/jpeg;base64,'+(await fs.readFile(backgroundFile)).toString('base64');
 for(const style of Object.keys(require('./title-assets/styles.json')))for(const portrait of [false,true]){
  const config={title:'科技模型研学',lines:['科技模型','研学'],subtitle:'把课堂延伸到更远的地方',duration:2,style,position:'center',accent:require('./title-assets/styles.json')[style].accent};
  const data=await visual.webContents.executeJavaScript(`(async()=>{const data=window.drawTitle(${JSON.stringify(config)},1.6,${portrait?720:1280},${portrait?1280:720});const bg=new Image();bg.src=${JSON.stringify(background)};await bg.decode();ctx.globalCompositeOperation='destination-over';ctx.drawImage(bg,0,0,1280,${portrait?1280/720*1280:720});return canvas.toDataURL('image/png')})()`);await fs.writeFile(path.join(root,style+(portrait?'-portrait':'')+'.png'),Buffer.from(data.split(',')[1],'base64'));
 }
 // Validate deterministic composition and that the edit point is fully covered by both masks.
 const compositionCheck=await visual.webContents.executeJavaScript(`(()=>{
  const config={duration:3,titles:[{type:'title',text:'科技模型研学',lines:['科技模型','研学'],style:'kinetic',position:'center',start:0,end:1}],accents:[]};
  const first=window.drawComposition(config,.5,320,180),second=window.drawComposition(config,.5,320,180);
  window.drawComposition(config,1.4,320,180);let data=ctx.getImageData(0,0,320,180).data;
  const blank=Array.from(data).filter((_,i)=>i%4===3).every(a=>a===0);
  const covers=['kinetic','pop','ink','neon','cinema'].flatMap(theme=>['prism','shutter'].map(kind=>{window.drawComposition({...config,titles:[],accents:[{at:2,duration:.5,kind,theme}]},2,320,180);data=ctx.getImageData(0,0,320,180).data;return Array.from(data).filter((_,i)=>i%4===3).every(a=>a===255)}));
  return {deterministic:first===second,blank,covers};
 })()`);
 assert.equal(compositionCheck.deterministic,true);assert.equal(compositionCheck.blank,true);assert.deepEqual(compositionCheck.covers,Array(10).fill(true));
 visual.destroy();
 const {renderTitleFrames}=require(repo+'/electron/video-title.cjs');const frameFolder=path.join(root,'frame-reuse');
 for(const duration of [.3,.1])await renderTitleFrames({title:'春日',subtitle:'',style:'poetic',position:'top',duration},frameFolder,160,90);
 assert.equal((await fs.readdir(frameFolder)).length,3);

 const handlers={};registerVideoHandlers({ipcMain:{handle:(n,f)=>handlers[n]=f},dialog:{},getProjectRoot:()=>root,getSettings:async()=>({apiKey:'mock',baseUrl:'https://example.test',visionModel:'mock'})});
 const event={sender:{send:(_,p)=>{if(p.label&&!p.label.includes('绘制'))console.log(p.label)}}};const call=async(n,...args)=>{const r=await handlers[n](event,...args);assert.equal(r.ok,true,r.error);return r};
 const p=(await call('video:create')).project;await call('video:import',p.id,[source]);let current=(await call('video:get',p.id)).project;
 current=(await call('video:save',p.id,{shots:[{id:'one',sourceId:current.sources[0].id,start:0,end:1,role:'开场',transition:'none'},{id:'two',sourceId:current.sources[0].id,start:1,end:4,role:'主体',transition:'none'}],audioMode:'mute'})).project;await call('video:render',p.id,[]);
 let fail=false;global.fetch=async()=>{if(fail)throw new Error('模拟网络错误');return {ok:true,json:async()=>({choices:[{message:{content:JSON.stringify({title:'春日同行',subtitle:'把课堂延伸到更远的地方',style:'brush',position:'top',openingShotId:'invalid-model-id',existingTitle:true,look:{palette:'neutral',shots:[{shotId:'two',motion:'push',focusX:.5,focusY:.5}]}})}}]})}};
 const before=await fs.readFile(path.join(root,'宣传视频',p.id,'preview.mp4'));
 const polished=(await call('video:polish',p.id,[])).project;assert(polished.polish.title.enabled);assert.equal(polished.audioClips.length,0);assert.equal(polished.polish.look.theme,'ink');assert.equal(polished.polish.look.shots[0].motion,'push');
 const file=path.join(root,'宣传视频',p.id,'preview.mp4');const probe=JSON.parse(execFileSync(process.platform==='darwin'?'/opt/homebrew/bin/ffprobe':'ffprobe',['-v','error','-show_entries','stream=width,height','-of','json',file]));assert.equal(probe.streams[0].width,1920);
 execFileSync(ffmpeg,['-hide_banner','-loglevel','error','-ss','1.4','-i',file,'-frames:v','1','-y',path.join(root,'final.png')]);
 // White pixels cannot come from the solid dark blue source: verify the encoded title,
 // including after the first (one-second) shot has ended.
 const whitePixels=at=>{const pixels=execFileSync(ffmpeg,['-hide_banner','-loglevel','error','-ss',String(at),'-i',file,'-frames:v','1','-vf','scale=640:360,format=gray','-f','rawvideo','pipe:1']);return [...pixels].filter(x=>x>180).length};
 const entering=whitePixels(.01), visible=whitePixels(1.4), acrossCut=whitePixels(1.7);
 assert(visible>500,'encoded title must be visible');assert(acrossCut>500,'title must survive a short first shot');assert(visible>entering+300,'title must animate in');
 await fs.copyFile(file,path.join(root,'polished-demo.mp4'));
 const repeated=(await call('video:polish',p.id,[])).project;assert.equal(repeated.audioClips.length,0);assert.deepEqual(await fs.readFile(path.join(root,'宣传视频',p.id,'original.mp4')),before);
 const success=await fs.readFile(file);fail=true;const failure=await handlers['video:polish'](event,p.id,[]);assert.equal(failure.ok,false);assert.deepEqual(await fs.readFile(file),success);assert.equal((await call('video:get',p.id)).project.version,repeated.version);
 // Save a shifted, shorter title with manual style/text/color edits, then inspect encoded frames.
 const editedTitle={...repeated.visualOverlays.find(item=>item.type==='title'),text:'探索之旅',subtitle:'向更远处出发',style:'cinema',position:'center',accent:'#83c9eb',start:1,end:2.5};
 const edited=(await call('video:save',p.id,{visualOverlays:[editedTitle]})).project;
 assert.deepEqual(edited.visualOverlays,[editedTitle]);assert.equal(edited.version,repeated.version+1);assert.equal(edited.polish.title.title,'探索之旅');
 const invalid=await handlers['video:save'](event,p.id,{visualOverlays:[{...editedTitle,text:''}]});assert.equal(invalid.ok,false);
 await call('video:render',p.id,[]);
 assert(whitePixels(.5)<20,'title must not appear before edited start');assert(whitePixels(1.8)>500,'edited title must render');assert(whitePixels(3)<20,'title must disappear after edited end');
 const reopened=(await call('video:get',p.id)).project;assert.deepEqual(reopened.visualOverlays,[editedTitle]);
 await call('video:save',p.id,{visualOverlays:[],audioMode:'keep'});await call('video:render',p.id,[]);
 assert(whitePixels(1.8)<20,'deleted title must not be re-created');assert.equal((await call('video:get',p.id)).project.polish.title.enabled,false);

 const restored=(await call('video:restore-original',p.id)).project;assert.equal(restored.polish,undefined);assert.equal(restored.audioClips.length,0);assert.deepEqual(await fs.readFile(file),before);
 console.log('PASS: title styles, portrait, encoded animated title across cuts, editable title timing/style, persisted edits and deletion, no generated audio, failure rollback and restore');app.exit(0)
}catch(e){console.error(e);app.exit(1)}})
