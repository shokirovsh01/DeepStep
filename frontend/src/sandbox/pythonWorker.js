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
