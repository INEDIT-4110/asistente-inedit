const express = require("express");
const { estadoTecho } = require("../techo");

const router = express.Router();

/* GET /api/uso/hoy?empresa=<empresaId>
   Cuánto lleva gastado hoy esta empresa, para poder AVISAR antes de lanzar un
   lote grande en vez de descubrirlo a mitad con un 429.

   SI NO SE PUDO MEDIR, NO SE INVENTA UN NÚMERO.
   El rechazo del techo falla abierto para no bloquear el producto cuando la
   base está despertando (ver routes/asistente.js), pero eso NO autoriza a
   mostrar aquí un "te quedan 480" que nadie midió. Un número falso con pinta
   de fiable es peor que no dar número: el usuario lanza un lote de 400 líneas
   confiando en él. Se responde `no_verificable` y la interfaz lo dice tal cual.

   Va con 200, no con error: no es un fallo de la petición, es una respuesta
   honesta sobre lo que se sabe. */
router.get("/hoy", async (req, res) => {
  const empresa = req.query && req.query.empresa;
  const estado = await estadoTecho(typeof empresa === "string" ? empresa : "");
  if (!estado.ok) {
    return res.json({ ok: false, motivo: estado.motivo });
  }
  return res.json({
    ok: true,
    plan: estado.plan,
    techo: estado.techo,
    usadas: estado.usadas,
    restantes: estado.restantes,
  });
});

module.exports = router;
