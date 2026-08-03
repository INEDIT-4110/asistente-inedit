const express = require("express");
const { consultar: consultarSQL, esTransitorio } = require("../db");
const { estado: estadoLimites } = require("../limites");

const router = express.Router();

/* ============================================================================
   SALUD — monitoreo LIGERO, proporcionado a un negocio con un servicio.
   ----------------------------------------------------------------------------
   Lo que NO es: una plataforma de observabilidad. No hay métricas por minuto, ni
   trazas, ni un panel. Para el tamaño de hoy eso sería sobredimensionado y otra
   cosa que mantener.

   Lo que SÍ es: una sola pregunta contestada con datos ciertos — «¿esto está
   funcionando y cuánto se está gastando?» — que sirve para tres cosas:
     · abrirla a mano cuando algo se siente raro,
     · que la revise el repaso diario (junto con status.claude.com),
     · y tener un extremo estable si algún día se quiere alertar de verdad.

   QUÉ NO DEVUELVE, a propósito: ni claves, ni la cadena de conexión, ni
   contenido de productos, ni identificadores de sesión. Solo conteos. El
   endpoint pide sesión (va montado tras `requireSession`), así que tampoco es
   público.
   ============================================================================ */

/* Contador de errores EN MEMORIA. El registro `uso_ia` solo guarda las llamadas
   que salieron bien —por diseño: es la base del techo—, así que los fallos no
   dejaban rastro en ningún sitio consultable. Esta ventana en memoria cubre ese
   hueco sin añadir una escritura por error a la base. Se pierde al reiniciar, y
   eso está bien: es una señal de "¿está pasando algo AHORA?", no un histórico. */
const VENTANA_MS = 3600000;   // una hora
const errores = [];           // marcas de tiempo
const llamadas = [];          // marcas de tiempo de llamadas a la IA (ok o no)

function anotarLlamadaIA(fueError) {
  const t = Date.now();
  llamadas.push(t);
  if (fueError) errores.push(t);
  /* Poda perezosa: nunca crece más allá de la ventana. */
  while (llamadas.length && t - llamadas[0] > VENTANA_MS) llamadas.shift();
  while (errores.length && t - errores[0] > VENTANA_MS) errores.shift();
}

function tasaDeError() {
  const t = Date.now();
  const ll = llamadas.filter((x) => t - x <= VENTANA_MS).length;
  const er = errores.filter((x) => t - x <= VENTANA_MS).length;
  return { llamadasUltimaHora: ll, erroresUltimaHora: er, tasa: ll ? Math.round((er / ll) * 100) : 0 };
}

router.get("/", async (req, res) => {
  const t0 = Date.now();
  const salida = { ok: true, momento: new Date().toISOString() };

  /* 1 · ¿Responde la base? Se mide el tiempo porque en Railway la base duerme y
     un primer despertar lento es normal; uno lento SIEMPRE, no. */
  try {
    await consultarSQL("SELECT 1");
    salida.base = { ok: true, ms: Date.now() - t0 };
  } catch (e) {
    salida.ok = false;
    salida.base = { ok: false, despertando: esTransitorio(e), ms: Date.now() - t0 };
  }

  /* 2 · Consumo de IA de hoy, por empresa. Es el número que de verdad importa
     vigilar: es el que se traduce en dinero. */
  try {
    const { rows } = await consultarSQL(
      `SELECT COALESCE(empresa,'(sin empresa)') AS empresa, count(*)::int AS llamadas,
              sum(entrada)::int AS entrada, sum(salida)::int AS salida,
              sum(cache_lectura)::int AS cache_lectura
         FROM uso_ia
        WHERE ts >= date_trunc('day', now() AT TIME ZONE 'America/Bogota')
        GROUP BY 1 ORDER BY 2 DESC`
    );
    salida.consumoHoy = rows;
  } catch (e) {
    salida.consumoHoy = { ok: false, motivo: "no_verificable" };
  }

  /* 3 · Tasa de error de la última hora (memoria) y el limitador. */
  salida.errores = tasaDeError();
  salida.limites = estadoLimites();

  return res.status(salida.ok ? 200 : 503).json(salida);
});

module.exports = { router, anotarLlamadaIA };
