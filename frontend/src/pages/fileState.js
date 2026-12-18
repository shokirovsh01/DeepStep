export const extensions = {python:"py", javascript:"js", cpp:"cpp", rust:"rs", go:"go"};

export function cleanPath(raw, lang, existing) {
  let name = raw.trim().replaceAll("\\","/");
  const ext = "." + extensions[lang];
  if (!name.split("/").at(-1).includes(".")) name += ext;
  const parts = name.split("/");
  if (name.length > 100 || parts.length > 6 || !name.endsWith(ext) ||
      parts.some(p=>!/^[-\p{L}\p{N}_][\p{L}\p{N}_. -]*$/u.test(p) || /[. ]$/.test(p)))
    throw Error("Укажи путь до 100 символов, например src/main" + ext);
  name = name.normalize("NFC");
  const key = name.toLowerCase();
  if (existing.some(p=>{
    const other = p.toLowerCase();
    return other===key || key.startsWith(other+"/") || other.startsWith(key+"/");
  })) throw Error("Файл или папка с таким именем уже есть.");
  return name;
}

export function initial(lang) {
  const name = "main." + extensions[lang.id];
  return {files:[{name,code:lang.sample}], tabs:[name], active:name};
}

export function valid(state, lang) {
  try {
    const names = [];
    for (const file of state.files) {
      if (typeof file.code!=="string" || file.code.length>16000 || cleanPath(file.name,lang,names)!==file.name) return false;
      names.push(file.name);
    }
    return names.length<=40 && Array.isArray(state.tabs) && state.tabs.every(t=>names.includes(t)) &&
      new Set(state.tabs).size===state.tabs.length && state.tabs.includes(state.active);
  } catch { return false; }
}

export function openFile(state,name) {
  return {...state,active:name,tabs:state.tabs.includes(name)?state.tabs:[...state.tabs,name]};
}

export function closeFile(state,name,remove=false) {
  const files = state.files.filter(f=>!remove || f.name!==name);
  if (!files.length) return state;
  const tabs = state.tabs.filter(t=>t!==name);
  if (!tabs.length) tabs.push((files.find(f=>f.name!==name)||files[0]).name);
  return {files,tabs,active:state.active===name?tabs.at(-1):state.active};
}

export function renameFile(state,name) {
  const rename = p=>p===state.active?name:p;
  return {active:name,tabs:state.tabs.map(rename),files:state.files.map(f=>({...f,name:rename(f.name)}))};
}

export function tree(files) {
  const root = new Map();
  for(const file of files){
    const parts=file.name.split("/");
    const leaf=parts.pop();
    let dir=root;
    for(const part of parts){
      if(!dir.has(part))dir.set(part,new Map());
      dir=dir.get(part);
    }
    dir.set(leaf,file.name);
  }
  return root;
}
