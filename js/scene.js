(() => {
  'use strict';
  const g=window.portfolioGeometry;
  const renderers=window.portfolioRenderer;
  let canvas=document.getElementById('world-canvas');
  const world=canvas.parentElement;
  const toggle=document.querySelector('.motion-toggle');
  const sections=g.chapters.map(ch=>document.querySelector(ch.anchor));
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const clamp=v=>Math.max(0,Math.min(1,v));
  const mix=(a,b,t)=>a+(b-a)*t;
  let anchors=[], draw, fallback=false, frame=0, previous=0, elapsed=0, dpr=1;
  let scroll=window.scrollY, pointerX=0, pointerY=0, lookX=0, lookY=0;
  let paused=false, lastState=null, selectedProject=0;

  function matrix(yaw,pitch,roll) {
    const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch),cr=Math.cos(roll),sr=Math.sin(roll);
    return [cr*cy-sr*sp*sy,sr*cy+cr*sp*sy,-cp*sy,-sr*cp,cr*cp,sp,
      cr*sy+sr*sp*cy,sr*sy-cr*sp*cy,cp*cy];
  }

  function measure() {
    const max=Math.max(1,document.documentElement.scrollHeight-innerHeight);
    anchors=sections.map((el,i)=>i===0?0:Math.min(max,el.getBoundingClientRect().top+scrollY-innerHeight*.13));
    dpr=Math.min(window.devicePixelRatio||1,innerWidth<720?1.25:1.5);
    if(fallback) dpr=Math.min(dpr,1.15);
    const w=Math.round(canvas.clientWidth*dpr),h=Math.round(canvas.clientHeight*dpr);
    if(canvas.width!==w || canvas.height!==h) { canvas.width=w; canvas.height=h; }
    request();
  }

  function compose() {
    let a=0;
    while(a<anchors.length-1 && scroll>=anchors[a+1]) a++;
    let b=Math.min(a+1,anchors.length-1);
    const remaining=anchors[b]-scroll;
    const range=Math.min(innerHeight*1.22,anchors[b]-anchors[a]);
    let t=range>0?clamp(1-remaining/range):0;
    if(reduced.matches) { a=t>.5?b:a; b=a; t=0; }
    const from=g.chapters[a],to=g.chapters[b];
    const ease=t*t*(3-2*t), arc=Math.sin(Math.PI*ease);
    const local=reduced.matches?0:(scroll-anchors[a])/innerHeight;
    const end=b===a?document.documentElement.scrollHeight-innerHeight:anchors[b];
    const duration=(end-anchors[a])/innerHeight;
    // The camera's within-section orbit eases back to the next chapter's exact pose.
    const dolly=Math.sin(Math.PI*clamp(local/Math.max(.1,duration)));
    const bank=reduced.matches?0:Math.tanh((scrollY-scroll)/innerHeight*2.4);
    const time=reduced.matches?0:elapsed;
    const yaw=mix(from.yaw,to.yaw,ease)+dolly*.70+arc*.54+Math.sin(time*.19)*.17+lookX*.13;
    const pitch=mix(from.pitch,to.pitch,ease)+dolly*.18+Math.sin(time*.23)*.07+lookY*.10;
    const roll=mix(from.roll,to.roll,ease)+arc*.24+bank*.12+Math.sin(time*.18)*.065;
    const mobile=innerWidth<760;
    const distance=mix(from.distance,to.distance,ease)-arc*1.85-dolly*.45-Math.abs(bank)*.55+(mobile?2.75:0);
    let x=mix(from.origin,to.origin,ease)+Math.sin(time*.13)*.018;
    let y=-.015+.11*dolly;
    if(mobile) {
      x=.30+.12*Math.sin(ease*Math.PI);
      y=a===0?mix(.51,.34,ease):.34;
    }
    return {a,b,t,matrix:matrix(yaw,pitch,roll),aspect:canvas.width/Math.max(1,canvas.height),
      distance,x,y,time,travel:reduced.matches?0:scroll/innerHeight,
      dark:document.documentElement.dataset.theme==='dark'?1:0,dpr,selectedProject};
  }

  function tick(now) {
    frame=0;
    if(document.hidden || !draw) return;
    const dt=previous?Math.min((now-previous)/1000,.12):0;
    // Limit the CPU fallback, while retaining exact scroll destinations.
    if(fallback && !paused && !reduced.matches && previous && dt<1/30) { request(); return; }
    previous=now;
    if(!paused && !reduced.matches) elapsed+=dt;
    const follow=1-Math.exp(-dt*13);
    scroll=previous && !reduced.matches?mix(scroll,scrollY,follow):scrollY;
    if(Math.abs(scroll-scrollY)<.3) scroll=scrollY;
    lookX=reduced.matches?0:mix(lookX,pointerX,follow);
    lookY=reduced.matches?0:mix(lookY,pointerY,follow);
    const state=paused && lastState?{...lastState,aspect:canvas.width/Math.max(1,canvas.height),
      dark:document.documentElement.dataset.theme==='dark'?1:0,dpr}:compose();
    draw(state);
    lastState=state;
    world.classList.add('is-live');
    if(!paused && !reduced.matches) request();
  }
  function request() {
    if(!frame && !document.hidden && draw) frame=requestAnimationFrame(tick);
  }
  function syncToggle() {
    toggle.hidden=reduced.matches || !draw;
    toggle.setAttribute('aria-pressed',String(paused));
    toggle.setAttribute('aria-label',paused?'Resume background animation':'Pause background animation');
    toggle.title=toggle.getAttribute('aria-label');
    document.documentElement.classList.toggle('motion-paused',paused);
  }
  function useFallback() {
    canvas.replaceWith(canvas=canvas.cloneNode(false));
    fallback=true;
    draw=renderers.canvasScene(canvas);
    syncToggle(); measure();
  }
  try { draw=renderers.webGL(canvas); } catch(error) { console.warn('3D renderer unavailable:',error); }
  if(!draw) useFallback();
  else canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();useFallback();},{once:true});
  if(!draw) return;
  toggle.addEventListener('click',()=>{paused=!paused;previous=0;syncToggle();request();});
  window.addEventListener('pointermove',e=>{
    if(e.pointerType!=='mouse') return;
    pointerX=e.clientX/innerWidth*2-1; pointerY=e.clientY/innerHeight*2-1;
  },{passive:true});
  document.addEventListener('pointerleave',()=>{pointerX=pointerY=0;});
  window.addEventListener('scroll',request,{passive:true});
  window.addEventListener('resize',measure);
  window.addEventListener('pageshow',()=>{scroll=scrollY;measure();});
  document.addEventListener('projectfilterchange',measure);
  document.addEventListener('projectscenechange',e=>{selectedProject=e.detail;request();});
  document.addEventListener('themechange',request);
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden) {cancelAnimationFrame(frame);frame=0;previous=0;}
    else request();
  });
  reduced.addEventListener('change',()=>{paused=false;previous=0;scroll=scrollY;syncToggle();request();});
  if('ResizeObserver' in window) {
    const observer=new ResizeObserver(measure);
    sections.forEach(el=>observer.observe(el));
    observer.observe(document.body);
  }
  measure();syncToggle();
})();
