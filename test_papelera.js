/* ============================================================================
   BATERÍA DE PAPELERA — client/src/lib/papelera.js (Fase 5)
   ----------------------------------------------------------------------------
   Determinista y sin red. ESM importado desde CommonJS con import() dinámico,
   como test_clasificacion.js.
   ============================================================================ */
(async () => {
  const P = await import("./client/src/lib/papelera.js");
  let pass = 0, fail = 0;
  const ok = (n, c, x) => { if (c) { pass++; console.log("  ✓ " + n); } else { fail++; console.log("  ✗ " + n + (x !== undefined ? "  -> " + JSON.stringify(x) : "")); } };
  const DIA = 24 * 60 * 60 * 1000;
  const haceDias = (d) => Date.now() - d * DIA;

  console.log("— CLAVES —");
  ok("claveTrash", P.claveTrash("inedit-electricos", "id_9") === "trash:inedit-electricos:id_9");
  ok("prefijo", P.PREFIJO_TRASH("ws1") === "trash:ws1:");
  ok("la clave empieza por el prefijo", P.claveTrash("ws1", "x").startsWith(P.PREFIJO_TRASH("ws1")));

  console.log("— FRONTERA DE 15 DÍAS —");
  ok("recién borrado: 15 días restantes, no vencido", P.diasRestantes(Date.now()) === 15 && !P.estaVencido(Date.now()));
  ok("14 días: vivo, 1 restante", !P.estaVencido(haceDias(14)) && P.diasRestantes(haceDias(14)) === 1, P.diasRestantes(haceDias(14)));
  ok("15 días: vencido", P.estaVencido(haceDias(15)) && P.diasRestantes(haceDias(15)) === 0, P.diasRestantes(haceDias(15)));
  ok("16 días: vencido", P.estaVencido(haceDias(16)));
  ok("borradoEn ausente/0: se trata como vencidísimo, no como recién borrado", P.estaVencido(0) && P.estaVencido(undefined));

  console.log("— PARTICIÓN DE VENCIDOS —");
  const items = [
    { id: "a", borradoEn: haceDias(1) }, { id: "b", borradoEn: haceDias(16) },
    { id: "c", borradoEn: haceDias(10) }, { id: "d", borradoEn: haceDias(20) },
  ];
  const { vivos, vencidos } = P.particionarVencidos(items);
  ok("vivos = a, c", vivos.map((x) => x.id).sort().join() === "a,c", vivos.map((x) => x.id));
  ok("vencidos = b, d", vencidos.map((x) => x.id).sort().join() === "b,d", vencidos.map((x) => x.id));
  ok("lista vacía no rompe", P.particionarVencidos([]).vivos.length === 0 && P.particionarVencidos(undefined).vencidos.length === 0);

  console.log("— ORDEN POR URGENCIA (más urgente primero) —");
  const orden = P.ordenarPorUrgencia(items).map((x) => x.id);
  ok("el más antiguo (menos días) va primero", orden[0] === "d" && orden[orden.length - 1] === "a", orden);
  ok("no muta el arreglo original", items[0].id === "a");

  console.log("— TANDAS + TOPE POR CARGA —");
  const muchos = Array.from({ length: 230 }, (_, i) => ({ id: "v" + i, borradoEn: haceDias(20) }));
  const tandas = P.enTandas(muchos, 20);
  ok("trocea en tandas de 20 (230 -> 12 tandas)", tandas.length === 12 && tandas[0].length === 20 && tandas[11].length === 10, tandas.length);
  const purgar = P.tandasAPurgar(muchos);
  ok("el tope por carga son 5 tandas (100 items), no las 230", purgar.length === P.TOPE_TANDAS_POR_CARGA, purgar.length);
  ok("las 5 tandas suman 100", purgar.reduce((a, t) => a + t.length, 0) === 100);
  ok("con pocos vencidos, no fuerza 5 tandas", P.tandasAPurgar(muchos.slice(0, 25)).length === 2);
  ok("cero vencidos -> ninguna tanda", P.tandasAPurgar([]).length === 0);

  console.log("\nRESULTADO: " + pass + " ✓ / " + fail + " ✗");
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error("ERROR:", e); process.exit(1); });
