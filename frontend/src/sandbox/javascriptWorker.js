const LIMIT = 16384;

function format(value) {
  if (value && typeof value === "object") {
    try { return JSON.stringify(value); }
    catch { return String(value); }
  }
  return String(value);
}

self.onmessage = async ({ data: { code, graph } }) => {
  const result = { status: "success", stdout: "", stderr: "" };
  const reply = self.postMessage.bind(self);

  function write(channel, values) {
    if (result[channel].length < LIMIT) {
      const line = values.map(format).join(" ") + "\n";
      result[channel] += line.slice(0, LIMIT - result[channel].length);
    }
  }

  console.log = console.info = (...values) => write("stdout", values);
  console.warn = console.error = (...values) => write("stderr", values);

  const urls = new Map();
  function moduleUrl({name,code: source,links}){
    for(const {start,end,target,quoted} of links){
      const dependency = urls.get(target);
      source = source.slice(0,start) + (quoted ? JSON.stringify(dependency) : dependency) + source.slice(end);
    }
    urls.set(name, URL.createObjectURL(new Blob([source], {type:"text/javascript"})));
  }
  try {
    const modules=graph || [{name:"main.js",code,links:[]}];
    for(const item of modules)moduleUrl(item);
    await import(urls.get(modules.at(-1).name));
  } catch (error) {
    result.status = "error";
    const message = error instanceof Error ? error.stack || error.message : String(error);
    let diagnostic = message;
    for(const [name,url] of urls)diagnostic=diagnostic.replaceAll(url,name);
    write("stderr", [diagnostic]);
  } finally {
    for(const url of urls.values())URL.revokeObjectURL(url);
  }

  reply(result);
};
