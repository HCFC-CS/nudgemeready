const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const root = path.join("exports", "catalogue-edition-1", "Catalogue - Edition 1");
const outDir = path.join("exports", "catalogue-edition-1", "txt");
fs.mkdirSync(outDir, { recursive: true });

const files = fs.readdirSync(root).filter((f) => f.endsWith(".docx")).sort();

function extractDocx(docxPath) {
  const tmp = path.join(outDir, path.basename(docxPath, ".docx") + "_unzip");
  const zipCopy = path.join(outDir, path.basename(docxPath, ".docx") + ".zip");
  fs.rmSync(tmp, { recursive: true, force: true });
  fs.mkdirSync(tmp, { recursive: true });
  fs.copyFileSync(docxPath, zipCopy);

  execFileSync(
    "powershell",
    [
      "-NoProfile",
      "-Command",
      `Expand-Archive -LiteralPath '${zipCopy.replace(/'/g, "''")}' -DestinationPath '${tmp.replace(/'/g, "''")}' -Force`
    ],
    { stdio: "pipe" }
  );
  fs.rmSync(zipCopy, { force: true });

  const xml = fs.readFileSync(path.join(tmp, "word", "document.xml"), "utf8");
  const paras = [];
  for (const chunk of xml.split(/<\/w:p>/)) {
    const texts = [...chunk.matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)].map((m) => m[1]);
    const line = texts
      .join("")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .trim();
    if (line) paras.push(line);
  }
  fs.rmSync(tmp, { recursive: true, force: true });
  return paras;
}

for (const f of files) {
  const paras = extractDocx(path.join(root, f));
  const out = path.join(outDir, f.replace(/\.docx$/, ".txt"));
  fs.writeFileSync(out, paras.join("\n"), "utf8");
  console.log(`${f} -> ${paras.length} lines`);
}
