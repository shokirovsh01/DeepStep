// A fullscreen ray per pixel. Distances, the cloud layer and the camera share world coordinates.
const vertex = `#version 300 es
out vec2 uv;
void main(){
  vec2 corner=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  uv=corner*2.-1.;
  gl_Position=vec4(uv,0.,1.);
}`;

const fragment = `#version 300 es
precision highp float;
precision highp sampler3D;
in vec2 uv;
out vec4 color;
uniform sampler2D rock;
uniform sampler3D vapor;
uniform float progress, aspect, seed;
uniform vec3 tint;
uniform int biome;
float heightAt(vec2 p){
  float ridge=textureLod(rock,p*.021+seed+.17,0.).r;
  float valley=smoothstep(1.,11.,abs(p.x-2.4*sin(p.y*.19)));
  float h=ridge*(1.1+valley*6.);
  if(biome==2 || biome==3) h=mix(h,floor(h*1.6)/1.6,.55);
  if(biome==4) h*=1.22;
  return h;
}
float density(vec3 p){
  float shape=max(0.,1.-abs(p.y-9.)*.34);
  vec3 q=p*vec3(.043,.07,.043)+seed;
  float n=textureLod(vapor,q,0.).r;
  n+=.38*textureLod(vapor,q*2.6,0.).r;
  return smoothstep(.64,1.11,n+.38*shape-.2)*shape;
}
void main(){
  float down=smoothstep(.32,.56,progress);
  float up=smoothstep(.74,.89,progress);
  float altitude=1.-down+up;
  float z=(progress-.32)*66.;
  vec3 eye=vec3(2.4*sin(z*.19),2.2+14.*altitude+.18*sin(z*.42),z);
  vec2 screen=uv*vec2(aspect,1.)*.64;
  float pitch=(aspect<1.?.25:.105)+.68*altitude;
  vec3 ray=normalize(vec3(screen.x,screen.y*cos(pitch)-sin(pitch),cos(pitch)+screen.y*sin(pitch)));
  vec3 sun=normalize(vec3(.30*aspect,.18,1.));
  float glow=max(0.,dot(ray,sun));
  vec3 haze=mix(tint,vec3(1.),.31);
  vec3 sky=mix(haze,vec3(.023,.045,.14),smoothstep(-.05,.65,ray.y));
  sky+=vec3(1.,.87,.67)*(.43*pow(glow,22.)+.7*pow(glow,440.)+smoothstep(.998,.9988,glow));
  vec3 result=sky;
  float sea=(biome==1 || biome==5)?.69:(biome==4?.39:0.);
  float distanceTravelled=.15;
  vec3 pos=eye;
  if(ray.y<.32){
    for(int j=0;j<54;j++){
      pos=eye+ray*distanceTravelled;
      float delta=pos.y-max(sea,heightAt(pos.xz));
      if(delta<.018 || distanceTravelled>60.) break;
      distanceTravelled+=max(.036,delta*.56+distanceTravelled*.014);
    }
    if(distanceTravelled<60. && pos.y-max(sea,heightAt(pos.xz))<.34){
      vec2 dx=vec2(.052,0.);
      vec3 normal=normalize(vec3(heightAt(pos.xz-dx)-heightAt(pos.xz+dx),.104,heightAt(pos.xz-dx.yx)-heightAt(pos.xz+dx.yx)));
      float light=max(0.,dot(normal,normalize(vec3(.8,.55,.6))));
      float grain=textureLod(rock,pos.xz*.22,0.).r;
      vec3 base=mix(vec3(.07,.065,.12),tint,.21+grain*.68);
      base=mix(base,vec3(.93,.94,1.),smoothstep(2.8,4.7,pos.y+grain)*max(normal.y,0.));
      result=base*(.26+light*.9);
      if(sea>0. && pos.y<sea+.04){
        float shine=pow(max(0.,dot(reflect(ray,normalize(vec3(.07*(grain-.4),1.,.013))),sun)),180.);
        result=biome==4?vec3(1.,.13,.035)*(.6+grain):mix(tint*.23,sky,.36)+shine;
      }
      result=mix(result,haze,1.-exp(-.065*distanceTravelled));
    }else distanceTravelled=60.;
  }else distanceTravelled=60.;
  // Integrate only the part of the ray inside the cloud bank and in front of the terrain.
  float dy=abs(ray.y)<.001?.001:ray.y;
  vec2 edges=(vec2(6.,12.)-eye.y)/dy;
  float a=max(0.,min(edges.x,edges.y)), b=min(min(32.,distanceTravelled),max(edges.x,edges.y));
  if(b>a){
    float stride=(b-a)/14.;
    float trans=1.;
    vec3 fog=vec3(0.);
    for(int j=0;j<14;j++){
      vec3 point=eye+ray*(a+(float(j)+.5)*stride);
      float d=density(point);
      float alpha=1.-exp(-d*stride*.85);
      vec3 lit=mix(tint*.59,vec3(1.,.98,.96),clamp(.51+.14*(point.y-9.)+.24*glow-.26*d,0.,1.));
      fog+=trans*alpha*lit;
      trans*=1.-alpha;
      if(trans<.025) break;
    }
    result=result*trans+fog;
  }
  color=vec4(result*(1.-.12*dot(uv,uv)),1.);
}`;

