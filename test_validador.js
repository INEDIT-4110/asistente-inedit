const { advertenciasRef, validar, auditarCatalogo } = require("./validador_v6.js");
let pass = 0, fail = 0;
function t(nombre, cond, extra) {
  if (cond) { pass++; console.log("  ✓ " + nombre); }
  else { fail++; console.log("  ✗ " + nombre + (extra ? "  -> " + JSON.stringify(extra) : "")); }
}
const adv = (nombre, referencia, nivel = 1) => advertenciasRef({ nombre, referencia, nivel });

console.log("— Ñ y tildes —");
t("Ñ conservada: MA-UÑ-16-MD sin advertencias", adv("MARTILLO UÑA 16OZ MADERA", "MA-UÑ-16-MD").length === 0, adv("MARTILLO UÑA 16OZ MADERA", "MA-UÑ-16-MD"));
t("Tilde SÍ advierte: LÁ-MP", adv("LAMPARA", "LÁ-MP").some(a => a.includes("tilde")));
t("Ñ en abreviatura 2 letras pasa el patrón", adv("X", "UÑ-16").length === 0, adv("X", "UÑ-16"));

console.log("— Unidades pegadas —");
t("16OZ advierte", adv("MARTILLO UÑA 16OZ", "MA-UÑ-16OZ-MD").some(a => a.includes("16OZ")));
t("18W advierte", adv("PANEL 18W", "PL-RD-IC-18W-65").some(a => a.includes("18W")));
t("66PCS advierte (caso NAVIDAD real)", adv("LUCES 66PCS", "LC-ES-66PCS-110").some(a => a.includes("66PCS")));
t("0.5A advierte unidad (caso ELECTRÓNICA real)", adv("PULSADOR 0.5A", "PS-RD-2P-0.5A").some(a => a.includes("0.5A")));
t("12 y 5 puros no advierten (cinta LED canónica)", adv("CINTA LED 2835 6500K 12V 5M ADHESIVA 30LED", "CL-2835-65-12-5-AD-30").length === 0, adv("CINTA","CL-2835-65-12-5-AD-30"));

console.log("— Coma y punto —");
t("Coma advierte (caso REGLETA LED real 1,20)", adv("REGLETA LED 110V 120CM", "RG-110-1,20-AR-65").some(a => a.includes("coma")));
t("Decimal técnico 1.5 NO advierte (bombillo Lexmana 1.5W)", adv("BOMBILLO LED PERA E27 1.5W 3000K", "BL-PR-27-1.5-30").length === 0, adv("BOMBILLO","BL-PR-27-1.5-30"));
t("Punto no decimal advierte", adv("X", "PS-RD.2-05").some(a => a.includes("punto")));

console.log("— Kelvin —");
t("6500 final advierte -> 65", adv("PANEL 6500K", "PL-RD-SP-18-6500").some(a => a.includes("65")));
t("1500 final advierte -> 15 (bombillo llama Lexmana)", adv("BOMBILLO LLAMA E27 3W 1500K", "BL-LL-27-3-1500").some(a => a.includes("15")));
t("65 final no advierte", adv("PANEL", "PL-RD-IC-BS-18-65").length === 0);
t("2835 NO es Kelvin (aunque sea último)", adv("MÓDULO", "ML-6-12-2835").length === 0, adv("MÓDULO","ML-6-12-2835"));

console.log("— Rangos —");
const nomP = 'TUBERÍA PVC CORRUGADA PAVCO NOVAFORT S8 6M 4"-20"';
t("Rango pulgadas con 4/20 ok", adv(nomP, "TU-PVC-CR-PV-NF-S8-6-4/20").length === 0, adv(nomP,"TU-PVC-CR-PV-NF-S8-6-4/20"));
t("Rango pulgadas sin barra advierte", adv(nomP, "TU-PVC-CR-PV-NF-S8-6-4-20").some(a => a.includes("4/20")));
const nomMM = "TUBERÍA PVC CORRUGADA PAVCO NOVAFORT S4 6M 160MM-400MM";
t("Rango MM sin barra advierte (Novafort S4 internet)", adv(nomMM, "TU-PVC-CR-PV-NF-S4-6").some(a => a.includes("160/400")));
t("Rango MM con 160/400 ok", adv(nomMM, "TU-PVC-CR-PV-NF-S4-6-160/400").length === 0, adv(nomMM,"TU-PVC-CR-PV-NF-S4-6-160/400"));
const nomFr = 'UNIÓN CONDUIT EMT 1/2"-1" GALVANIZADO';
t("Rango con fracción 1/2-1 pide 1/2/1... revisar comportamiento", adv(nomFr, "UN-CD-EMT-GV").length > 0);

