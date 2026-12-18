async function formatSource(lang, code) {
  if (lang === "sql") {
    const sql = await import("sql-formatter");
    return sql.format(code,{language:"sqlite",keywordCase:"upper"});
  }
  if (lang === "rust") {
    const rust = await import("@scalar/rust-fmt");
    const {default:url}=await import("@scalar/rust-fmt/wasm?url");
    const response=await fetch(url);
    if(!response.ok) throw Error("Не удалось загрузить Rustfmt");
    const bytes=new Uint8Array(await response.arrayBuffer());
    // Some servers mark the .br asset as Content-Encoding: br.
    if(bytes[0]===0 && bytes[1]===97 && bytes[2]===115 && bytes[3]===109){
      await rust.init({bytes});
    }else{
      const compressed=URL.createObjectURL(new Blob([bytes]));
      try{await rust.init({url:compressed})}
      finally{URL.revokeObjectURL(compressed)}
    }
    return rust.format(code);
  }
  if (["cpp","go","python"].includes(lang)) {
    const mod = await (lang==="python" ? import("@wasm-fmt/ruff_fmt/vite") :
      lang==="go" ? import("@wasm-fmt/gofmt/vite") : import("@wasm-fmt/clang-format/vite"));
    await mod.default();
    if (lang==="cpp") return mod.format(code,"main.cpp","LLVM");
    if (lang==="python") return mod.format(code,"main.py");
    return mod.format(code);
  }
  const prettier=await import("prettier/standalone");
  const plugins=await Promise.all([import("prettier/plugins/estree"),import("prettier/plugins/babel"),
    import("prettier/plugins/html"),import("prettier/plugins/postcss")]);
  return prettier.format(code,{parser:lang==="javascript"?"babel":lang,plugins,printWidth:90});
}

self.onmessage=async ({data:{code,lang}})=>{
  try{
    const formatted=await formatSource(lang,code);
    if(typeof formatted!=="string" || !formatted.trim())throw Error("Пустой результат");
    self.postMessage({formatted});
  }catch(error){self.postMessage({error:String(error.message||error).slice(0,220)})}
};
