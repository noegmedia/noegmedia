# NoéGMedia — Repo para subir

## Estructura

```
index.html · blog.html · sobre-noegmedia.html · musica.html (se genera)
editor.html          ← editor de blog y música (acceso con token de GitHub)
build-blog.js        ← genera los artículos del blog y el listado
build-musica.js      ← genera las páginas de canciones y musica.html
blog/                ← artículos (.md)
musica/              ← canciones (.md)
img/favicon.svg, img/logo-noegmedia.svg, img/og-image.jpg
legal/               ← privacidad, términos web y de servicios
.github/workflows/build-blog.yml   ← regenera blog y música al publicar
CNAME, robots.txt, llms.txt, sitemap.xml, 404.html
```

## Antes de subir

1. Copia `img/logo-noegmedia.svg` del repo anterior a `img/`.
2. Crea `img/og-image.jpg` (1200×630 px) para las vistas previas en redes.
3. En `index.html`, sustituye `TU_ID_VIDEO` por el ID del vídeo del hero.

## Después de subir

1. Settings → Pages → Branch: `main` / root.
2. Actions → "Construir Blog y Música" → Run workflow.
3. Abre `noegmedia.es/editor.html` con tu token de GitHub (scope `repo`).

## Publicar

- **Artículo:** Sección *Blog*, categoría Audiovisual / Opinión / Noticias.
- **Canción:** Sección *Música*. Pega el enlace de YouTube en su campo; la miniatura del vídeo se usa como portada si no subes otra.
- Marca **Publicado** y guarda. En un par de minutos está en la web.

Para compartir en LinkedIn la vista previa se actualiza con https://www.linkedin.com/post-inspector/
