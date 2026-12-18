const outputLimit = 16 * 1024;

function capture() {
  const buffer = new Uint8Array(outputLimit);
  let size = 0;
  let truncated = false;

  return {
    write(bytes) {
      const count = Math.min(bytes.length, buffer.length - size);
      buffer.set(bytes.subarray(0, count), size);
      size += count;
      truncated ||= count < bytes.length;
    },
    text() {
      return new TextDecoder().decode(buffer.subarray(0, size)) + (truncated ? "\n[…]" : "");
    },
  };
}

self.onmessage = async ({ data }) => {
  const { code, moduleSource, wasmBytes } = data;
  const moduleUrl = URL.createObjectURL(new Blob([moduleSource], { type: "text/javascript" }));
  const wasmUrl = URL.createObjectURL(new Blob([wasmBytes], { type: "application/wasm" }));
  const stdout = capture();
  const stderr = capture();

  try {
    const { loadMicroPython } = await import(moduleUrl);
    const python = await loadMicroPython({
      url: wasmUrl,
      linebuffer: false,
      stdout: stdout.write,
      stderr: stderr.write,
    });

    try {
      const {files = [], entry = "main.py"} = data;
      const fs = python.FS;
      fs.mkdirTree("/project");
      for (const {name, code: body} of files) {
        if (name.split("/").some(part => !part || part===".." || part===".")) throw Error("Некорректный путь");
        const path = "/project/" + name;
        fs.mkdirTree(path.slice(0,path.lastIndexOf("/")));
        fs.writeFile(path,body);
      }
      fs.chdir("/project");
      const folder = entry.split("/").slice(0,-1).join("/");
      python.runPython("import sys; sys.path.insert(0, '/project'); sys.path.insert(0, " +
        JSON.stringify("/project/" + folder) + "); del sys");
      python.runPython(code);
      self.postMessage({ status: "success", stdout: stdout.text(), stderr: stderr.text() });
    } catch (error) {
      self.postMessage({
        status: "error",
        stdout: stdout.text(),
        stderr: stderr.text() || String(error.message || error),
      });
    }
  } catch {
    self.postMessage({ status: "unavailable" });
  } finally {
    URL.revokeObjectURL(moduleUrl);
    URL.revokeObjectURL(wasmUrl);
  }
};
