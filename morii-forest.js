/* Morii forest opening + focus-mode transition. One canvas scene, timeline runs 0..8 units. */
(function(){
'use strict';
var TAU=6.2832,busy=false,ac=null,master,noise;
function cl(x){return x<0?0:x>1?1:x}function seg(u,a,b){return cl((u-a)/(b-a))}function sm(x){return x*x*(3-2*x)}
function eo(x){return 1-Math.pow(1-x,3)}function ob(x){return 1+2.4*Math.pow(x-1,3)+1.4*Math.pow(x-1,2)}
function reduced(){return window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches}
function muted(){try{return state.settings.sound===false}catch(e){return false}}
function audio(){
  if(muted())return false;
  try{if(!ac){ac=new(window.AudioContext||window.webkitAudioContext)();var cp=ac.createDynamicsCompressor();cp.threshold.value=-18;cp.ratio.value=4;cp.connect(ac.destination);
    master=ac.createGain();master.connect(cp);noise=ac.createBuffer(1,ac.sampleRate*2,ac.sampleRate);var d=noise.getChannelData(0),l=0;for(var i=0;i<d.length;i++){l=l*.96+(Math.random()*2-1)*.04;d[i]=l*4;}}
    if(ac.state!=='running')ac.resume();master.gain.cancelScheduledValues(ac.currentTime);master.gain.value=.9;}catch(e){ac=null}
  return !!ac&&ac.state==='running';
}
function note(f,at,v,d,f2){var t=ac.currentTime+at,o=ac.createOscillator(),g=ac.createGain();o.frequency.setValueAtTime(f,t);if(f2)o.frequency.exponentialRampToValueAtTime(f2,t+d);
  g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(v,t+.012);g.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(g);g.connect(master);o.start(t);o.stop(t+d+.05);}
function wood(f,at,v){note(f,at,v,1.1);note(f*3.93,at,v*.16,.18);}
function wind(at,d,v,f0,f1){var t=ac.currentTime+at,s=ac.createBufferSource(),b=ac.createBiquadFilter(),g=ac.createGain();s.buffer=noise;s.loop=true;b.type='bandpass';b.Q.value=.7;
  b.frequency.setValueAtTime(f0,t);b.frequency.linearRampToValueAtTime(f1,t+d);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+d*.45);g.gain.linearRampToValueAtTime(0,t+d);s.connect(b);b.connect(g);g.connect(master);s.start(t);s.stop(t+d+.05);}
function score(sp){ /* sp = timeline units per second */
  function s(u){return u/sp}
  wind(0,s(7),.22,350,900);
  [392,440,523.25,587.33,659.25,783.99].forEach(function(f,i){wood(f,s(1+i*.34),.17);});
  [2.4,2.65,5.6].forEach(function(u){note(2300,s(u),.045,.13,3300);note(2900,s(u)+.14,.035,.1,2500);});
  [523.25,659.25,783.99,1046.5].forEach(function(f,i){note(f,s(4)+i*.07,.09,2.2);});
  wind(s(6.3),s(1.7),.4,500,2600);
}
function leaf(c,len){c.beginPath();c.moveTo(0,0);c.bezierCurveTo(len*.25,-len*.36,len*.72,-len*.3,len,0);c.bezierCurveTo(len*.72,len*.3,len*.25,len*.36,0,0);c.closePath();}
function sprite(col){var k=document.createElement('canvas');k.width=128;k.height=80;var c=k.getContext('2d');c.translate(4,40);c.fillStyle=col;leaf(c,120);c.fill();c.strokeStyle='rgba(241,239,230,.32)';c.lineWidth=2;c.beginPath();c.moveTo(4,0);c.lineTo(104,0);c.stroke();return k;}
function scene(o){
  var cv=document.createElement('canvas');cv.setAttribute('aria-hidden','true');
  cv.style.cssText='position:fixed;inset:0;width:100%;height:100%;z-index:2147483000;touch-action:none';document.body.appendChild(cv);
  var c=cv.getContext('2d'),W,H,D,CX,CY,R,bg,edge,trees,flies=[],fall=[],u=0,last=null,covered=false,tap=0,i;
  var sprites=['#8A9A79','#657957','#3F6348','#B98F52'].map(sprite);
  var img=null;if(o.img){img=new Image();img.src=o.img;}
  function layout(){
    D=Math.min(window.devicePixelRatio||1,1.5);W=cv.width=Math.round(innerWidth*D);H=cv.height=Math.round(innerHeight*D);CX=W/2;CY=H*.42;R=Math.min(W*.31,H*.19);
    bg=c.createLinearGradient(0,0,0,H);[[0,'#0B100C'],[.14,'#0F1812'],[.42,'#1C2E21'],[.7,'#132018'],[.9,'#0B100C'],[1,'#0B100C']].forEach(function(q){bg.addColorStop(q[0],q[1]);});
    edge=c.createLinearGradient(0,0,0,H);[[0,1],[.05,1],[.14,0],[.84,0],[.93,1],[1,1]].forEach(function(q){edge.addColorStop(q[0],'rgba(11,16,12,'+q[1]+')');});
    /* pine layers, drawn once */
    trees=[['#16261B',.73,.17],['#112016',.8,.14],['#0D1811',.87,.11]].map(function(t){var k=document.createElement('canvas');k.width=W;k.height=H;var x=k.getContext('2d');x.fillStyle=t[0];
      var step=W/9;for(var n=-1;n<11;n++){var px=n*step+Math.random()*step*.6,base=H*t[1],h=H*t[2]*(.6+Math.random()*.6),w=h*.34;
        for(var j=0;j<4;j++){var y=base-h+j*h*.2,ww=w*(.4+j*.2);x.beginPath();x.moveTo(px,y);x.lineTo(px+ww,y+h*.34);x.lineTo(px-ww,y+h*.34);x.fill();}x.fillRect(px-w*.08,base-h*.1,w*.16,h*.1);}
      x.fillRect(0,H*t[1]-2,W,H);return k;});
    flies=[];for(i=0;i<34;i++)flies.push({x:Math.random()*W,y:H*(.14+Math.random()*.68),p:Math.random()*TAU,r:(1+Math.random()*1.8)*D});
    fall=[];for(i=0;i<14;i++)fall.push({x:Math.random()*W,y:Math.random(),v:.025+Math.random()*.04,p:Math.random()*TAU,z:(14+Math.random()*16)*D,k:i%4});
  }
  layout();window.addEventListener('resize',layout);
  if(audio())score(o.speed);else if(ac&&!muted()){var wake=function(){ac.resume().then(function(){if(u<3)score(o.speed);});cv.removeEventListener('pointerdown',wake);};cv.addEventListener('pointerdown',wake);}
  cv.addEventListener('pointerup',function(){var n=Date.now();if(n-tap<420&&u<6.4&&(covered||!o.onCover)){u=6.4;if(ac)master.gain.setTargetAtTime(0,ac.currentTime,.25);}tap=n;});
  function end(){window.removeEventListener('resize',layout);cv.remove();if(o.done)o.done();}
  function draw(){
    c.clearRect(0,0,W,H);c.save();
    if(o.from&&u<1){c.beginPath();c.arc(o.from[0]*D,o.from[1]*D,sm(u)*Math.hypot(W,H),0,TAU);c.clip();}
    c.fillStyle=bg;c.fillRect(0,0,W,H);
    var out=seg(u,6.4,8),z=1+seg(u,0,6.4)*.04+sm(out)*.3;c.save();c.translate(CX,CY);c.scale(z,z);c.translate(-CX,-CY);
    /* light rays */
    for(i=0;i<4;i++){var sx=CX+(i-1.5)*W*.09,ex=CX+(i-1.5)*W*.42+Math.sin(u*.6+i)*W*.04;var g=c.createLinearGradient(0,H*.08,0,H*.75);
      g.addColorStop(0,'rgba(226,214,160,0)');g.addColorStop(.35,'rgba(226,214,160,'+.075*seg(u,.2,2)+')');g.addColorStop(1,'rgba(226,214,160,0)');c.fillStyle=g;c.beginPath();c.moveTo(sx-W*.02,H*.08);c.lineTo(sx+W*.02,H*.08);c.lineTo(ex+W*.1,H*.75);c.lineTo(ex-W*.1,H*.75);c.fill();}
    for(i=0;i<3;i++){var tp=eo(seg(u,.2+i*.35,2.6+i*.35));c.globalAlpha=tp;c.drawImage(trees[i],0,(1-tp)*H*.07*(i+1));}
    /* wreath of leaves unfurling from the bottom up both sides */
    var N=18;for(var side=-1;side<=1;side+=2){
      c.globalAlpha=1;c.strokeStyle='rgba(138,154,121,.55)';c.lineWidth=1.6*D;var grow=sm(seg(u,.7,3.2));
      if(grow){c.beginPath();c.arc(CX,CY,R,Math.PI/2,Math.PI/2+side*grow*2.75,side<0);c.stroke();}
      for(i=0;i<N;i++){var p=seg(u,.8+i*.125,1.6+i*.125);if(!p)continue;var a=Math.PI/2+side*(.12+i/N*2.65),len=R*(.36-i*.008)*ob(p),io=i%2?1:-1;
        c.save();c.translate(CX+Math.cos(a)*R,CY+Math.sin(a)*R);c.rotate(a+side*Math.PI/2-side*io*.62+Math.sin(u*1.3+i)*.05);c.globalAlpha=cl(p*1.4);c.drawImage(sprites[i%7===3?3:(i+(side>0?1:0))%3],0,-len*.31,len,len*.62);c.restore();}}
    c.globalAlpha=1;
    var glow=c.createRadialGradient(CX,CY,0,CX,CY,R*1.3);glow.addColorStop(0,'rgba(185,170,110,'+.24*seg(u,1.4,3.4)+')');glow.addColorStop(1,'rgba(185,170,110,0)');c.fillStyle=glow;c.fillRect(CX-R*1.3,CY-R*1.3,R*2.6,R*2.6);
    var cp=seg(u,2,3.3);if(cp){c.globalAlpha=cl(cp*1.3);var s=R*.95*ob(cp);
      if(img&&img.complete&&img.naturalWidth){c.save();c.beginPath();c.arc(CX,CY,s/2,0,TAU);c.clip();c.drawImage(img,CX-s/2,CY-s/2,s,s);c.restore();}
      else if(o.glyph){c.fillStyle='#F1EFE6';c.textAlign='center';c.textBaseline='middle';c.font='500 '+s*.7+'px "Noto Serif JP",serif';c.fillText(o.glyph,CX,CY);}}
    for(i=0;i<fall.length;i++){var f=fall[i],y=(f.y+u*f.v)%1;c.save();c.globalAlpha=.6*seg(u,1.5,2.5)*Math.sin(Math.PI*y);c.translate(f.x+Math.sin(u*1.2+f.p)*30*D,H*(.1+y*.76));c.rotate(f.p+u*.7);c.scale(1,.35+.65*Math.abs(Math.cos(u+f.p)));c.drawImage(sprites[f.k],-f.z/2,-f.z*.31,f.z,f.z*.62);c.restore();}
    for(i=0;i<flies.length;i++){var q=flies[i],fx=q.x+Math.sin(u*.8+q.p)*22*D,fy=q.y+Math.cos(u*.6+q.p*2)*16*D,al=seg(u,.3,1.8)*(.45+.55*Math.sin(u*2.6+q.p));if(al<0)al=0;
      c.fillStyle='#E8D58A';c.globalAlpha=al*.18;c.beginPath();c.arc(fx,fy,q.r*4,0,TAU);c.fill();c.globalAlpha=al;c.beginPath();c.arc(fx,fy,q.r,0,TAU);c.fill();}
    c.globalAlpha=1;c.restore();c.fillStyle=edge;c.fillRect(0,0,W,H);
    var name=o.title,fs=Math.min(W*(name.length>6?.085:.13),56*D),ty=CY+R+fs*1.15;c.textAlign='center';c.textBaseline='middle';c.fillStyle='#F1EFE6';c.font='600 '+fs+'px "Cormorant Garamond",Georgia,serif';
    var gap=fs*.16,tw=0,ws=[];for(i=0;i<name.length;i++){ws[i]=c.measureText(name[i]).width;tw+=ws[i]+gap;}var x=CX-(tw-gap)/2;
    for(i=0;i<name.length;i++){var lp=eo(seg(u,3.6+i*.13,4.5+i*.13));c.globalAlpha=lp*(1-seg(u,6.2,6.7));c.fillText(name[i],x+ws[i]/2,ty+(1-lp)*14*D);x+=ws[i]+gap;}
    if(o.hint){c.globalAlpha=.75*seg(u,5,5.6)*(1-seg(u,6.2,6.5));c.font='600 '+12*D+'px "DM Sans",sans-serif';c.fillStyle='#B7B3A5';c.fillText('ketuk 2× untuk melewati',CX,H*.875);}
    c.globalAlpha=1;c.restore();
    if(out){var hr=sm(out)*(Math.hypot(W/2,H-CY)+170*D)-150*D,h=c.createRadialGradient(CX,CY,Math.max(hr,0),CX,CY,hr+150*D+1);h.addColorStop(0,'#000');h.addColorStop(1,'rgba(0,0,0,0)');c.globalCompositeOperation='destination-out';c.fillStyle=h;c.fillRect(0,0,W,H);c.globalCompositeOperation='source-over';}
  }
  function frame(now){
    try{if(last!==null)u+=Math.min((now-last)/1000,.05)*o.speed;last=now;
      if(o.onCover&&!covered&&u>=1.05){covered=true;o.onCover();}
      draw();if(u<8)requestAnimationFrame(frame);else end();
    }catch(e){console.warn('Morii scene',e);if(o.onCover&&!covered)o.onCover();end();}
  }
  requestAnimationFrame(frame);
}
/* opening: 8 seconds */
if(!reduced())scene({speed:1,title:'Morii',img:'./icons/morii-logo.png',hint:true,done:function(){window.dispatchEvent(new Event('mofira:intro-end'));}});
/* mode change from the header menu: 4 seconds */
var MODES={kanji:['漢','Kanji'],vocabulary:['語','Kosakata'],dokkai:['読','Dokkai']};
function install(){
  var original=window.setFocusMode;if(typeof original!=='function'||original.__morii)return;
  function wrapped(type){
    var self=this,args=arguments,e=window.event,current='';try{current=state.settings.focusMode}catch(_){}
    var menu=e&&e.target&&e.target.closest&&e.target.closest('#focusModeMenu');
    if(!menu||!MODES[type]||type===current||reduced())return original.apply(self,args);
    if(busy)return;busy=true;var r=document.getElementById('focusModeButton').getBoundingClientRect();
    scene({speed:2,title:MODES[type][1],glyph:MODES[type][0],from:[r.left+r.width/2,r.top+r.height/2],onCover:function(){original.apply(self,args);},done:function(){busy=false;}});
  }
  wrapped.__morii=true;window.setFocusMode=wrapped;
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install,{once:true});else install();
})();