const colors = [[1,.64,.29],[.22,.88,.8],[.44,.71,1],[.72,.4,1],[1,.29,.32],[.61,.54,1]];

function noiseMaps(gl) {
  let state=318;
  const random=()=> (state=Math.imul(state,1664525)+1013904223>>>0)/4294967296;
  const field=Float32Array.from({length:65536},random);
  function sample(x,y,period){
    const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j;
    const read=(a,b)=>field[(a%period)+256*(b%period)];
    return (1-v)*(read(i,j)*(1-u)+read(i+1,j)*u)+v*(read(i,j+1)*(1-u)+read(i+1,j+1)*u);
  }
  const size=512;
  const heights=new Uint8Array(size*size);
  for(let i=0;i<heights.length;i++){
    let x=(i%size)/size,y=Math.floor(i/size)/size,n=0;
    for(let f=4;f<=256;f*=2) n+=Math.abs(sample(x*f,y*f,f)-.5)*4/f;
    heights[i]=Math.min(255,Math.round(320*n*n));
  }
  function bind(unit,target){
    const texture=gl.createTexture();
    gl.activeTexture(gl.TEXTURE0+unit);
    gl.bindTexture(target,texture);
    gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(target,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    return texture;
  }
  const ground=bind(0,gl.TEXTURE_2D);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,size,size,0,gl.RED,gl.UNSIGNED_BYTE,heights);
  const clouds=bind(1,gl.TEXTURE_3D);
  gl.texImage3D(gl.TEXTURE_3D,0,gl.R8,16,16,16,0,gl.RED,gl.UNSIGNED_BYTE,Uint8Array.from({length:4096},()=>255*random()));
  return [ground,clouds];
}

export function makeSurface(canvas){
  const gl=canvas.getContext("webgl2",{alpha:false,antialias:false,depth:false,powerPreference:"low-power"});
  if(!gl) return null;
  const program=gl.createProgram();
  for(const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
    const shader=gl.createShader(type);
    gl.shaderSource(shader,source);
    gl.compileShader(shader);
    gl.attachShader(program,shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)){
    console.warn(gl.getProgramInfoLog(program));
    gl.deleteProgram(program);
    return null;
  }
  gl.useProgram(program);
  const maps=noiseMaps(gl);
  const uniform=name=>gl.getUniformLocation(program,name);
  gl.uniform1i(uniform("rock"),0);
  gl.uniform1i(uniform("vapor"),1);
  const locations=["progress","aspect","seed","biome","tint"].map(uniform);
  let budget=innerWidth<760?135000:320000;
  let last=0, costly=0;
  return {
    paint(index,p,width,height){
      const now=performance.now();
      const elapsed=now-last;
      last=now;
      if(elapsed>32 && elapsed<180) costly++;
      else costly=Math.max(0,costly-1);
      if(costly>=4){
        costly=0;
        budget=Math.max(44000,budget*.6);
      }
      if(gl.isContextLost() || !height) return false;
      const scale=Math.min(1,Math.sqrt(budget/(width*height)));
      const w=Math.round(width*scale),h=Math.round(height*scale);
      if(canvas.width!==w || canvas.height!==h){
        canvas.width=w;canvas.height=h;
        gl.viewport(0,0,w,h);
      }
      gl.uniform1f(locations[0],p);
      gl.uniform1f(locations[1],width/height);
      gl.uniform1f(locations[2],index*.137);
      gl.uniform1i(locations[3],index);
      gl.uniform3fv(locations[4],colors[index]);
      gl.drawArrays(gl.TRIANGLES,0,3);
      return true;
    },
    dispose(){
      maps.forEach(texture=>gl.deleteTexture(texture));
      gl.deleteProgram(program);
    }
  };
}


