/* ============================================================================
   BATERÍA DEL LÍMITE DE PETICIONES — server/limites.js
   ----------------------------------------------------------------------------
   Qué protege: el SALDO de la cuenta de Anthropic y la CONTRASEÑA compartida.
   Un límite que no corta es peor que no tenerlo, porque da falsa tranquilidad;
   y uno que corta de más rompe el lote legítimo. Se prueban las dos caras.

   El reloj entra por parámetro, así que la frontera de la ventana se comprueba
   de verdad, sin esperar 60 segundos reales.
   ============================================================================ */
const L = require("./server/limites");

let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log("  ✓ " + n); } else { fail++; console.log("  ✗ " + n + (x !== undefined ? "  -> " + JSON.stringify(x) : "")); } };
let semilla = 0;
const clave = (p) => p + "-" + (++semilla);   // clave nueva por prueba: sin contaminación entre casos

console.log("— CORTA CUANDO SE PASA DEL TOPE —");
{
  const k = clave("login"), t = 1000000;
  const tope = L.REGLAS.login.tope;
  let ultimo;
  for (let i = 0; i < tope; i++) ultimo = L.consultar("login", k, t + i);
  ok("los " + tope + " primeros intentos pasan", ultimo.permitido, ultimo);
  const extra = L.consultar("login", k, t + tope);
  ok("el intento " + (tope + 1) + " se RECHAZA", !extra.permitido, extra);
  ok("dice cuántos segundos esperar (no un 'prueba luego')", extra.esperaSegundos > 0, extra.esperaSegundos);
  ok("informa el tope y qué se estaba contando", extra.tope === tope && !!extra.que, extra);
}

console.log("— LA VENTANA SE DESLIZA: pasado el tiempo, vuelve a permitir —");
{
  const k = clave("login"), t = 2000000;
  const tope = L.REGLAS.login.tope, v = L.REGLAS.login.ventanaMs;
  for (let i = 0; i < tope; i++) L.consultar("login", k, t + i);
  ok("justo ANTES de que expire la ventana sigue rechazando", !L.consultar("login", k, t + v - 10).permitido);
  ok("justo DESPUÉS de expirar, permite otra vez", L.consultar("login", k, t + v + 10).permitido);
}

console.log("— CADA CLAVE CUENTA APARTE (una sesión no agota a la otra) —");
{
  const a = clave("ses"), b = clave("ses"), t = 3000000;
  const tope = L.REGLAS.asistente.tope;
  for (let i = 0; i < tope; i++) L.consultar("asistente", a, t + i);
  ok("la clave A queda agotada", !L.consultar("asistente", a, t + tope).permitido);
  ok("la clave B sigue intacta", L.consultar("asistente", b, t + tope).permitido);
}

console.log("— LOS ÁMBITOS NO SE MEZCLAN —");
{
  const k = clave("mix"), t = 4000000;
  for (let i = 0; i < L.REGLAS.login.tope; i++) L.consultar("login", k, t + i);
  ok("agotar el login NO agota el asistente", L.consultar("asistente", k, t + 100).permitido);
}

console.log("— EL LOTE LEGÍTIMO NO SE CORTA —");
{
  /* El lote hace UNA llamada por línea, secuencial, ~2-4 s cada una: como mucho
     ~30 por minuto. El tope debe dejar margen de sobra para eso. */
  const k = clave("lote"), t = 5000000;
  let cortes = 0;
  for (let i = 0; i < 30; i++) if (!L.consultar("asistente", k, t + i * 2000).permitido) cortes++;
  ok("30 llamadas en un minuto (ritmo real del lote) no se cortan", cortes === 0, cortes);
  ok("el tope del asistente deja al menos el triple de ese ritmo", L.REGLAS.asistente.tope >= 90, L.REGLAS.asistente.tope);
}

console.log("— UN BUCLE DISPARADO SÍ SE CORTA —");
{
  const k = clave("bucle"), t = 6000000;
  let permitidas = 0;
  for (let i = 0; i < 1000; i++) if (L.consultar("asistente", k, t + i).permitido) permitidas++;
  ok("de 1000 llamadas instantáneas solo pasan las del tope", permitidas === L.REGLAS.asistente.tope, permitidas);
  ok("se frenaron " + (1000 - permitidas) + " llamadas que se habrían pagado", permitidas < 1000);
}

