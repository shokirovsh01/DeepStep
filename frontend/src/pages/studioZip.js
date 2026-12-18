import { zipSync, strToU8 } from "fflate";

export function studioZip(files) {
  const entries = Object.create(null);
  const names = new Set();
  for (const { name, code } of files) {
    if (
      !/^(index\.html|[a-zA-Z0-9_-]{1,45}\.(css|js))$/.test(name) ||
      names.has(name.toLowerCase())
    )
      throw new Error(
        "Проверь имена файлов. Они должны различаться даже без учёта регистра.",
      );
    names.add(name.toLowerCase());
    entries["DeepStep/" + name] = strToU8(code);
  }
  const tags = (ext) =>
    files
      .filter((f) => f.name.endsWith(ext))
      .map(({ name }) =>
        ext === ".css"
          ? '<link rel="stylesheet" href="./' + name + '">'
          : '<script src="./' + name + '"></script>',
      )
      .join("\n");
  entries["DeepStep/index.html"] = strToU8(`<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
${tags(".css")}
</head><body>
${files[0].code}
${tags(".js")}
</body></html>`);
  return zipSync(entries);
}
