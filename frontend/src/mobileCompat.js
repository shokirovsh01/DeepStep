// Run before any module reads browser preferences.
for (const name of ["localStorage","sessionStorage"]) {
  try {
    window[name].getItem("lang");
  } catch {
    const values=new Map();
    Object.defineProperty(window,name,{configurable:true,value:{
      get length(){return values.size},
      key:i=>Array.from(values.keys())[i]??null,
      getItem:key=>values.get(String(key))??null,
      setItem:(key,value)=>values.set(String(key),String(value)),
      removeItem:key=>values.delete(String(key)),
      clear:()=>values.clear(),
    }});
    window.deepStepTemporaryStorage=true;
  }
}

function provide(target,key,value){
  if(target && !target[key])Object.defineProperty(target,key,{value,configurable:true,writable:true});
}
provide(Object,"hasOwn",(obj,key)=>Object.prototype.hasOwnProperty.call(obj,key));
for(const proto of [Array.prototype,String.prototype]){
  provide(proto,"at",function(index){
    const i=Math.trunc(Number(index)||0);
    return this[i<0?this.length+i:i];
  });
}
provide(String.prototype,"replaceAll",function(search,value){
  if(search instanceof RegExp)return String(this).replace(search,value);
  return String(this).split(search).join(value);
});
if(window.crypto?.getRandomValues){
  provide(window.crypto,"randomUUID",()=>{
    const b=crypto.getRandomValues(new Uint8Array(16));
    b[6]=(b[6]&15)|64;
    b[8]=(b[8]&63)|128;
    return Array.from(b,(v,i)=>([4,6,8,10].includes(i)?"-":"")+v.toString(16).padStart(2,"0")).join("");
  });
}
const media=window.matchMedia("screen");
if(!media.addEventListener && media.addListener){
  const match=window.matchMedia.bind(window);
  window.matchMedia=query=>{
    const m=match(query);
    m.addEventListener=(_,fn)=>m.addListener(fn);
    m.removeEventListener=(_,fn)=>m.removeListener(fn);
    return m;
  };
}

// Recover once when a previous tab requests a chunk from an older release.
window.addEventListener("vite:preloadError",event=>{
  if(!navigator.onLine || window.deepStepTemporaryStorage)return;
  try{
    const key="deepstep-preload-retry";
    if(Date.now()-Number(sessionStorage.getItem(key)||0)<60000)return;
    sessionStorage.setItem(key,String(Date.now()));
    event.preventDefault();
    location.reload();
  }catch{/* Browser blocked storage writes. */}
});
