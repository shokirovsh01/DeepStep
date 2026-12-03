// An opaque frame keeps the worker separate from DeepStep's origin.
const framePage = `<!doctype html>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval' blob:; worker-src blob:; connect-src blob:">
<script>
  addEventListener("message", (event) => {
    if (event.source !== parent) return;
    const { source, job } = event.data;
    let worker;
    let url;

    function finish(result) {
      worker?.terminate();
      if (url) URL.revokeObjectURL(url);
      parent.postMessage(result, "*");
    }

    try {
      url = URL.createObjectURL(new Blob([source], { type: "text/javascript" }));
      worker = new Worker(url);
      worker.onmessage = ({ data }) => finish(data);
      worker.onerror = () => finish({ status: "unavailable" });
      worker.postMessage(job, job.wasmBytes ? [job.wasmBytes] : []);
    } catch {
      finish({ status: "unavailable" });
    }
  }, { once: true });
</script>`;

export function runBrowserWorker(name, source, job, transfer = []) {
  return new Promise((resolve, reject) => {
    const frame = document.createElement("iframe");
    frame.hidden = true;
    frame.title = name;
    frame.setAttribute("sandbox", "allow-scripts");
    frame.srcdoc = framePage;

    function finish(result) {
      clearTimeout(timer);
      window.removeEventListener("message", onResult);
      frame.remove();
      if (result.status === "unavailable") {
        reject(new Error("Could not start the browser runtime."));
      } else {
        resolve({
          ...result,
          mode: "browser",
          stdout: typeof result.stdout === "string" ? result.stdout.slice(0, 17000) : "",
          stderr: typeof result.stderr === "string" ? result.stderr.slice(0, 17000) : "",
        });
      }
    }

    function onResult(event) {
      if (event.source !== frame.contentWindow || event.origin !== "null") return;
      const { status, stdout, stderr } = event.data || {};
      if (["success", "error", "unavailable"].includes(status)) {
        finish({ status, stdout, stderr });
      }
    }

    const timer = setTimeout(() => finish({ status: "timeout" }), 5000);
    window.addEventListener("message", onResult);
    frame.addEventListener("load", () => {
      frame.contentWindow.postMessage({ source, job }, "*", transfer);
    }, { once: true });
    document.body.append(frame);
  });
}
