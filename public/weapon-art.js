// Weapon art overlay: unique hand-drawn silhouettes for all 20 weapon IDs.
// Hooks into the page's existing Socket.IO connection, so it never consumes a player slot.
(() => {
  const originalIo = window.io;
  if (!originalIo) return;
  let snapshot = null, selfId = null, world = {width:1800,height:960};
  window.io = (...args) => {
    const socket = originalIo(...args);
    socket.on('init', data => { selfId = data.id; world = data.world || world; });
    socket.on('state', data => { snapshot = data; });
    return socket;
  };

  const canvas = document.createElement('canvas');
  canvas.id = 'weaponArtCanvas';
  Object.assign(canvas.style,{position:'fixed',inset:'0',width:'100vw',height:'100vh',pointerEvents:'none',zIndex:'2'});
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  const skins = [
    ['#f2a83b','#fff1a8','#8c4f34'],['#dc73ed','#fff0ff','#693caa'],['#df755b','#ffd08b','#744537'],['#57bce8','#d4f7ff','#355b9e'],['#7c78dd','#fff1a8','#4b477e'],
    ['#56d8a0','#d3ffe4','#287867'],['#ec7b48','#ffe1a1','#843c36'],['#f5d252','#ffffff','#b17830'],['#8fb05a','#efffc7','#526f38'],['#eb80bd','#fff0f8','#79446e'],
    ['#46c9d2','#e1ffff','#27727e'],['#c171ef','#f9d5ff','#71439d'],['#85d5ff','#f0ffff','#3972a4'],['#62d98d','#e3ffd3','#287554'],['#ffa0cd','#fff1f7','#a8487a'],
    ['#fa795a','#fff2c4','#9d3e31'],['#b2d16d','#efffc9','#5c7139'],['#ffcc4f','#fff8cc','#a45a36'],['#77dcf2','#e4ffff','#3e779f'],['#ff77df','#ffffff','#764caa']
  ];
  function resize(){const d=Math.min(devicePixelRatio||1,2);canvas.width=Math.floor(innerWidth*d);canvas.height=Math.floor(innerHeight*d);ctx.setTransform(d,0,0,d,0,0)}
  addEventListener('resize',resize);resize();
  function camera(){const p=snapshot?.players?.find(v=>v.id===selfId);if(!p)return{x:0,y:0};return{x:Math.max(0,Math.min(world.width-innerWidth,p.x-innerWidth*.43)),y:Math.max(0,Math.min(world.height-innerHeight,p.y-innerHeight*.56))}}
  function shape(index){
    const [main,light,dark]=skins[index%skins.length];
    // Each entry has a distinct chassis, grip, muzzle and signature attachment.
    const cfg=[
      [25,9,10,'sight'],[21,8,7,'twin'],[39,12,15,'pump'],[45,8,11,'scope'],[57,7,17,'longscope'],
      [28,7,8,'drum'],[27,16,15,'orb'],[35,8,7,'coil'],[34,6,8,'bow'],[43,9,10,'double'],
      [31,7,9,'fork'],[29,7,9,'curve'],[39,6,12,'spear'],[31,17,18,'tank'],[22,10,7,'bubble'],
      [36,11,15,'triple'],[47,8,12,'leaf'],[28,9,9,'star'],[34,9,9,'crystal'],[38,8,8,'prism']
    ][index%20];
    const [length,height,grip,detail]=cfg;
    ctx.lineJoin='round';ctx.lineCap='round';
    // dark, chunky outline keeps the art readable over any background
    ctx.fillStyle='#182238';ctx.strokeStyle='#11182a';ctx.lineWidth=2.6;
    ctx.beginPath();ctx.roundRect(-12,-height/2-2,length+17,height+4,4);ctx.fill();ctx.stroke();
    ctx.fillStyle=main;ctx.beginPath();ctx.roundRect(-10,-height/2,length,height,3);ctx.fill();
    ctx.fillStyle=light;ctx.fillRect(-6,-height/2+2,Math.max(8,length-14),2.2);
    ctx.fillStyle=dark;
    if(detail==='pump'){ctx.fillRect(7,height/2-1,24,4);ctx.fillRect(12,height/2+3,18,2)}
    if(detail==='scope'||detail==='longscope'){ctx.fillRect(10,-height/2-6,16,5);ctx.fillStyle=light;ctx.fillRect(14,-height/2-5,8,2)}
    if(detail==='twin'){ctx.fillRect(length-2,-height/2+1,12,3);ctx.fillRect(length-2,height/2-4,12,3)}
    if(detail==='drum'||detail==='tank'){ctx.beginPath();ctx.ellipse(12,height/2+4,8,6,0,0,Math.PI*2);ctx.fill();ctx.fillStyle=light;ctx.fillRect(8,height/2+3,8,2)}
    if(detail==='orb'||detail==='bubble'||detail==='crystal'||detail==='prism'){ctx.fillStyle=light;ctx.beginPath();if(detail==='crystal'){ctx.moveTo(12,0);ctx.lineTo(20,-9);ctx.lineTo(28,0);ctx.lineTo(20,9);ctx.closePath()}else if(detail==='prism'){ctx.moveTo(13,-8);ctx.lineTo(27,-5);ctx.lineTo(31,0);ctx.lineTo(27,5);ctx.lineTo(13,8);ctx.closePath()}else ctx.arc(20,0,7,0,Math.PI*2);ctx.fill();ctx.strokeStyle=dark;ctx.lineWidth=2;ctx.stroke()}
    if(detail==='coil'){ctx.strokeStyle=light;ctx.lineWidth=2;for(let i=0;i<3;i++){ctx.beginPath();ctx.arc(15+i*6,0,5,0,Math.PI*1.6);ctx.stroke()}}
    if(detail==='bow'||detail==='curve'||detail==='spear'||detail==='fork'){ctx.strokeStyle=light;ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(0,-height-4);ctx.quadraticCurveTo(22,0,0,height+4);ctx.stroke();ctx.strokeStyle='#f7f4df';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(0,-height-3);ctx.lineTo(0,height+3);ctx.stroke();if(detail==='fork'){ctx.beginPath();ctx.moveTo(length,0);ctx.lineTo(length+9,-7);ctx.moveTo(length,0);ctx.lineTo(length+9,0);ctx.moveTo(length,0);ctx.lineTo(length+9,7);ctx.stroke()}}
    if(detail==='star'){ctx.fillStyle=light;ctx.beginPath();for(let i=0;i<10;i++){const a=i*Math.PI/5,r=i%2?4:10;ctx.lineTo(20+Math.cos(a)*r,Math.sin(a)*r)}ctx.closePath();ctx.fill()}
    if(detail==='double'||detail==='triple'){ctx.fillStyle=light;const n=detail==='triple'?3:2;for(let i=0;i<n;i++){ctx.beginPath();ctx.arc(8+i*9,0,3,0,Math.PI*2);ctx.fill()}}
    if(detail==='leaf'){ctx.fillStyle=light;ctx.beginPath();ctx.ellipse(18,-7,9,4,-.4,0,Math.PI*2);ctx.fill();ctx.strokeStyle=dark;ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(11,-4);ctx.lineTo(26,-10);ctx.stroke()}
    // grip, trigger guard and bright muzzle cap
    ctx.fillStyle=dark;ctx.beginPath();ctx.moveTo(1,height/2-1);ctx.lineTo(grip,height/2-1);ctx.lineTo(grip-4,height/2+10);ctx.lineTo(5,height/2+10);ctx.closePath();ctx.fill();
    ctx.strokeStyle=light;ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(8,height/2,4,0,Math.PI);ctx.stroke();
    ctx.fillStyle='#e8faff';ctx.fillRect(length+3,-2,4,4);ctx.fillStyle=light;ctx.fillRect(length+7,-1,3,2);
    // small individual markings
    ctx.fillStyle='#ffffffaa';ctx.fillRect(-5,0,5,2);ctx.fillRect(-2,-4,2,2);
  }
  function draw(){
    ctx.clearRect(0,0,innerWidth,innerHeight);
    if(snapshot){const c=camera();
      for(const p of snapshot.players||[]){if(!p.alive||!p.weapon)continue;const id=Number((p.weapon.id||'').replace('weapon-',''));if(!Number.isFinite(id))continue;
        const x=p.x-c.x+21+Math.cos(p.angle||0)*13,y=p.y-c.y+27+Math.sin(p.angle||0)*7;
        ctx.save();ctx.translate(x,y);ctx.rotate(p.angle||0);shape(id);ctx.restore();
      }
      for(const d of snapshot.drops||[]){const id=Number((d.weapon?.id||'').replace('weapon-',''));if(!Number.isFinite(id))continue;const bob=Math.sin(performance.now()*.005+d.x)*4;ctx.save();ctx.translate(d.x-c.x,d.y-c.y+bob+18);ctx.rotate(-.16);ctx.scale(.68,.68);shape(id);ctx.restore();}
    }
    requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);
})();
