import { execFile } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { promisify } from "node:util";

const run = promisify(execFile);
const root = new URL("../", import.meta.url);
const cardsDirectory = new URL("assets/actividad/", root);
const readme = await readFile(new URL("README.md", root), "utf8");
const illustration = await readFile(new URL("assets/perfil-ilustracion.svg", root), "utf8");
const surface = illustration.match(/<radialGradient id="surface"[^>]*>[\s\S]*?<\/radialGradient>/)?.[0];
const pinGrid = illustration.match(/<pattern id="pin-grid"[^>]*>[\s\S]*?<\/pattern>/)?.[0];
if (!surface || !pinGrid) throw new Error("No se encontró el fondo de la ilustración del perfil.");

const expectedContent = {
  "estadisticas.svg": /Total Stars/i,
  "lenguajes.svg": /Top Languages by Repo/i,
  "horario.svg": /Commits \(/i,
  "contribuciones.svg": /Public Repos/i,
  "rachas.svg": /Contribuciones Totales/i,
};

const sources = new Map();
for (const [, picture] of readme.matchAll(/<picture>([\s\S]*?)<\/picture>/g)) {
  const file = picture.match(/\bsrcset="assets\/actividad\/([\w-]+\.svg)"/)?.[1];
  if (!file) continue;

  const fallback = picture.match(/<img\b[^>]*\bsrc="([^"]+)"/)?.[1];
  if (!Object.hasOwn(expectedContent, file) || !fallback || sources.has(file)) {
    throw new Error(`Referencia de tarjeta inválida: ${file}`);
  }
  const url = new URL(fallback.replaceAll("&amp;", "&"));
  const summaryCard = url.hostname === "github-profile-summary-cards.vercel.app"
    && url.pathname.startsWith("/api/cards/");
  const streakCard = url.hostname === "streak-stats.demolab.com" && url.pathname === "/";
  if (url.protocol !== "https:" || !(summaryCard || streakCard)) {
    throw new Error(`Proveedor de tarjeta no reconocido: ${file}`);
  }
  // Un SVG usado como imagen puede congelar las animaciones de un SVG incrustado.
  if (summaryCard) {
    url.searchParams.set("animation", "none");
    url.searchParams.set("bg_color", "00000000");
    url.searchParams.set("border_color", "00000000");
  }
  if (streakCard) {
    url.searchParams.set("disable_animations", "true");
    url.searchParams.set("background", "00000000");
    url.searchParams.set("hide_border", "true");
  }
  sources.set(file, url);
}
if (sources.size !== Object.keys(expectedContent).length) {
  throw new Error("Se necesitan las cinco referencias de tarjetas en el README.");
}

const cards = await Promise.all(Array.from(sources, async ([file, url], index) => {
  const { stdout } = await run("curl", [
    "--silent", "--show-error", "--fail", "--retry", "2", "--retry-max-time", "22",
    "--connect-timeout", "5", "--max-time", "12", url.href,
  ], { maxBuffer: 256 * 1024 });
  const source = stdout.match(/<svg\b[\s\S]*<\/svg>\s*$/i)?.[0];
  const openingTag = source?.match(/^<svg\b[^>]*>/i)?.[0];
  const width = Number(openingTag?.match(/\bwidth=["']([\d.]+)(?:px)?["']/i)?.[1]);
  const height = Number(openingTag?.match(/\bheight=["']([\d.]+)(?:px)?["']/i)?.[1]);
  if (!source || !(width > 3 && height > 3) || !expectedContent[file].test(source)) {
    throw new Error(`El proveedor no devolvió la tarjeta esperada: ${file}`);
  }

  const embedded = Buffer.from(source, "utf8").toString("base64");
  const borderOffset = (index * 1.3).toFixed(1);
  const entranceDelay = (index * 0.14).toFixed(2);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <!-- Generado por scripts/actualizar-tarjetas.mjs. -->
  <defs>
    ${surface}
    ${pinGrid}
    <linearGradient id="menta-cobre">
      <stop stop-color="#8ccabb"/>
      <stop offset=".6" stop-color="#c3e6d7"/>
      <stop offset="1" stop-color="#dfb199"/>
    </linearGradient>
    <linearGradient id="velo">
      <stop offset=".86" stop-color="#fff"/>
      <stop offset="1" stop-color="#000"/>
    </linearGradient>
    <mask id="entrada" maskUnits="userSpaceOnUse" x="0" y="0" width="${width}" height="${height}">
      <rect class="revelado" width="${Math.ceil(width / 0.84)}" height="${height}" fill="url(#velo)"/>
    </mask>
  </defs>
  <style>
    .reflejo { opacity: 0; }
    @media (prefers-reduced-motion: no-preference) {
      .revelado {
        transform-box: fill-box;
        transform-origin: left center;
        animation: revelar 1.7s ease-out ${entranceDelay}s both;
      }
      .reflejo { animation: recorrer 10s linear -${borderOffset}s infinite; }
    }
    @keyframes revelar {
      from { transform: scaleX(0); }
      to { transform: scaleX(1); }
    }
    @keyframes recorrer {
      0% { opacity: .62; stroke-dashoffset: 0; }
      50% { opacity: .94; }
      100% { opacity: .62; stroke-dashoffset: -100; }
    }
  </style>
  <rect x=".5" y=".5" width="${width - 1}" height="${height - 1}" rx="12" fill="url(#surface)" stroke="#354d48"/>
  <rect x="1" y="1" width="${width - 2}" height="${height - 2}" rx="11.5" fill="url(#pin-grid)"/>
  <image width="${width}" height="${height}" href="data:image/svg+xml;base64,${embedded}" mask="url(#entrada)"/>
  <rect class="reflejo" x="1.5" y="1.5" width="${width - 3}" height="${height - 3}" rx="11"
        pathLength="100" fill="none" stroke="url(#menta-cobre)" stroke-width="1.6"
        stroke-linecap="round" stroke-dasharray="9 91"/>
</svg>
`;
  return { file, svg };
}));

await mkdir(cardsDirectory, { recursive: true });
await Promise.all(cards.map(({ file, svg }) => writeFile(new URL(file, cardsDirectory), svg, "utf8")));
console.log(`Actualizadas ${cards.length} tarjetas de actividad.`);
