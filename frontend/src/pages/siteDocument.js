export function documentFor(files,debug=true){
 const join=ext=>files.filter(f=>f.name.endsWith(ext)).map(f=>f.code).join("\n");
 const css=join(".css").replace(/<\/style/gi,"<\\/style");
 const scripts=files.filter(f=>f.name.endsWith(".js")).map(f=>'<script>'+f.code.replace(/<\/script/gi,"<\\/script")+'\n//# sourceURL='+f.name+'</script>').join("");
 return `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width">
 <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; base-uri 'none'; form-action 'none'">
 <style>${css}</style>
 ${debug?`<script>
 let lines=0;
 function report(...args){if(lines++<80)parent.postMessage({studio:args.map(String).join(" ").slice(0,800)},"*")}
 console.log=console.warn=console.error=report;
 addEventListener("error",e=>report(e.message,e.filename,e.lineno));
 addEventListener("unhandledrejection",e=>report(e.reason));
 </script>`:""}
 ${files[0].code}
 ${scripts}`;
}

