import * as THREE from 'three';

// Playable client-side battle prototype. Network-authoritative combat/replication is a separate server phase.
export function createBattleScene({ env = 'day', onExit = () => {} } = {}) {
  const canvas = document.createElement('canvas');
  canvas.id = 'battleStage';
  canvas.className = 'battle-stage';
  document.body.append(canvas);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true;
  const scene = new THREE.Scene();
  const snow = env === 'snow';
  scene.background = new THREE.Color(snow ? 0xb8d3e8 : env === 'night' ? 0x10172d : 0x91c7ed);
  scene.fog = new THREE.Fog(scene.background, 45, 190);
  const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.1, 500);
  const hemi = new THREE.HemisphereLight(0xddeeff, 0x65704b, 2.1); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff0d5, 2.2); sun.position.set(-40, 70, 30); sun.castShadow = true; scene.add(sun);
  const groundMat = new THREE.MeshStandardMaterial({ color: snow ? 0xeaf3fa : 0x496b3b, roughness: 1 });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), groundMat); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  const mat = (color, roughness = .9) => new THREE.MeshStandardMaterial({ color, roughness });
  const buildingMat = mat(snow ? 0x899eae : 0x9a805e), roofMat = mat(snow ? 0xf4f8fc : 0x51483b), trunkMat = mat(0x57412d), leafMat = mat(snow ? 0xd9e8f2 : 0x244b2c);
  const colliders = [];
  function building(x,z,w=9,d=7) {
    const g = new THREE.Group(); const body = new THREE.Mesh(new THREE.BoxGeometry(w,4,d),buildingMat); body.position.y=2; body.castShadow=true; body.receiveShadow=true; g.add(body);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w,d)*.72,2.6,4),roofMat); roof.rotation.y=Math.PI/4; roof.position.y=5.1; roof.castShadow=true; g.add(roof);
    g.position.set(x,0,z); scene.add(g); colliders.push({x,z,r:Math.max(w,d)*.58});
  }
  function tree(x,z) { const t=new THREE.Group(); const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.35,.55,3,7),trunkMat); trunk.position.y=1.5; t.add(trunk); const crown=new THREE.Mesh(new THREE.ConeGeometry(2.2,6,7),leafMat); crown.position.y=5; crown.castShadow=true; t.add(crown); t.position.set(x,0,z); scene.add(t); }
  for (const p of [[-32,-28],[28,-32],[-30,30],[31,28],[0,-48],[48,0],[-48,0],[0,48]]) building(...p);
  for (let i=0;i<95;i++){ const a=i*2.399, r=24+(i%13)*4; const x=Math.cos(a)*r,z=Math.sin(a)*r; if (Math.abs(x)<18&&Math.abs(z)<18) continue; tree(x,z); }
  // Roads and frozen pond / central loot district
  const road = new THREE.Mesh(new THREE.PlaneGeometry(13,190),mat(snow?0xaabac8:0x5a5c55)); road.rotation.x=-Math.PI/2; road.position.set(0,.025,0); scene.add(road);
  const pond = new THREE.Mesh(new THREE.CircleGeometry(13,48),mat(snow?0x9bd4ef:0x547c8a,.25)); pond.rotation.x=-Math.PI/2; pond.position.set(38,.04,-35); scene.add(pond);
  // Airplane, player and parachute
  const plane = new THREE.Group(); const fus = new THREE.Mesh(new THREE.CapsuleGeometry(1.15,11,5,10),mat(0x4c5965)); fus.rotation.z=Math.PI/2; plane.add(fus);
  const wing=new THREE.Mesh(new THREE.BoxGeometry(3,0.28,19),mat(0x8796a4)); plane.add(wing); const tail=new THREE.Mesh(new THREE.BoxGeometry(2,0.25,5),mat(0x8796a4)); tail.position.x=-5.4; plane.add(tail); plane.position.set(0,42,65); scene.add(plane);
  const player=new THREE.Group(); const body=new THREE.Mesh(new THREE.CapsuleGeometry(.55,1.1,4,8),mat(0x293a49)); body.position.y=1.15; body.castShadow=true; player.add(body);
  const head=new THREE.Mesh(new THREE.SphereGeometry(.36,12,10),mat(0xc68e63)); head.position.y=2.05; player.add(head);
  const gun=new THREE.Mesh(new THREE.BoxGeometry(.16,.16,1.2),mat(0x20252a)); gun.position.set(.45,1.35,-.45); player.add(gun); scene.add(player);
  const chute=new THREE.Group(); const canopy=new THREE.Mesh(new THREE.SphereGeometry(3.8,18,8,0,Math.PI*2,0,Math.PI/2),mat(0xe13b39)); canopy.scale.y=.45; canopy.position.y=4.6; chute.add(canopy);
  for(let i=0;i<8;i++){const line=new THREE.Mesh(new THREE.CylinderGeometry(.018,.018,4.7,4),mat(0x333333));line.position.set(Math.cos(i*Math.PI/4)*2,2.25,Math.sin(i*Math.PI/4)*2);chute.add(line);} chute.visible=false; player.add(chute);
  // Loot pickups and practice targets
  const loot=[]; for(let i=0;i<18;i++){const x=(Math.random()-.5)*100,z=(Math.random()-.5)*100;const m=new THREE.Mesh(new THREE.BoxGeometry(.8,.45,.55),mat(i%3===0?0xe5b52e:0x4d8eaa));m.position.set(x,.35,z);m.userData.kind=i%3===0?'medkit':'ammo';scene.add(m);loot.push(m);}
  const targets=[]; for(let i=0;i<7;i++){const t=new THREE.Group();const torso=new THREE.Mesh(new THREE.CapsuleGeometry(.45,.9,3,7),mat(0x8b3535));torso.position.y=1;const h=new THREE.Mesh(new THREE.SphereGeometry(.28,8,8),mat(0xc18a66));h.position.y=1.9;t.add(torso,h);t.position.set((i-3)*12,0,-28-(i%2)*13);scene.add(t);targets.push({root:t,hp:100});}
  let phase='plane', altitude=42, health=100, ammo=30, kills=0, yaw=0, pitch=0, fireAt=0, alive=true, parachute=false, elapsed=0, zoneRadius=100;
  const keys=new Set(), joy={x:0,y:0};
  const hud=document.createElement('div'); hud.className='battle-hud'; hud.innerHTML=`<div class="battle-top"><b>WARZONE INDIA · ${snow?'SNOW':'BATTLEFIELD'}</b><span id="bPhase">AIRPLANE</span><span id="bAlive">50 ALIVE</span><button id="bExit">EXIT</button></div><div class="battle-stats"><span>❤ <b id="bHealth">100</b></span><span>🔫 <b id="bAmmo">30</b></span><span>☠ <b id="bKills">0</b></span><span>🎒 <b id="bLoot">0</b></span></div><div class="battle-cross">+</div><div class="battle-controls"><div class="battle-joy" id="bJoy"><i></i></div><div class="battle-actions"><button id="bJump">JUMP</button><button id="bChute">PARACHUTE</button><button id="bFire">FIRE</button><button id="bReload">RELOAD</button><button id="bEmote">EMOTE</button></div></div><div class="battle-hint" id="bHint">Jump from the airplane to deploy.</div>`;
  document.body.append(hud);
  const $=id=>hud.querySelector('#'+id);
  const setPhase=p=>{$('bPhase').textContent=p.toUpperCase();$('bHint').textContent=p==='plane'?'Tap JUMP to leave the airplane.':p==='freefall'?'Steer your fall; deploy your parachute.':p==='parachute'?'Steer toward the ground and land.':'Collect loot and eliminate targets.';};
  $('bExit').onclick=()=>{cleanup();onExit();};
  $('bJump').onclick=()=>{if(phase==='plane'){phase='freefall';plane.visible=false;setPhase(phase);}};
  $('bChute').onclick=()=>{if(phase==='freefall'&&altitude<30){phase='parachute';parachute=true;chute.visible=true;setPhase(phase);}};
  $('bFire').onpointerdown=()=>shoot(); $('bReload').onclick=()=>{ammo=30;$('bAmmo').textContent=ammo;}; $('bEmote').onclick=()=>{$('bHint').textContent='Emote: Victory salute!';};
  const joyEl=$('bJoy'); joyEl.addEventListener('pointerdown',e=>{joyEl.setPointerCapture(e.pointerId);moveJoy(e);}); joyEl.addEventListener('pointermove',e=>{if(e.buttons)moveJoy(e);}); joyEl.addEventListener('pointerup',()=>{joy.x=joy.y=0;joyEl.querySelector('i').style.transform='translate(0,0)';});
  function moveJoy(e){const r=joyEl.getBoundingClientRect(),dx=e.clientX-(r.left+r.width/2),dy=e.clientY-(r.top+r.height/2),m=Math.max(1,Math.hypot(dx,dy)),k=Math.min(1,32/m);joy.x=dx/r.width*2*k;joy.y=dy/r.height*2*k;joyEl.querySelector('i').style.transform=`translate(${joy.x*34}px,${joy.y*34}px)`;}
  const kd=e=>{keys.add(e.code); if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();}; const ku=e=>keys.delete(e.code); window.addEventListener('keydown',kd);window.addEventListener('keyup',ku);
  canvas.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'){fireAt=performance.now();shoot();}});
  function shoot(){if(phase!=='landed'||ammo<=0||!alive)return;ammo--; $('bAmmo').textContent=ammo; const origin=camera.position.clone(),dir=new THREE.Vector3(0,0,-1).applyQuaternion(camera.quaternion);const ray=new THREE.Raycaster(origin,dir,0,65);for(const t of targets){if(t.hp<=0)continue;const hits=ray.intersectObject(t.root,true);if(hits.length){t.hp-=34;if(t.hp<=0){t.root.visible=false;kills++;$('bKills').textContent=kills;}break;}}}
  function updateHud(){ $('bHealth').textContent=health;$('bAmmo').textContent=ammo;$('bKills').textContent=kills;$('bLoot').textContent=loot.filter(x=>!x.visible).length; }
  const clock=new THREE.Clock();let raf=0;
  function frame(){raf=requestAnimationFrame(frame);const dt=Math.min(.05,clock.getDelta());elapsed+=dt;
    if(phase==='plane'){plane.position.z-=dt*13;player.position.set(plane.position.x,plane.position.y-2,plane.position.z);camera.position.set(player.position.x+0,player.position.y+7,player.position.z+15);camera.lookAt(player.position);if(plane.position.z< -55){plane.position.z=65;}}
    else if(phase==='freefall'||phase==='parachute'){altitude=Math.max(0,altitude-dt*(phase==='freefall'?13:3.5));player.position.y=altitude;player.position.x+=joy.x*dt*13;player.position.z-=joy.y*dt*13;player.position.x=Math.max(-105,Math.min(105,player.position.x));player.position.z=Math.max(-105,Math.min(105,player.position.z));camera.position.set(player.position.x,player.position.y+5,player.position.z+10);camera.lookAt(player.position);if(altitude<=0){phase='landed';player.position.y=0;chute.visible=false;setPhase(phase);}}
    else if(phase==='landed'&&alive){const forward=(keys.has('KeyW')||keys.has('ArrowUp')?-1:0)+(keys.has('KeyS')||keys.has('ArrowDown')?1:0)-joy.y;const side=(keys.has('KeyD')||keys.has('ArrowRight')?1:0)-(keys.has('KeyA')||keys.has('ArrowLeft')?1:0)+joy.x;yaw+=(keys.has('KeyQ')?1:0)-(keys.has('KeyE')?1:0);const speed=keys.has('ShiftLeft')?12:7;player.position.x+=side*speed*dt;player.position.z+=forward*speed*dt;player.position.x=Math.max(-112,Math.min(112,player.position.x));player.position.z=Math.max(-112,Math.min(112,player.position.z));for(const c of colliders){const dx=player.position.x-c.x,dz=player.position.z-c.z,d=Math.hypot(dx,dz);if(d<c.r+1){player.position.x+=dx/d*.25;player.position.z+=dz/d*.25;}}camera.position.set(player.position.x+Math.sin(yaw)*9,player.position.y+5,player.position.z+Math.cos(yaw)*9);camera.lookAt(player.position.x,player.position.y+1.3,player.position.z-4);if(keys.has('Space'))player.position.y=Math.min(1.2,player.position.y+dt*5);else player.position.y=Math.max(0,player.position.y-dt*5);
      for(const l of loot){if(l.visible&&l.position.distanceTo(player.position)<2.4){l.visible=false;if(l.userData.kind==='medkit')health=Math.min(100,health+25);else ammo+=15;updateHud();}}
      zoneRadius=Math.max(22,100-elapsed*.22);const ringGeo=new THREE.RingGeometry(zoneRadius-.6,zoneRadius,96);if(!scene.userData.zone){const zm=new THREE.Mesh(ringGeo,new THREE.MeshBasicMaterial({color:0x46b9ff,side:THREE.DoubleSide,transparent:true,opacity:.55}));zm.rotation.x=-Math.PI/2;zm.position.y=.08;scene.add(zm);scene.userData.zone=zm;}else{scene.userData.zone.geometry.dispose();scene.userData.zone.geometry=ringGeo;}if(Math.hypot(player.position.x,player.position.z)>zoneRadius)health=Math.max(0,health-dt*4);if(health<=0){alive=false;$('bHint').textContent='ELIMINATED · Exit to return to lobby.';}updateHud();}
    renderer.render(scene,camera);
  }
  function resize(){camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);}
  window.addEventListener('resize',resize);setPhase(phase);frame();
  function cleanup(){cancelAnimationFrame(raf);window.removeEventListener('resize',resize);window.removeEventListener('keydown',kd);window.removeEventListener('keyup',ku);renderer.dispose();canvas.remove();hud.remove();}
  return {cleanup};
}
