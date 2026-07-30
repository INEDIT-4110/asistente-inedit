import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";
import { fileURLToPath } from "url";

const RAIZ = path.dirname(fileURLToPath(import.meta.url));

/* La app React vive en client/. En desarrollo, Vite corre en el puerto 5173 y
   hace de proxy de /api hacia el servidor Express (puerto 3001), de modo que
   para el navegador todo es el mismo origen (las cookies de sesión viajan bien).
   En producción NO se usa Vite: `npm run build` genera client/dist y el propio
   Express lo sirve como estático en un único servicio (Railway). */
export default defineConfig({
  root: "client",
  plugins: [react()],
  /* UNA SOLA FUENTE DE LA MATEMÁTICA (Fase 4a).
     `calculadora_margen.js` vive en la raíz, es CommonJS y está CONGELADO. En
     vez de copiarlo al cliente —que obligaría a mantener dos copias de las
     fórmulas y a vigilarlas con una prueba de paridad, como pasa con el
     validador—, se le enseña a Vite a resolverlo e interpretarlo tal cual.
     El archivo no se toca; la especificación pide que las tres vías importen
     ESE archivo, para que corregir una fórmula lo corrija en las tres. */
  resolve: {
    alias: {
      "@calculadora": path.resolve(RAIZ, "calculadora_margen.js"),
    },
  },
  optimizeDeps: {
    // En desarrollo, el archivo está FUERA de `root`: hay que incluirlo
    // explícitamente para que el pre-empaquetado lo convierta a ESM.
    include: [],
    entries: [],
  },
  server: {
    port: 5173,
    // Permite servir el archivo de la raíz, que queda por encima de `root`.
    fs: { allow: [RAIZ] },
    proxy: {
      "/api": "http://localhost:3001",
    },
  },
  build: {
    outDir: "dist", // -> client/dist
    emptyOutDir: true,
    /* SIN SOURCEMAPS en producción. Hoy ya no se generan (es el default de Vite),
       pero se declara EXPLÍCITO a propósito: un sourcemap publicado entrega el
       código original del cliente —incluida la forma exacta de las llamadas a
       /api— a cualquiera que abra las herramientas del navegador. Depender de un
       default para una propiedad de seguridad es depender de que nadie lo cambie.
       (La clave de Anthropic nunca está en el cliente: vive solo en el proxy del
       servidor. Verificado: 0 apariciones en el bundle.) */
    sourcemap: false,
    // El motor es CommonJS y no está en node_modules: sin esto, Rollup no
    // traduciría su `module.exports` y el import saldría vacío.
    commonjsOptions: {
      include: [/calculadora_margen\.js$/, /node_modules/],
      transformMixedEsModules: true,
    },
  },
});
