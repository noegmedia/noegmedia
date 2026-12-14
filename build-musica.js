/**
 * build-musica.js - NoéGMedia
 * Genera musica/{slug}.html por cada canción publicada y reconstruye musica.html
 * Las canciones se publican desde editor.html (sección "Música").
 */
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'fs';
import { join, basename } from 'path';

const DIR = 'musica';
const BASE = 'https://www.noegmedia.es';

// ─── FRONT MATTER ───
function parseFrontMatter(contenido) {
  const match = contenido.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) return { meta: {}, cuerpo: contenido };
  const meta = {};
  match[1].split(/\r?\n/).forEach(linea => {
    const idx = linea.indexOf(':');
    if (idx === -1) return;
    meta[linea.slice(0, idx).trim()] = linea.slice(idx + 1).trim().replace(/^["']|["']$/g, '');
  });
  return { meta, cuerpo: match[2].trim() };
}

// ─── UTILIDADES ───
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const abs = ruta => ruta.startsWith('http') ? ruta : `${BASE}${ruta}`;

function formatFecha(str) {
  if (!str) return '';
  try {
    return new Date(str.length === 10 ? str + 'T00:00:00Z' : str)
      .toLocaleDateString('es-ES', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
  } catch { return str; }
}
function fechaISO(str) {
  if (!str) return '';
  try { return new Date(str.length === 10 ? str + 'T00:00:00Z' : str).toISOString(); }
  catch { return ''; }
}

// ID de 11 caracteres de cualquier enlace de YouTube
function ytId(url) {
  const m = url && url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/);
  return m ? m[1] : '';
}

// Spotify y SoundCloud (el campo Audio, por si no es YouTube)
function embedUrl(url) {
  if (!url) return '';
  let m;
  if ((m = url.match(/open\.spotify\.com\/(?:intl-\w+\/)?(track|album|playlist)\/(\w+)/)))
    return `https://open.spotify.com/embed/${m[1]}/${m[2]}`;
  if (url.includes('soundcloud.com'))
    return `https://w.soundcloud.com/player/?url=${encodeURIComponent(url)}&color=%23007a4d`;
  return '';
}

function botonesHtml(meta, embed) {
  const lista = [['spotify', 'Spotify'], ['youtube', 'YouTube'], ['tiktok', 'TikTok'], ['instagram', 'Instagram']];
  if (meta.audio && !embed) lista.unshift(['audio', 'Escuchar']);
  const botones = lista.filter(([k]) => meta[k]).map(([k, l]) =>
    `<a href="${esc(meta[k])}" target="_blank" rel="noopener" class="plat">${l} →</a>`).join('');
  return botones ? `<div class="plats">${botones}</div>` : '';
}

// La letra va en texto plano: respeta los saltos de línea
// Markdown en la letra: títulos, negrita, cursiva, código, enlaces y saltos de línea
function mdLinea(t) {
  return esc(t)
    .replace(/\*\*\*(.+?)\*\*\*/g, '<strong><em>$1</em></strong>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/`(.+?)`/g, '<code>$1</code>')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
}
function bloqueHtml(bloque) {
  let out = '', par = [];
  const cerrar = () => { if (par.length) { out += `<p>${par.join('<br>')}</p>`; par = []; } };
  bloque.split('\n').forEach(linea => {
    const h = linea.match(/^(#{1,3}) (.+)$/);
    if (h) { cerrar(); const n = h[1].length + 1; out += `<h${n}>${mdLinea(h[2])}</h${n}>`; }
    else par.push(mdLinea(linea));
  });
  cerrar();
  return out;
}
const letraHtml = texto => texto.split(/\n{2,}/).map(bloqueHtml).join('');

// ─── ESTILOS ───
const CSS = `
:root{--verde:#007A4D;--verde-o:#005C3A;--verde-c:#E8F5EE;--blanco:#FAFAF7;--negro:#111210;--gris:#6B7280;--gris-c:#9CA3AF;--t:.35s cubic-bezier(.4,0,0.2,1)}
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
html{scroll-behavior:smooth}
body{font-family:'Outfit',system-ui,sans-serif;background:var(--blanco);color:var(--negro);overflow-x:hidden}
a{color:inherit;text-decoration:none}img{max-width:100%;display:block}
.nav{position:fixed;top:0;left:0;right:0;z-index:100;padding:1rem 3rem;display:flex;align-items:center;justify-content:space-between;background:rgba(0,92,58,.97);backdrop-filter:blur(12px);box-shadow:0 1px 0 rgba(0,0,0,.15)}
.nav-logo{height:32px;filter:brightness(0) invert(1)}
.nav-links{display:flex;align-items:center;gap:2.5rem;list-style:none}
.nav-links a{font-size:.9rem;font-weight:500;color:rgba(255,255,255,.8);transition:color var(--t)}
.nav-links a:hover,.nav-links a.activo{color:#fff}
.nav-links .nav-contacto{font-size:.85rem;font-weight:600;padding:.55rem 1.4rem;border-radius:100px;border:1.5px solid rgba(255,255,255,.4);color:#fff}
.nav-links .nav-contacto:hover{background:rgba(255,255,255,.15)}
.burger{display:none;flex-direction:column;gap:5px;background:none;border:none;cursor:pointer;padding:4px}
.burger span{display:block;width:22px;height:1.5px;background:#fff}
.nav-mobile{display:none;position:fixed;inset:0;z-index:99;background:var(--verde-o);flex-direction:column;align-items:center;justify-content:center;gap:2.5rem}
.nav-mobile.open{display:flex}
.nav-mobile a{font-size:2rem;font-weight:900;color:#fff}
.nav-mobile-close{position:absolute;top:1.5rem;right:2rem;background:none;border:none;color:rgba(255,255,255,.5);font-size:1rem;font-family:inherit;cursor:pointer}
.eyebrow{font-size:.75rem;font-weight:600;letter-spacing:.18em;text-transform:uppercase;color:var(--verde);margin-bottom:1rem}
.hero{background:var(--verde);padding:9rem 3rem 4.5rem;position:relative;overflow:hidden}
.hero-in{max-width:900px;margin:0 auto}
.hero .eyebrow{color:rgba(255,255,255,.6)}
.hero h1{font-size:clamp(2.5rem,6vw,5rem);font-weight:900;line-height:1;letter-spacing:-.03em;color:#fff;margin-bottom:1rem}
.hero p{font-size:1.05rem;color:rgba(255,255,255,.6);max-width:520px;line-height:1.7}
.wrap{max-width:900px;margin:0 auto;padding:4rem 3rem 6rem}
.grid{display:grid;grid-template-columns:repeat(2,1fr);gap:2rem}
.card{background:#fff;border-radius:16px;overflow:hidden;border:1px solid rgba(0,122,77,.08);display:flex;flex-direction:column;transition:all var(--t)}
.card:hover{transform:translateY(-4px);box-shadow:0 16px 40px rgba(0,122,77,.1);border-color:rgba(0,122,77,.2)}
.card-cover{height:220px;background:var(--verde-c) center/cover no-repeat;display:flex;align-items:center;justify-content:center;position:relative}
.card-cover .ico{font-size:3.5rem;opacity:.35}
.genero{position:absolute;top:1rem;left:1rem;font-size:.68rem;font-weight:600;letter-spacing:.1em;text-transform:uppercase;background:var(--verde);color:#fff;padding:.3rem .7rem;border-radius:100px}
.card-body{padding:1.5rem;display:flex;flex-direction:column;gap:.5rem;flex:1}
.fecha{font-size:.75rem;font-weight:500;color:var(--gris-c)}
.titulo{font-size:1.15rem;font-weight:900;line-height:1.25;letter-spacing:-.02em}
.resumen{font-size:.87rem;color:var(--gris);line-height:1.65;flex:1}
.leer{font-size:.82rem;font-weight:600;color:var(--verde);margin-top:.5rem}
.vacio{grid-column:1/-1;text-align:center;padding:5rem 2rem;color:var(--gris-c)}
.song-wrap{max-width:720px;margin:0 auto;padding:7rem 2rem 6rem}
.song-cover{width:100%;max-width:420px;aspect-ratio:1/1;object-fit:cover;margin:0 auto 2.5rem;border-radius:20px;box-shadow:0 12px 40px rgba(0,122,77,.18)}
.player{border-radius:16px;overflow:hidden;margin-bottom:2rem;background:#fff;border:1px solid rgba(0,122,77,.1)}
.player iframe{width:100%;border:0;display:block}
.song-titulo{font-size:clamp(2rem,5vw,3.2rem);font-weight:900;line-height:1.05;letter-spacing:-.03em;margin-bottom:.8rem}
.meta{display:flex;gap:1rem;flex-wrap:wrap;font-size:.82rem;color:var(--gris);padding-bottom:1.5rem;margin-bottom:2rem;border-bottom:1px solid rgba(0,122,77,.1)}
.meta b{color:var(--verde);font-weight:600}
.plats{display:flex;gap:.7rem;flex-wrap:wrap;margin-bottom:2.5rem}
.plat{font-size:.82rem;font-weight:600;padding:.6rem 1.2rem;border-radius:100px;border:1.5px solid var(--verde);color:var(--verde);transition:all var(--t)}
.plat:hover{background:var(--verde);color:#fff}
.letra{font-size:1rem;line-height:1.9;color:var(--gris)}
.letra p{margin-bottom:1.2rem}
.letra h2,.letra h3{font-size:1.2rem;font-weight:900;color:var(--negro);margin:2rem 0 .8rem}
.pie{display:flex;gap:1rem;flex-wrap:wrap;margin-top:3rem}
.btn{font-size:.88rem;font-weight:500;padding:.75rem 1.8rem;border-radius:100px;border:1.5px solid rgba(0,122,77,.2);color:var(--gris)}
.btn.verde{background:var(--verde);color:#fff;border-color:var(--verde);font-weight:600}
footer{background:#111210;padding:2.5rem 3rem;display:flex;align-items:center;justify-content:space-between;gap:1rem;flex-wrap:wrap}
.footer-logo{height:28px;filter:brightness(0) invert(.35)}
.footer-copy{font-size:.78rem;color:rgba(255,255,255,.25)}
.footer-legal{display:flex;gap:1.5rem}
.footer-legal a{font-size:.75rem;color:rgba(255,255,255,.25)}
@media(max-width:900px){.nav{padding:1rem 1.5rem}.nav-links{display:none}.burger{display:flex}.hero,.wrap{padding-left:1.5rem;padding-right:1.5rem}.grid{grid-template-columns:1fr}.song-wrap{padding:6rem 1.5rem 5rem}footer{flex-direction:column;text-align:center}}
`;

// ─── NAVEGACIÓN ───
function nav(p, activa) {
  const a = key => activa === key ? ' class="activo"' : '';
  return `
<nav class="nav">
  <a href="${p}index.html"><img src="${p}img/logo-noegmedia.svg" alt="NoéGMedia" class="nav-logo"></a>
  <ul class="nav-links">
    <li><a href="${p}index.html">Inicio</a></li>
    <li><a href="${p}blog.html">Blog</a></li>
    <li><a href="${p}musica.html"${a('musica')}>Música</a></li>
    <li><a href="${p}sobre-noegmedia.html">Sobre NoéGMedia</a></li>
    <li><a href="${p}index.html#contacto" class="nav-contacto">Contacto</a></li>
  </ul>
  <button class="burger" id="burger" aria-label="Menú"><span></span><span></span><span></span></button>
</nav>
<div class="nav-mobile" id="nav-mobile">
  <button class="nav-mobile-close" id="close-nav">cerrar ✕</button>
  <a href="${p}index.html">Inicio</a>
  <a href="${p}blog.html">Blog</a>
  <a href="${p}musica.html">Música</a>
  <a href="${p}sobre-noegmedia.html">Sobre NoéGMedia</a>
  <a href="${p}index.html#contacto">Contacto</a>
</div>`;
}

const MENU_JS = `<script>
document.getElementById('burger').addEventListener('click',()=>document.getElementById('nav-mobile').classList.add('open'));
document.getElementById('close-nav').addEventListener('click',()=>document.getElementById('nav-mobile').classList.remove('open'));
</script>`;

function footer(p) {
  return `
<footer>
  <img src="${p}img/logo-noegmedia.svg" alt="NoéGMedia" class="footer-logo">
  <span class="footer-copy">© 2026 NoéGMedia · Marbella, Andalucía</span>
  <div class="footer-legal">
    <a href="${p}legal/privacidad-cookies.html">Privacidad</a>
    <a href="${p}legal/terminos-servicios.html">Términos</a>
  </div>
</footer>`;
}

function pagina({ titulo, descripcion, canonical, imagen, tipo, activa, p, cuerpo, extraHead = '' }) {
  const img = imagen ? abs(imagen) : `${BASE}/img/og-image.jpg`;
  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="description" content="${esc(descripcion)}">
<meta property="og:title" content="${esc(titulo)} — NoéGMedia">
<meta property="og:description" content="${esc(descripcion)}">
<meta property="og:type" content="${tipo}">
<meta property="og:url" content="${canonical}">
<meta property="og:site_name" content="NoéGMedia">
<meta property="og:locale" content="es_ES">
<meta property="og:image" content="${img}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(titulo)} — NoéGMedia">
<meta name="twitter:description" content="${esc(descripcion)}">
<meta name="twitter:image" content="${img}">
<link rel="canonical" href="${canonical}">
<link rel="icon" href="${p}img/favicon.svg" type="image/svg+xml">
<title>${esc(titulo)} — NoéGMedia</title>
${extraHead}
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Outfit:wght@400;500;600;900&display=swap" rel="stylesheet">
<style>${CSS}</style>
</head>
<body>
${nav(p, activa)}
${cuerpo}
${footer(p)}
${MENU_JS}
</body>
</html>`;
}

// ─── PÁGINA DE CANCIÓN ───
function paginaCancion({ slug, meta, cuerpo }) {
  const titulo = meta.titulo || 'Sin título';
  const descripcion = meta.resumen || `${titulo}, canción de NoéGMedia.`;
  const canonical = `${BASE}/musica/${slug}.html`;
  const ytid = ytId(meta.youtube || meta.audio);
  const embed = ytid ? `https://www.youtube.com/embed/${ytid}` : embedUrl(meta.audio);
  // Portada propia si se subió; si no, la miniatura del vídeo (para LinkedIn y schema)
  const portadaPropia = meta.imagen || '';
  const imagen = portadaPropia || (ytid ? `https://img.youtube.com/vi/${ytid}/hqdefault.jpg` : '');
  const genero = meta.genero || '';
  const alto = embed.includes('spotify') ? 152 : 360;

  const schema = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'MusicRecording',
    name: titulo,
    description: descripcion,
    datePublished: fechaISO(meta.fecha),
    inLanguage: 'es',
    url: canonical,
    ...(imagen ? { image: abs(imagen) } : {}),
    ...(genero ? { genre: genero } : {}),
    byArtist: { '@type': 'Person', name: 'Noé G.' },
    recordLabel: { '@type': 'Organization', name: 'NoéGMedia' }
  });

  const cuerpoHtml = `
<article class="song-wrap">
  ${portadaPropia ? `<img class="song-cover" src="${esc(portadaPropia)}" alt="Portada de ${esc(titulo)}">` : ''}
  ${embed ? `<div class="player"><iframe src="${embed}" style="height:${alto}px" loading="lazy" allow="autoplay; encrypted-media; clipboard-write; fullscreen" allowfullscreen></iframe></div>` : ''}
  <div class="eyebrow">${esc(genero || 'Música')}</div>
  <h1 class="song-titulo">${esc(titulo)}</h1>
  <div class="meta"><span>${formatFecha(meta.fecha)}</span><span>por <b>Noé G.</b></span></div>
  ${botonesHtml(meta, embed)}
  ${cuerpo.trim() ? `<div class="letra">${letraHtml(cuerpo.trim())}</div>` : ''}
  <div class="pie">
    <a href="../musica.html" class="btn">← Volver a música</a>
    <a href="../index.html#contacto" class="btn verde">¿Hablamos? →</a>
  </div>
</article>`;

  return pagina({
    titulo, descripcion, canonical, imagen, tipo: 'music.song',
    activa: 'musica', p: '../', cuerpo: cuerpoHtml,
    extraHead: `<script type="application/ld+json">${schema}</script>`
  });
}

// ─── LISTADO ───
function paginaListado(canciones) {
  const cards = canciones.map(({ slug, meta }) => {
    const ytid = ytId(meta.youtube || meta.audio);
    const img = meta.imagen || (ytid ? `https://img.youtube.com/vi/${ytid}/hqdefault.jpg` : '');
    const fondo = img ? ` style="background-image:url('${esc(img)}')"` : '';
    return `
    <a href="musica/${slug}.html" class="card">
      <div class="card-cover"${fondo}>
        ${img ? '' : `<span class="ico">${esc(meta.emoji || '🎵')}</span>`}
        ${meta.genero ? `<span class="genero">${esc(meta.genero)}</span>` : ''}
      </div>
      <div class="card-body">
        <div class="fecha">${formatFecha(meta.fecha)}</div>
        <h2 class="titulo">${esc(meta.titulo || 'Sin título')}</h2>
        <p class="resumen">${esc(meta.resumen || '')}</p>
        <span class="leer">Escuchar →</span>
      </div>
    </a>`;
  }).join('\n');

  const cuerpo = `
<section class="hero"><div class="hero-in">
  <div class="eyebrow">NoéGMedia · Música</div>
  <h1>Canciones</h1>
  <p>Música publicada por NoéGMedia. Escúchala aquí o en tus plataformas favoritas.</p>
</div></section>
<main class="wrap">
  <div class="grid">${cards || '<div class="vacio">Pronto las primeras canciones 🎵</div>'}</div>
</main>`;

  return pagina({
    titulo: 'Música',
    descripcion: 'Canciones de NoéGMedia. Escúchalas aquí y en Spotify, YouTube, TikTok e Instagram.',
    canonical: `${BASE}/musica.html`,
    imagen: '', tipo: 'website', activa: 'musica', p: '', cuerpo
  });
}

// ─── EJECUCIÓN ───
if (!existsSync(DIR)) { console.log('No existe la carpeta musica/'); process.exit(0); }

const canciones = readdirSync(DIR)
  .filter(f => f.endsWith('.md') && !f.startsWith('_'))
  .map(f => {
    const slug = basename(f, '.md');
    const { meta, cuerpo } = parseFrontMatter(readFileSync(join(DIR, f), 'utf-8'));
    return { slug, meta, cuerpo };
  })
  .filter(c => String(c.meta.publicado ?? 'true').toLowerCase() !== 'false')
  .sort((a, b) => String(b.meta.fecha || '').localeCompare(String(a.meta.fecha || '')));

console.log(`🎵 ${canciones.length} canciones publicadas`);

for (const c of canciones) {
  writeFileSync(join(DIR, `${c.slug}.html`), paginaCancion(c), 'utf-8');
  console.log(`  ✅ musica/${c.slug}.html`);
}

writeFileSync('musica.html', paginaListado(canciones), 'utf-8');
console.log('  ✅ musica.html generado');
console.log('\n🎉 Build música completado');