console.log("— Formas de segmento —");
t("Siglas y técnicos pasan: TB-CD-EMT-SP-1-GV", adv("TUBO", "TB-CD-EMT-SP-1-GV").length === 0, adv("TUBO","TB-CD-EMT-SP-1-GV"));
t("GU10 pasa", adv("BASE", "BS-BL-GU10-B").length === 0);
t("22/16 pasa (terminal real)", adv("TERMINAL", "TR-EC-MC-22/16").length === 0);
t("Segmento largo advierte", adv("TUBERÍA", "TU-CORRUGADA-6").some(a => a.includes("2 letras")));
t("Nivel 3 (SKU FL1-10W Lexmana) sin advertencias", adv("REFLECTOR LED LEXMANA 10W IP65 6500K", "FL1-10W", 3).length === 0);

console.log("— validar —");
t("EAN en referencia bloquea", !validar({ nombre: "X", referencia: "7705270332518" }, []).ok);
t("ref==cb numérico largo bloquea", !validar({ nombre: "X", referencia: "7705270332518", codigoBarras: "7705270332518" }, []).ok);
t("ref==cb alfanumérico INEDIT es VÁLIDO (el CB refleja la referencia, Parte VI)", validar({ nombre: "X", referencia: "GP-10-PT", codigoBarras: "GP-10-PT" }, []).ok);
t("Fracción mixta 1/1/2 pasa (18 refs reales EMT)", advertenciasRef({ nombre: "X", referencia: "TB-CD-EMT-SP-1/1/2-GV", nivel: 1 }).length === 0);
/* NÚMERO MIXTO — IN-05-07 resuelto: forma canónica `<entero>_<num>/<den>`.
   Aditiva: la de arriba (1/1/2) sigue pasando y no se invalida nada histórico.
   Se prueban las DOS direcciones — que lo bien formado pase y que lo mal
   formado siga rechazado — porque un regex nuevo se puede abrir de más sin que
   ninguna prueba positiva lo note. */
t("Número mixto canónico 2_1/2 pasa (IN-05-07)", advertenciasRef({ nombre: "X", referencia: "TP-LS-PVC-PR-2_1/2", nivel: 1 }).length === 0);
t("Número mixto 1_1/2 pasa (equivale a la vieja 1/1/2)", advertenciasRef({ nombre: "X", referencia: "TB-CD-EMT-SP-1_1/2-GV", nivel: 1 }).length === 0);
t("NEGATIVO: 2_1_2 (sin barra) sigue avisando", advertenciasRef({ nombre: "X", referencia: "TP-LS-2_1_2", nivel: 1 }).length > 0);
t("NEGATIVO: 2/1_2 (mezcla barra y guion bajo) sigue avisando", advertenciasRef({ nombre: "X", referencia: "TP-LS-2/1_2", nivel: 1 }).length > 0);
t("NEGATIVO: _1/2 (sin entero) sigue avisando", advertenciasRef({ nombre: "X", referencia: "TP-LS-_1/2", nivel: 1 }).length > 0);
t("NEGATIVO: 2_1/ (denominador vacío) sigue avisando", advertenciasRef({ nombre: "X", referencia: "TP-LS-2_1/", nivel: 1 }).length > 0);
t("Calibre compuesto 3x8+8 pasa (7 refs reales CABLE)", advertenciasRef({ nombre: "X", referencia: "CB-AN-TF-PP-3x8+8", nivel: 1 }).length === 0);
t("Compuesto con calibre 3x4/0+2/0 pasa", advertenciasRef({ nombre: "X", referencia: "CB-TZ-PP-3x4/0+2/0-AM", nivel: 1 }).length === 0);
t("Guion doble bloquea (caso real BL-RD-IC-EC--5-B-65)", !validar({ nombre: "BALA", referencia: "BL-RD-IC-EC--5-B-65" }, []).ok);
t("Duplicado ref case-insensitive", !validar({ nombre: "X", referencia: "pl-rd-18" }, [{ id: "a", referencia: "PL-RD-18" }]).ok);
t("Duplicado CB alfanumérico largo", !validar({ nombre: "X", referencia: "AA-1", codigoBarras: "ABC1234567" }, [{ id: "a", codigoBarras: "ABC1234567" }]).ok);
t("Nivel 3 con espacio en SKU no bloquea formato", validar({ nombre: "X", referencia: "SKU 123", nivel: 3 }, []).ok);
t("Producto limpio pasa", validar({ nombre: "PANEL LED REDONDO INCRUSTAR BESTER 18W 6500K", referencia: "PL-RD-IC-BS-18-65", codigoBarras: "" }, []).ok);

console.log("\nRESULTADO: " + pass + " ✓ / " + fail + " ✗");
process.exit(fail ? 1 : 0);
