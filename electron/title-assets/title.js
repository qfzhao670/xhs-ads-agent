/* Deterministic, frame-addressable title renderer. All geometry uses a 1280-wide canvas. */
const canvas = document.getElementById('canvas'); const ctx = canvas.getContext('2d');
const clamp = n => Math.max(0, Math.min(1, n));
const ease = n => 1 - Math.pow(1 - clamp(n), 3);
const rise = (t, delay = 0, speed = .65) => ease((t - delay) / speed);
function text(value, x, y, size, font = 'Poem', color = '#fff', align = 'center') {
  ctx.font = `${size}px ${font}`; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillText(value, x, y);
}
function line(x1,y1,x2,y2,p,color,width=2) { ctx.beginPath();ctx.strokeStyle=color;ctx.lineWidth=width;ctx.moveTo(x1,y1);ctx.lineTo(x1+(x2-x1)*p,y1+(y2-y1)*p);ctx.stroke(); }
function letterRun(value, x, y, size, t, font, gap=5, reveal=false) {
 const chars=[...value]; const advance=size+gap; const start=x-(chars.length-1)*advance/2;
 chars.forEach((char,i)=>{const p=rise(t,.15+i*.075,.65);ctx.save();ctx.globalAlpha*=p;ctx.translate(start+i*advance,y+(1-p)*25);if(reveal){ctx.beginPath();ctx.rect(-size*.7,-size*.7,size*1.4,size*1.4*p);ctx.clip()}text(char,0,0,size,font);ctx.restore()});
}
window.prepareTitle = async () => { await Promise.all([document.fonts.load('100px Brush'),document.fonts.load('100px Poem')]); await document.fonts.ready;return document.fonts.check('100px Brush')&&document.fonts.check('100px Poem') };
// A quiet editorial system: typography, a single accent, and local contrast only.
function drawEditorial(config, time, h, portrait) {
 const label=config.variant==='label', outro=config.variant==='outro';
 const enter=ease(time/.55), leave=ease((config.duration-time)/.4);
 const opacity=enter*leave, accent=config.accent||'#a9ddd8';
 const font='"PingFang SC", "Microsoft YaHei", sans-serif';
 const x=label?108:640;
 const y=label?(config.position==='top'?h*.19:config.position==='center'?h*.5:h*.79):(config.position==='top'?h*.27:config.position==='bottom'?h*.72:h*.5);
 const size=label?(portrait?65:48):outro?76:Math.min(portrait?126:106,920/Math.max(1,[...config.title].length));
 const veil=ctx.createRadialGradient(label?380:640,y,20,label?380:640,y,label?520:690);
 veil.addColorStop(0,`rgba(8,18,25,${label?.52:.38})`);veil.addColorStop(1,'rgba(8,18,25,0)');
 ctx.globalAlpha=opacity;ctx.fillStyle=veil;ctx.fillRect(0,0,1280,h);
 ctx.save();ctx.translate(0,(1-enter)*16);ctx.globalAlpha=opacity;
 ctx.shadowColor='rgba(0,0,0,.3)';ctx.shadowBlur=14;ctx.shadowOffsetY=2;
 if(label){
   ctx.fillStyle=accent;ctx.fillRect(76,y-size*.48,3,size*.96*enter);
   text(config.title,x,y,size,font,'#f7faf9','left');
 }else{
   const chars=[...config.title],gap=outro?7:9,advance=size+gap;
   const start=640-(chars.length-1)*advance/2;
   chars.forEach((char,i)=>{ctx.save();ctx.globalAlpha*=rise(time,i*.035,.48);text(char,start+i*advance,y,size,font,'#f7faf9');ctx.restore()});
   ctx.shadowBlur=0;ctx.shadowOffsetY=0;
   line(610,y-size*.92,670,y-size*.92,enter,accent,3);
   if(config.subtitle){ctx.globalAlpha*=rise(time,.18,.5);text(config.subtitle,640,y+size*.85,portrait?34:27,font,'#e0e8e7')}
   if(outro)line(570,y+size*.85,710,y+size*.85,enter,'rgba(255,255,255,.5)',1);
 }
 ctx.restore();ctx.globalAlpha=1;
}
window.drawTitle = (config, time, width, height, encode = true) => {
 canvas.width=width;canvas.height=height;const scale=width/1280;const h=height/scale;ctx.scale(scale,scale);ctx.clearRect(0,0,1280,h);
 if(time<0||time>=config.duration)return encode ? canvas.toDataURL('image/png') : null;
 if(['kinetic','pop','ink','neon','cinema'].includes(config.style)){window.paintMotionDesign(config,time,h,height>width);return encode ? canvas.toDataURL('image/png') : null}
 if(config.style==='editorial'||config.variant){drawEditorial(config,time,h,height>width);return encode ? canvas.toDataURL('image/png') : null}
 const speed=Math.max(1,2.8/config.duration); time*=speed;
 const d=config.duration*speed; const out=ease((d-time)/.55);
 const portrait=height>width;const y=h*(config.position==='top'?.27:config.position==='bottom'?.68:.5); const title=config.title; const subtitle=config.subtitle; const accent=config.accent||'#f4d08c';
 // A local contrast veil protects white lettering without flattening the whole image.
 const veil=ctx.createRadialGradient(640,y,20,640,y,portrait?560:600);veil.addColorStop(0,'rgba(8,18,29,.38)');veil.addColorStop(1,'rgba(8,18,29,0)');ctx.globalAlpha=rise(time)*out;ctx.fillStyle=veil;ctx.fillRect(0,0,1280,h);
 ctx.globalAlpha=out;ctx.save();ctx.translate(0,-12*(1-out));ctx.shadowColor='rgba(5,12,24,.38)';ctx.shadowBlur=12;ctx.shadowOffsetY=3;
 const size=Math.min(portrait?150:132,920/Math.max([...title].length,1));
 if(config.style==='youth') {
   const p=rise(time,.08);const w=Math.min(960,Math.max(400,[...title].length*size+80));
   ctx.save();ctx.translate(640,y);ctx.rotate(-.055);ctx.translate((1-p)*-100,0);ctx.globalAlpha*=p;
   ctx.fillStyle=accent;ctx.fillRect(-w/2-14,-size*.7+13,w*p,size*1.38);ctx.fillStyle='#f7f6ed';ctx.fillRect(-w/2,-size*.7,w*p,size*1.38);ctx.restore();
   ctx.save();ctx.translate(640,y);ctx.rotate(-.055);ctx.shadowBlur=0;ctx.shadowOffsetY=0;ctx.fillStyle='#133f62';
   // Render letters separately so the baseline settles in a lively stagger.
   [...title].forEach((c,i)=>{const q=rise(time,.22+i*.06);ctx.save();ctx.globalAlpha*=q;ctx.translate((i-([...title].length-1)/2)*size,18*(1-q));text(c,0,0,size,'Brush','#174b70');ctx.restore()});ctx.restore();
   ctx.save();ctx.globalAlpha*=rise(time,.6);text(subtitle,640,y+size*.95,portrait?32:26,'Poem');ctx.restore();
   ctx.shadowBlur=0;line(370,y-size*.95,530,y-size*1.05,rise(time,.45),accent,5);line(750,y+size*1.35,920,y+size*1.25,rise(time,.6),accent,4);
 } else if(config.style==='brush') {
   const chars=[...title];const rows=portrait&&chars.length>4?[chars.slice(0,Math.ceil(chars.length/2)).join(''),chars.slice(Math.ceil(chars.length/2)).join('')]:[title];
   rows.forEach((row,i)=>letterRun(row,640+(i?35:-10),y+(i-(rows.length-1)/2)*170,size*1.15,time-i*.18,'Brush',3,true));
   const bottom=y+(rows.length-1)*85+size*.85;ctx.shadowBlur=0;
   line(420,bottom,860,bottom,rise(time,.6),accent,2);ctx.save();ctx.globalAlpha*=rise(time,.8);text(subtitle,640,bottom+43,portrait?32:26);ctx.restore();
   ctx.save();ctx.globalAlpha*=rise(time,.85);ctx.translate(640+Math.min(440,chars.length*size/2+22),y-size*.85);ctx.rotate(.08);ctx.strokeStyle='#d95b4d';ctx.lineWidth=3;ctx.strokeRect(-16,-26,32,52);text('记',0,0,23,'Poem','#f2ac9e');ctx.restore();
 } else if(config.style==='city') {
   const chars=[...title];const count=chars.length;const cell=Math.min(210,960/count);const left=640-count*cell/2;
   chars.forEach((char,i)=>{const p=rise(time,i*.1);const x=left+i*cell;ctx.save();ctx.globalAlpha*=p;ctx.fillStyle='rgba(10,29,48,.24)';ctx.fillRect(x+4,y-size*.85,cell-8,(size*1.85)*p);line(x+cell,y-size*.85,x+cell,y+size,p,'rgba(255,255,255,.55)',1);ctx.beginPath();ctx.rect(x,y-size,cell,size*2);ctx.clip();text(char,x+cell/2,y+45*(1-p),Math.min(size,cell*.82),'Poem');ctx.restore()});
   ctx.save();ctx.globalAlpha*=rise(time,.65);text(subtitle,640,y+size*1.38,portrait?32:26);ctx.restore();line(left,y-size*1.1,left+count*cell,y-size*1.1,rise(time,.3),accent,3);
 } else {
   const chars=[...title]; const lead=chars.shift()||'';const rest=chars.join('');const leadSize=portrait?210:190;const smallSize=Math.min(78,700/Math.max(1,chars.length));const total=leadSize+24+chars.length*(smallSize+8);const left=640-total/2;
   ctx.save();ctx.globalAlpha*=rise(time,.05,1);text(lead,left+leadSize/2,y,leadSize,'Poem');ctx.restore();
   if(rest)letterRun(rest,left+leadSize+24+(chars.length-1)*(smallSize+8)/2,y+28,smallSize,time-.2,'Poem',8);
   line(560,y+128,720,y+128,rise(time,.6),accent,2);ctx.save();ctx.globalAlpha*=rise(time,.85);text(subtitle,640,y+175,portrait?32:26);ctx.restore();
 }
 ctx.restore();return encode ? canvas.toDataURL('image/png') : null;
};