console.log("— EL ACIERTO SE DEVUELVE A LA CUOTA (devolver) —");
{
  const k = clave("dev"), t = 7000000;
  const tope = L.REGLAS.login.tope;
  for (let i = 0; i < tope - 1; i++) L.consultar("login", k, t + i);   // tope-1 fallos
  const r = L.consultar("login", k, t + tope);                          // el que acierta
  ok("el último permitido pasa", r.permitido);
  L.devolver("login", k);
  ok("tras devolverlo, queda margen otra vez", L.consultar("login", k, t + tope + 1).permitido);
}

console.log("— FALLA CERRADO: sin clave se cuenta igual —");
{
  const t = 8000000;
  let permitidas = 0;
  for (let i = 0; i < L.REGLAS.login.tope + 5; i++) if (L.consultar("login", null, t + i).permitido) permitidas++;
  ok("sin clave NO es 'pase libre': se cuenta y se corta", permitidas === L.REGLAS.login.tope, permitidas);
}

console.log("— ÁMBITO DESCONOCIDO no rompe la petición —");
ok("un ámbito sin regla permite (no tumba la app por un typo)", L.consultar("no-existe", "x", 9000000).permitido);

console.log("— LA CLAVE NUNCA SALE DE ALGO QUE EL CLIENTE PUEDA CAMBIAR —");
{
  const conSesion = L.claveDe({ session: { authed: true, desde: 12345 }, ip: "1.1.1.1" });
  const sinSesion = L.claveDe({ ip: "1.1.1.1" });
  ok("con sesión, la clave es la sesión (firmada por el servidor)", conSesion === "ses:12345", conSesion);
  ok("sin sesión, cae a la IP", sinSesion === "ip:1.1.1.1", sinSesion);
  const inventado = L.claveDe({ session: { authed: true, desde: 999 }, body: { empresa: "otra" }, ip: "2.2.2.2" });
  ok("lo que el cliente declare (empresa) NO entra en la clave", inventado === "ses:999", inventado);
}

console.log("— ESTADO para el endpoint de salud: conteos, no identidades —");
{
  const e = L.estado();
  ok("informa cuántas claves vigila", typeof e.clavesVigiladas === "number");
  ok("expone las reglas (tope y ventana), útil para el reporte", !!e.reglas.asistente.tope && !!e.reglas.asistente.ventanaMs);
  ok("NO expone las claves vigiladas (son identificadores de sesión)", !JSON.stringify(e).includes("ses:"));
}

console.log("— EL SERVIDOR NO PUEDE MORIR MUDO (guarda) —");
{
  /* Nace de un caso real: el proceso se cayó a mitad de un lote de 728 y solo
     quedó «app crashed», sin traza, así que la causa no se pudo diagnosticar.
     Esta guarda es de FORMA a propósito —mira que los manejadores sigan en el
     arranque— porque probar la muerte real exige levantar el proceso, y una
     guarda que nadie corre no protege. La prueba de comportamiento se hizo
     aparte, inyectando los dos fallos. */
  const fs = require("fs");
  const idx = fs.readFileSync(__dirname + "/server/index.js", "utf8");
  ok("registra las promesas sin capturar antes de morir", /process\.on\(\s*["']unhandledRejection["']/.test(idx));
  ok("registra las excepciones sin capturar antes de morir", /process\.on\(\s*["']uncaughtException["']/.test(idx));
  ok("ambos escriben la TRAZA, no solo un mensaje", /err\.stack/.test(idx));
  ok("distingue SIGTERM (cierre ordenado) de una caída", /process\.on\(\s*["']SIGTERM["']/.test(idx));
  ok("tras una excepción NO sigue sirviendo (sale con código 1)", /uncaughtException[\s\S]{0,200}process\.exit\(1\)/.test(idx));

  /* SECRETO DE SESIÓN. El valor de reserva está ESCRITO EN EL REPOSITORIO: en
     producción no es un secreto, y con él cualquiera podría firmar sus propias
     cookies y entrar sin la contraseña. En producción se falla cerrado. */
  ok("en producción se NIEGA a arrancar sin SESSION_SECRET", /enProduccion\s*&&\s*!secret[\s\S]{0,400}process\.exit\(1\)/.test(idx));
  ok("el valor de reserva sigue existiendo solo para desarrollo local", /dev-inseguro-cambia-esto/.test(idx));
}

console.log("\nRESULTADO límites: " + pass + " ✓ / " + fail + " ✗");
process.exit(fail ? 1 : 0);
