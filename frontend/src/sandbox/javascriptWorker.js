const LIMIT = 16384;

function format(value) {
  if (value && typeof value === "object") {
    try { return JSON.stringify(value); }
    catch { return String(value); }
  }
  return String(value);
}

self.onmessage = async ({ data: { code } }) => {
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

  const url = URL.createObjectURL(new Blob([code], { type: "text/javascript" }));
  try {
    await import(url);
  } catch (error) {
    result.status = "error";
    const message = error instanceof Error ? error.stack || error.message : String(error);
    write("stderr", [message.replaceAll(url, "main.js")]);
  } finally {
    URL.revokeObjectURL(url);
  }

  reply(result);
};