// Low-power path: project terrain strips from the horizon towards the viewer.
export function lightSurface(canvas){
  const ctx=canvas.getContext("2d",{alpha:false});
  if(!ctx) return null;
  const field=Float32Array.from({length:256*256},(_,i)=>{
    const x=i&255,z=i>>8;
    return Math.abs(Math.sin(x*.13+Math.cos(z*.13))*Math.sin(z*.18+x*.09))+
      .28*Math.sin(x*.38+z*.41)+.12*Math.sin(x*.8-z*.62);
  });
  const cloud=document.createElement("canvas");
  cloud.width=256;cloud.height=128;
  const c=cloud.getContext("2d");
  if(!c)return null;
  for(let i=0;i<42;i++){
    const x=50+150*(.5+.5*Math.sin(i*44)),y=49+31*Math.cos(i*33);
    const g=c.createRadialGradient(x,y,0,x,y,42);
    g.addColorStop(0,"#fffef36b");g.addColorStop(1,"#ffffff00");
    c.fillStyle=g;c.fillRect(x-42,y-42,84,84);
  }
  return {
    simple:true,
    dispose(){},
    paint(index,p,width,height){
      const ratio=Math.min(1,Math.sqrt(72000/(width*height)));
      const w=Math.round(width*ratio),h=Math.round(height*ratio);
      if(!w||!h) return false;
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
      const t=Math.min(1,Math.max(0,(p-.32)/.24),Math.max(0,(.89-p)/.15));
      const lift=1-t*t*(3-2*t);
      const horizon=h*((w<h?.31:.42)-lift*.33);
      const rgb=colors[index].map(v=>Math.floor(255*v));
      const tone=f=>"rgb("+rgb.map(v=>Math.round(v*f)).join(",")+")";
      const sky=ctx.createLinearGradient(0,0,0,Math.max(1,horizon+h*.15));
      sky.addColorStop(0,"#122047");sky.addColorStop(1,tone(1));
      ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
      ctx.fillStyle="#fff7da";ctx.beginPath();ctx.arc(w*.73,horizon-h*.1,h*.05,0,7);ctx.fill();
      const z=p*80+index*27;
      const focal=h*.73;
      for(let d=84;d>1.4;d*=.926){
        const row=Math.floor(z+d),frac=z+d-row;
        ctx.fillStyle=tone(.14+.77*d/84);
        ctx.beginPath();ctx.moveTo(0,h);
        for(let i=0;i<=48;i++){
          const x=(i/48-.5)*w*d/focal+3*Math.sin(z*.1);
          const col=Math.floor(x),u=x-col;
          const at=j=>field[(j&255)*256+(col&255)]*(1-u)+field[(j&255)*256+((col+1)&255)]*u;
          const peak=(at(row)*(1-frac)+at(row+1)*frac)*Math.min(6,Math.abs(x)*.57);
          ctx.lineTo(i*w/48,horizon+focal*(3+lift*17-peak)/d);
        }
        ctx.lineTo(w,h);ctx.fill();
      }
      for(let i=0;i<6;i++){
        const dist=1+lift*16-i*2;
        if(dist<=0) continue;
        const size=w*9/dist;
        ctx.globalAlpha=Math.min(.84,dist);
        ctx.drawImage(cloud,w/2-size*(i%2?.8:.2),horizon-size*.19,size,size*.5);
      }
      ctx.globalAlpha=1;
      return true;
    }
  };
}



