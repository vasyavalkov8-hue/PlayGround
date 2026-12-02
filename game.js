(() => {
  'use strict';
  const THREE = window.THREE, canvas = document.getElementById('world'), $ = id => document.getElementById(id);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x68706a); scene.fog = new THREE.FogExp2(0x68706a, .021);
  const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, .1, 150); camera.position.set(0, 1.72, 0);
  const renderer = new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'}); renderer.setPixelRatio(Math.min(devicePixelRatio,1.7)); renderer.setSize(innerWidth,innerHeight); renderer.shadowMap.enabled=true; renderer.shadowMap.type=THREE.PCFSoftShadowMap; renderer.outputColorSpace=THREE.SRGBColorSpace; renderer.toneMapping=THREE.ACESFilmicToneMapping; renderer.toneMappingExposure=1.12;
  scene.add(new THREE.HemisphereLight(0xc0c9b8,0x25231e,1.45));
  const moon=new THREE.DirectionalLight(0xb7c9bc,2.2); moon.position.set(-12,22,8); moon.castShadow=true; moon.shadow.mapSize.set(1024,1024); moon.shadow.camera.left=-32; moon.shadow.camera.right=32; moon.shadow.camera.top=32; moon.shadow.camera.bottom=-32; scene.add(moon);
  const warm=new THREE.PointLight(0xe39957,48,23,2); warm.position.set(3.2,4.1,-8); scene.add(warm);
  const mat=color=>new THREE.MeshStandardMaterial({color,roughness:.9}), boxGeo=new THREE.BoxGeometry(1,1,1);
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(180,180),mat(0x414640)); ground.rotation.x=-Math.PI/2; ground.position.y=-.035; ground.receiveShadow=true; scene.add(ground);
  const road=new THREE.Mesh(new THREE.PlaneGeometry(10,125),new THREE.MeshStandardMaterial({color:0x353a36,roughness:.93})); road.rotation.x=-Math.PI/2; road.position.set(0,-.02,-28); road.receiveShadow=true; scene.add(road);
  for(let z=25;z>-80;z-=8){const d=new THREE.Mesh(new THREE.PlaneGeometry(.12,3.2),mat(0x99977e));d.rotation.x=-Math.PI/2;d.position.set(0,.005,z);scene.add(d);}
  const props=[];function addBox(x,y,z,sx,sy,sz,color,rot=0){const m=new THREE.Mesh(boxGeo,mat(color));m.position.set(x,y,z);m.scale.set(sx,sy,sz);m.rotation.y=rot;m.castShadow=true;m.receiveShadow=true;scene.add(m);props.push(m);return m;}
  for(let i=0;i<24;i++){const side=i%2?1:-1,z=-(i*5.7)-3,x=side*(8+Math.random()*13);if(i%4===0){addBox(x,1.3,z,3.8,2.6,3.2,0x44483f,Math.random()*.4);addBox(x-.4,2.8,z,1.2,.35,3.6,0x565549);}else if(i%4===1){addBox(x,.55,z,2.4,1.1,1.7,0x555044,Math.random());addBox(x,1.25,z,.12,.25,1.75,0x9a7046);}else if(i%4===2){const t=new THREE.Mesh(new THREE.CylinderGeometry(.13,.25,4.2,5),mat(0x34362f));t.position.set(x,2,z);t.rotation.z=(Math.random()-.5)*.25;t.castShadow=true;scene.add(t);for(let b=0;b<3;b++){const br=new THREE.Mesh(new THREE.CylinderGeometry(.055,.12,2.6,5),mat(0x34362f));br.position.set(x+(b-1)*.52,3.2,z);br.rotation.z=(b-1)*-.45;scene.add(br);}}else{addBox(x,.7,z,1.7,1.4,1.4,0x41473d);addBox(x,.2,z,2.4,.4,1.8,0x4f4a3e);}if(i%6===0){const p=new THREE.Mesh(new THREE.CylinderGeometry(.07,.1,6,6),mat(0x292f2b));p.position.set(side*6.4,3,z-2);scene.add(p);const l=new THREE.PointLight(0xd17c42,32,14,2);l.position.set(side*6.4,5.8,z-2);scene.add(l);const bulb=new THREE.Mesh(new THREE.SphereGeometry(.11,8,6),new THREE.MeshBasicMaterial({color:0xffba70}));bulb.position.copy(l.position);scene.add(bulb);}}
  for(const side of [-1,1])for(let i=0;i<16;i++){const z=9-i*5.6;addBox(side*19,.7,z,2.9,.12,.08,0x55574c,side*.02);addBox(side*19,.3,z,2.9,.12,.08,0x55574c,side*.02);if(i%2===0)addBox(side*19,.8,z,.11,1.5,.11,0x44483e);}
  const stars=new THREE.Group();for(let i=0;i<170;i++){const s=new THREE.Mesh(new THREE.SphereGeometry(.045,4,4),new THREE.MeshBasicMaterial({color:0xb8c3ae,transparent:true,opacity:.26+Math.random()*.5}));s.position.set((Math.random()-.5)*140,13+Math.random()*50,-35-Math.random()*100);stars.add(s);}scene.add(stars);
  const player={x:0,z:6,yaw:0,pitch:0,vx:0,vz:0,health:100,armor:25,speed:4.6},keys={};
  let started=false,paused=false,dead=false,level=1,kills=0,enemies=[],running=false,last=performance.now(),elapsed=0,recoil=0,weaponKick=0,muzzleTime=0,reloadTimer=0,pointerLocked=false,fireHeld=false,audioCtx=null;
  const cheats={god:false,ammo:false,damage:false};
  const weapons=[{key:'pistol',name:'M9 SERVICE',cls:'SIDEARM',mag:12,reserve:72,capacity:12,damage:38,rate:260,range:48,reload:1.15,spread:.012,color:0x454b45},{key:'shotgun',name:'M870 BREACHER',cls:'PUMP SHOTGUN',mag:6,reserve:36,capacity:6,damage:23,rate:720,range:24,reload:1.55,spread:.055,pellets:7,color:0x504438},{key:'rifle',name:'M4 PATROL',cls:'ASSAULT RIFLE',mag:30,reserve:150,capacity:30,damage:24,rate:105,range:58,reload:1.4,spread:.02,color:0x383e38}];
  let active=0,meleeMode=false;
  const weaponGroup=new THREE.Group();camera.add(weaponGroup);scene.add(camera);
  function buildGun(){
    while(weaponGroup.children.length)weaponGroup.remove(weaponGroup.children[0]);
    const w=meleeMode?null:weapons[active],metal=new THREE.MeshStandardMaterial({color:w?w.color:0x737b68,metalness:.62,roughness:.34}),steel=new THREE.MeshStandardMaterial({color:0x777d74,metalness:.78,roughness:.26}),black=new THREE.MeshStandardMaterial({color:0x202521,metalness:.26,roughness:.68}),polymer=new THREE.MeshStandardMaterial({color:0x30372f,metalness:.08,roughness:.84}),grip=new THREE.MeshStandardMaterial({color:0x5c5140,metalness:.04,roughness:.92}),detail=new THREE.MeshStandardMaterial({color:0x141815,metalness:.22,roughness:.58});
    const add=(geo,m,x,y,z,sx=1,sy=1,sz=1,rx=0,ry=0,rz=0)=>{const o=new THREE.Mesh(geo,m);o.position.set(x,y,z);o.scale.set(sx,sy,sz);o.rotation.set(rx,ry,rz);o.castShadow=false;weaponGroup.add(o);return o;};
    const box=(m,x,y,z,sx,sy,sz,rx=0,ry=0,rz=0)=>add(new THREE.BoxGeometry(sx,sy,sz),m,x,y,z,1,1,1,rx,ry,rz);
    const barrel=(radius,length,m,x,y,z)=>add(new THREE.CylinderGeometry(radius,radius,length,12),m,x,y,z,1,1,1,Math.PI/2);
    const pin=(x,y,z)=>add(new THREE.CylinderGeometry(.018,.018,.012,8),steel,x,y,z,1,1,1,Math.PI/2);
    if(meleeMode){
      box(grip,0,-.28,0,.16,.62,.15,-.12);box(metal,0,.08,-.02,.16,.12,.24);box(steel,0,.39,-.02,.085,.5,.055);box(metal,0,.66,-.02,.35,.08,.12);box(black,0,.42,-.055,.035,.28,.012);
    }else{
      const rifle=w.key==='rifle',shotgun=w.key==='shotgun',pistol=w.key==='pistol';
      const rear=rifle?.12:shotgun?.2:.04,front=rifle?-1.35:shotgun?-1.24:-.9;
      // Receiver, top rail, ejection port and barrel assembly.
      box(metal,.3,-.25,-.53,.24,.2,.56);
      box(black,.3,-.135,-.63,.19,.055,.49);
      box(steel,.3,-.105,-.62,.12,.025,.5);
      box(detail,.426,-.225,-.49,.012,.07,.19);
      box(black,.433,-.22,-.48,.008,.035,.12);
      box(metal,.3,-.12,-.82,.12,.085,.25);
      barrel(rifle?.045:shotgun?.052:.04,Math.abs(front)-.63,steel,.3,-.105,(front-.63)/2);
      barrel(rifle?.078:shotgun?.075:.068,.15,metal,.3,-.105,front-.08);
      box(black,.3,-.105,-.205,.3,.045,.12);
      // Detailed rail teeth, front/rear sights and fasteners.
      box(black,.3,-.055,-.57,.14,.035,.68);
      for(let i=0;i<7;i++)box(steel,.3,-.03,-.82+i*.085,.16,.018,.027);
      box(black,.3,.005,-.32,.04,.09,.055);
      box(steel,.3,.02,-.32,.012,.05,.024);
      box(black,.3,.015,front+.23,.035,.075,.05);
      for(const side of [-1,1]){pin(.3+side*.124,-.2,-.37);pin(.3+side*.124,-.2,-.66);}
      // Grip, trigger, and trigger guard.
      box(grip,.3,-.43,-.39,.15,.3,.18,-.22);
      box(polymer,.3,-.43,-.39,.158,.22,.186,-.22);
      box(black,.3,-.335,-.48,.035,.085,.035);
      add(new THREE.TorusGeometry(.085,.012,6,14,Math.PI),steel,.3,-.34,-.51);
      box(steel,.3,-.31,-.5,.018,.1,.025,.2);
      if(pistol){
        box(metal,.3,-.105,-.55,.235,.12,.55);
        box(black,.3,-.035,-.55,.18,.025,.5);
        for(let i=0;i<5;i++)box(black,.422,-.1,-.72+i*.065,.012,.09,.018);
        box(grip,.3,-.55,-.39,.14,.27,.15,-.22);
        box(black,.3,-.68,-.44,.115,.18,.12,-.13);
        box(steel,.3,-.12,-.91,.075,.045,.13);
      }else if(rifle){
        // Adjustable stock, curved magazine, foregrip, and compact optic.
        box(polymer,.3,-.24,rear+.19,.18,.18,.39);
        box(black,.3,-.25,rear+.39,.21,.23,.09);
        box(steel,.3,-.22,rear+.02,.13,.06,.24);
        box(black,.3,-.4,-.68,.17,.4,.2,-.1);
        box(metal,.3,-.38,-.69,.13,.31,.205,-.1);
        box(black,.3,-.28,-1.01,.16,.13,.27);
        box(polymer,.3,-.4,-1.01,.19,.19,.24);
        box(black,.3,-.04,-.48,.09,.13,.19);
        box(steel,.3,.04,-.48,.085,.06,.13);
        barrel(.045,.15,black,.3,.11,-.48);
      }else{
        // Pump shotgun with wooden furniture, tube magazine, and bead sight.
        box(grip,.3,-.24,rear+.18,.17,.18,.44);
        box(grip,.3,-.25,rear+.42,.21,.22,.11);
        box(metal,.3,-.4,-.91,.16,.13,.53);
        barrel(.035,.68,metal,.3,-.36,-.9);
        for(let i=0;i<4;i++)box(black,.3,-.325,-1.08+i*.105,.17,.018,.026);
        box(steel,.3,-.035,-1.08,.025,.035,.035);
        add(new THREE.SphereGeometry(.025,8,6),steel,.3,-.015,-1.14);
      }
    }
    weaponGroup.position.set(.35,-.34,-.6);weaponGroup.rotation.set(0,0,0);
  }
  buildGun();
  const enemyRoot=new THREE.Group();scene.add(enemyRoot);const zombieMaterials=[mat(0x777e58),mat(0x625e4f),mat(0x555e59),mat(0x786a55)],hitMeshes=[];
  function makeZombie(x,z,index){const g=new THREE.Group();g.position.set(x,0,z);g.userData={hp:100+Math.min(level*2,120),attack:0,phase:Math.random()*6,dead:false};const skin=mat(index%3===0?0x85836c:0x777d60),shirt=zombieMaterials[index%zombieMaterials.length],dark=mat(0x383b32),eye=new THREE.MeshBasicMaterial({color:0xd9b85c});const part=(geo,m,px,py,pz)=>{const o=new THREE.Mesh(geo,m);o.position.set(px,py,pz);o.castShadow=true;o.receiveShadow=true;o.userData.enemy=g;g.add(o);hitMeshes.push(o);return o;};
    const torso=part(new THREE.BoxGeometry(.63,.78,.34),shirt,0,1.15,0);torso.rotation.x=-.08;part(new THREE.SphereGeometry(.27,8,7),skin,0,1.78,-.01);part(new THREE.BoxGeometry(.18,.13,.06),dark,0,1.61,-.235);for(const ex of [-.105,.105])part(new THREE.SphereGeometry(.032,6,6),eye,ex,1.82,-.252);for(const s of [-1,1]){const arm=part(new THREE.BoxGeometry(.19,.67,.2),skin,s*.43,1.18,-.05);arm.rotation.z=s*.48;const leg=part(new THREE.BoxGeometry(.23,.72,.24),dark,s*.17,.42,.01);leg.rotation.x=(Math.random()-.5)*.12;}part(new THREE.BoxGeometry(.28,.11,.37),dark,0,.08,-.03);g.userData.parts=g.children.slice();enemyRoot.add(g);enemies.push(g);return g;}
  function spawnWave(){enemies.forEach(e=>enemyRoot.remove(e));hitMeshes.length=0;enemies=[];kills=0;const count=Math.min(5+Math.floor(level*.62),22);for(let i=0;i<count;i++){const a=Math.random()*Math.PI*2,r=14+Math.random()*10;makeZombie(Math.sin(a)*r,player.z-Math.cos(a)*r,i);}updateHud();}
  function setLevel(n){level=Math.min(150,Math.max(1,n));player.health=Math.min(100,player.health+15);player.armor=Math.min(50,player.armor+5);spawnWave();$('level').innerHTML=String(level).padStart(3,'0')+' <em>/ 150</em>';}
  function updateHud(){const remaining=enemies.filter(e=>!e.userData.dead).length;$('hostile-count').innerHTML=String(remaining).padStart(2,'0')+' <small>HOSTILES</small>';$('health-value').textContent=Math.ceil(player.health)+'%';$('health-bar').style.width=Math.max(0,player.health)+'%';$('health-bar').style.background=player.health<30?'#d2764c':'#d5ee74';$('armor-label').innerHTML='ARMOR  <b>'+Math.ceil(player.armor)+'</b>';const w=weapons[active];$('weapon-name').textContent=meleeMode?'FIELD KNIFE':w.name;$('weapon-class').textContent=meleeMode?'MELEE / CLOSE QUARTERS':w.cls;$('ammo').textContent=meleeMode?'∞':String(w.mag).padStart(2,'0');$('reserve').textContent=meleeMode?'—':String(w.reserve).padStart(3,'0');$('wave-name').textContent=level>100?'EXTINCTION':level>50?'BLOOD MOON':'NIGHTFALL';}
  function sound(freq=110,duration=.08,type='sawtooth',volume=.035){try{audioCtx ||= new (window.AudioContext||window.webkitAudioContext)();const osc=audioCtx.createOscillator(),gain=audioCtx.createGain();osc.type=type;osc.frequency.setValueAtTime(freq,audioCtx.currentTime);osc.frequency.exponentialRampToValueAtTime(Math.max(35,freq*.48),audioCtx.currentTime+duration);gain.gain.setValueAtTime(volume,audioCtx.currentTime);gain.gain.exponentialRampToValueAtTime(.001,audioCtx.currentTime+duration);osc.connect(gain);gain.connect(audioCtx.destination);osc.start();osc.stop(audioCtx.currentTime+duration);}catch(_){}}
  function flashHit(killed){const h=$('hit-marker');h.style.opacity='1';h.style.color=killed?'#d5ee74':'#eee';setTimeout(()=>h.style.opacity='0',110);}
  function addFeed(){const f=$('kill-feed');f.innerHTML='<div><span>HOSTILE DOWN</span> &nbsp; / &nbsp; CONFIRMED</div>'+f.innerHTML;while(f.children.length>3)f.lastChild.remove();}
  function killEnemy(g){if(g.userData.dead)return;g.userData.dead=true;kills++;g.userData.parts.forEach(p=>{p.userData.enemy=null});g.rotation.z=(Math.random()-.5)*.5;g.position.y=-.12;setTimeout(()=>{if(g.parent)g.parent.remove(g);},750);addFeed();updateHud();if(kills>=enemies.length)sectorClear();}
  function shoot(){if(!started||paused||dead||(!pointerLocked&&!touchMode))return;if(meleeMode){melee();return;}const w=weapons[active],now=performance.now();if(now<reloadTimer)return;if(now-(shoot.last||0)<w.rate)return;shoot.last=now;if(w.mag<=0){sound(80,.06,'square',.012);$('reload-text').style.display='inline';return;}if(!cheats.ammo)w.mag--;weaponKick=.12;muzzleTime=.055;warm.intensity=85;setTimeout(()=>warm.intensity=48,70);sound(active===1?65:active===2?95:145,active===1?.2:.075,active===1?'triangle':'sawtooth',active===1?.065:.04);
    const ray=new THREE.Raycaster();ray.setFromCamera(new THREE.Vector2((Math.random()-.5)*w.spread,(Math.random()-.5)*w.spread),camera);ray.far=w.range;const hits=ray.intersectObjects(hitMeshes,false),damaged=new Set();let hit=false;
    for(const h of hits){const g=h.object.userData.enemy;if(!g||g.userData.dead||damaged.has(g))continue;damaged.add(g);hit=true;const damage=(cheats.damage?1000:w.damage);g.userData.hp-=damage;if(g.userData.hp<=0)killEnemy(g);else{const dir=camera.getWorldDirection(new THREE.Vector3());g.position.x+=dir.x*.28;g.position.z+=dir.z*.28;}if(active!==1)break;}
    if(hit)flashHit([...damaged].some(g=>g.userData.dead));updateHud();
  }
  function melee(){const forward=new THREE.Vector3();camera.getWorldDirection(forward);let target=null,best=2.7;for(const e of enemies){if(e.userData.dead)continue;const d=e.position.distanceTo(new THREE.Vector3(player.x,0,player.z));if(d<best){const dir=new THREE.Vector3(e.position.x-player.x,0,e.position.z-player.z).normalize();if(dir.dot(new THREE.Vector3(forward.x,0,forward.z))>.05){target=e;best=d;}}}weaponKick=.35;sound(target?74:55,.17,'triangle',.05);if(target){target.userData.hp-=cheats.damage?1000:80;flashHit(target.userData.hp<=0);if(target.userData.hp<=0)killEnemy(target);}updateHud();}
  function reload(){if(meleeMode||paused||dead)return;const w=weapons[active];if(w.mag===w.capacity||w.reserve===0||reloadTimer>performance.now())return;reloadTimer=performance.now()+w.reload*1000;$('reload-text').style.display='inline';sound(380,.035,'square',.015);setTimeout(()=>{if(!cheats.ammo){const n=Math.min(w.capacity-w.mag,w.reserve);w.mag+=n;w.reserve-=n;}reloadTimer=0;$('reload-text').style.display='none';updateHud();sound(520,.035,'square',.012);},w.reload*1000);}
  const touchMode=matchMedia('(pointer:coarse)').matches||'ontouchstart'in window;
  let moveTouch=null, lookTouch=null, lastMap=0;
  function selectWeapon(i){active=(i+weapons.length)%weapons.length;meleeMode=false;reloadTimer=0;$('reload-text').style.display='none';buildGun();updateHud();}
  function toggleMelee(){meleeMode=!meleeMode;reloadTimer=0;$('reload-text').style.display='none';buildGun();updateHud();}
  function show(id,on){$(id).classList.toggle('hidden',!on);}
  function pauseGame(on=true){if(!started||dead)return;paused=on;show('pause-screen',paused);if(paused&&document.pointerLockElement)document.exitPointerLock();}
  function deploy(){started=true;paused=false;show('title-screen',false);show('pause-screen',false);$('hud').classList.remove('hidden');$('loading').classList.add('hidden');player.health=100;player.armor=25;setLevel(level);if(!touchMode&&canvas.requestPointerLock)canvas.requestPointerLock();}
  function sectorClear(){if(paused||dead)return;paused=true;show('level-screen',true);$('level-title').innerHTML=String(level===150?150:level+1).padStart(3,'0')+'<span>.</span>';$('level-copy').textContent=level===150?'The last signal is yours. The quarantine zone is quiet.':'The horde grows. Stay sharp.';$('next-level').querySelector('span').textContent=level===150?'REPLAY CAMPAIGN':'ENTER NEXT SECTOR';if(document.pointerLockElement)document.exitPointerLock();}
  function nextLevel(){show('level-screen',false);paused=false;if(level===150){level=0;weapons.forEach(w=>{w.mag=w.capacity;});}setLevel(level+1);if(!touchMode&&canvas.requestPointerLock)canvas.requestPointerLock();}
  function gameOver(){dead=true;paused=true;show('gameover-screen',true);$('gameover-copy').textContent='You reached sector '+String(level).padStart(3,'0')+' and confirmed '+kills+' hostile'+(kills===1?'':'s')+'.';if(document.pointerLockElement)document.exitPointerLock();}
  function takeDamage(amount){if(cheats.god||dead)return;const absorbed=Math.min(player.armor,amount*.65);player.armor-=absorbed;player.health-=amount-absorbed;$('damage-flash').style.opacity='.8';setTimeout(()=>$('damage-flash').style.opacity='0',130);sound(60,.12,'sawtooth',.04);updateHud();if(player.health<=0){player.health=0;updateHud();gameOver();}}
  function movePlayer(dt){
    let forward=(keys.KeyW||keys.ArrowUp?1:0)-(keys.KeyS||keys.ArrowDown?1:0),side=(keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.ArrowLeft?1:0);
    if(moveTouch){forward+=moveTouch.forward;side+=moveTouch.side;}
    const inputLength=Math.hypot(forward,side);if(inputLength>1){forward/=inputLength;side/=inputLength;}
    const sprinting=!!(keys.ShiftLeft||keys.ShiftRight),speed=player.speed*(sprinting?1.45:1);
    const targetX=(-Math.sin(player.yaw)*forward+Math.cos(player.yaw)*side)*speed,targetZ=(-Math.cos(player.yaw)*forward-Math.sin(player.yaw)*side)*speed;
    const response=inputLength>.03?14:19,blend=1-Math.exp(-response*dt);
    player.vx+=(targetX-player.vx)*blend;player.vz+=(targetZ-player.vz)*blend;
    player.x+=player.vx*dt;player.z+=player.vz*dt;
    if(player.x<-18||player.x>18){player.x=THREE.MathUtils.clamp(player.x,-18,18);player.vx=0;}
    if(player.z<-91||player.z>20){player.z=THREE.MathUtils.clamp(player.z,-91,20);player.vz=0;}
    const moveAmount=THREE.MathUtils.clamp(Math.hypot(player.vx,player.vz)/player.speed,0,1.5);
    const bob=Math.sin(elapsed*(sprinting?13:10))*moveAmount*.024;
    camera.position.set(player.x,1.68+bob,player.z);camera.rotation.order='YXZ';camera.rotation.set(player.pitch,player.yaw,0);
    weaponGroup.position.x=.35+Math.sin(elapsed*5)*moveAmount*.009;
    weaponGroup.position.y=-.34+bob*.7;
  }
  function updateEnemies(dt){for(const e of enemies){if(e.userData.dead)continue;const dx=player.x-e.position.x,dz=player.z-e.position.z,d=Math.hypot(dx,dz);e.rotation.y=Math.atan2(dx,dz);if(d>1.18){const speed=1.05+Math.min(level*.006,.75);e.position.x+=dx/d*speed*dt;e.position.z+=dz/d*speed*dt;}else{e.userData.attack-=dt;if(e.userData.attack<=0){e.userData.attack=1.05+Math.random()*.4;takeDamage(7+Math.min(level*.035,5));}}const sway=Math.sin(elapsed*3+e.userData.phase)*.045;e.children[0].rotation.x=-.08+sway;e.children[2].rotation.z=sway;}}
  function updateMap(){const now=performance.now();if(now-lastMap<180)return;lastMap=now;const alive=enemies.filter(e=>!e.userData.dead);$('map-pings').innerHTML=alive.slice(0,22).map(e=>{const x=50+(e.position.x-player.x)*1.35,y=50+(e.position.z-player.z)*1.35;return '<i class="map-ping" style="left:'+THREE.MathUtils.clamp(x,4,96)+'%;top:'+THREE.MathUtils.clamp(y,4,96)+'%"></i>';}).join('');}
  function frame(now){requestAnimationFrame(frame);const dt=Math.min(.05,(now-last)/1000);last=now;if(started&&!paused&&!dead){elapsed+=dt;movePlayer(dt);updateEnemies(dt);weaponKick=Math.max(0,weaponKick-dt*.75);weaponGroup.position.y=-.34+Math.sin(elapsed*9)*.009+weaponKick*.12;weaponGroup.rotation.x=-weaponKick*.65;updateMap();}renderer.render(scene,camera);}
  function bindTouch(){const stick=$('move-stick');stick.addEventListener('pointerdown',e=>{e.preventDefault();stick.setPointerCapture(e.pointerId);moveTouch={id:e.pointerId,x:e.clientX,y:e.clientY,side:0,forward:0};});stick.addEventListener('pointermove',e=>{if(!moveTouch||moveTouch.id!==e.pointerId)return;const r=stick.getBoundingClientRect();moveTouch.side=THREE.MathUtils.clamp((e.clientX-moveTouch.x)/(r.width*.42),-1,1);moveTouch.forward=THREE.MathUtils.clamp((moveTouch.y-e.clientY)/(r.height*.42),-1,1);});stick.addEventListener('pointerup',()=>moveTouch=null);stick.addEventListener('pointercancel',()=>moveTouch=null);if(touchMode){canvas.addEventListener('pointerdown',e=>{lookTouch={id:e.pointerId,x:e.clientX,y:e.clientY};});canvas.addEventListener('pointermove',e=>{if(!lookTouch||lookTouch.id!==e.pointerId||paused)return;player.yaw-=(e.clientX-lookTouch.x)*.006;player.pitch=THREE.MathUtils.clamp(player.pitch-(e.clientY-lookTouch.y)*.006,-1.25,1.25);lookTouch.x=e.clientX;lookTouch.y=e.clientY;});canvas.addEventListener('pointerup',()=>lookTouch=null);canvas.addEventListener('pointercancel',()=>lookTouch=null);}}
  function bind(){
    $('deploy').addEventListener('click',deploy);$('pause-btn').addEventListener('click',()=>pauseGame(true));$('resume').addEventListener('click',()=>{paused=false;show('pause-screen',false);if(!touchMode)canvas.requestPointerLock?.();});$('restart').addEventListener('click',()=>{show('pause-screen',false);dead=false;paused=false;player.health=100;player.armor=25;weapons.forEach(w=>w.mag=w.capacity);setLevel(level);if(!touchMode)canvas.requestPointerLock?.();});$('retry').addEventListener('click',()=>{show('gameover-screen',false);dead=false;paused=false;level=0;weapons.forEach(w=>{w.mag=w.capacity;w.reserve=72;});player.health=100;player.armor=25;setLevel(1);if(!touchMode)canvas.requestPointerLock?.();});$('next-level').addEventListener('click',nextLevel);
    $('close-cheats').addEventListener('click',()=>show('cheat-panel',false));document.querySelectorAll('.cheat-option').forEach(b=>b.addEventListener('click',()=>{const key=b.dataset.cheat;if(key==='clear'){enemies.filter(e=>!e.userData.dead).forEach(killEnemy);}else if(key==='skip'){if(!paused)sectorClear();}else{cheats[key]=!cheats[key];b.classList.toggle('active',cheats[key]);}}));
    document.addEventListener('keydown',e=>{keys[e.code]=true;if(e.code==='Escape'){e.preventDefault();if($('cheat-panel').classList.contains('hidden'))pauseGame(!paused);}if(e.code==='F1'){e.preventDefault();$('cheat-panel').classList.toggle('hidden');}if(!started||paused||dead)return;if(e.code==='Digit1')selectWeapon(0);if(e.code==='Digit2')selectWeapon(1);if(e.code==='Digit3')selectWeapon(2);if(e.code==='KeyQ')toggleMelee();if(e.code==='KeyR')reload();if(e.code==='Space'){e.preventDefault();shoot();}});document.addEventListener('keyup',e=>{keys[e.code]=false;});document.addEventListener('pointerlockchange',()=>{pointerLocked=document.pointerLockElement===canvas;if(started&&!paused&&!dead&&!pointerLocked&&!touchMode)pauseGame(true);});canvas.addEventListener('click',()=>{if(started&&!paused&&!dead){if(!touchMode&&!pointerLocked)canvas.requestPointerLock?.();else if(!touchMode)shoot();}});document.addEventListener('mousedown',e=>{if(e.button===0){fireHeld=true;if(pointerLocked)shoot();}});document.addEventListener('mouseup',()=>fireHeld=false);document.addEventListener('mousemove',e=>{if(pointerLocked&&started&&!paused){player.yaw-=e.movementX*.0022;player.pitch=THREE.MathUtils.clamp(player.pitch-e.movementY*.0022,-1.25,1.25);}});$('touch-fire').addEventListener('pointerdown',e=>{e.preventDefault();fireHeld=true;shoot();});$('touch-fire').addEventListener('pointerup',()=>fireHeld=false);$('touch-fire').addEventListener('pointercancel',()=>fireHeld=false);$('touch-melee').addEventListener('click',()=>{if(started&&!paused){if(!meleeMode)toggleMelee();melee();}});$('touch-reload').addEventListener('click',reload);$('touch-cycle').addEventListener('click',()=>selectWeapon(active+1));bindTouch();
  }
  window.addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));});
  setInterval(()=>{if(fireHeld&&(pointerLocked||touchMode)&&!paused)shoot();},35);
  $('loading').classList.add('hidden');bind();updateHud();requestAnimationFrame(frame);
})();

