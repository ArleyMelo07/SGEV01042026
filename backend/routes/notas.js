const express = require("express");
const router = express.Router();
const {
  obtenerTodasNotasPorMateria,
  obtenerConsolidadoNotasPorPeriodo,
  obtenerConsolidadoGeneralPorGrado,
  guardarNotasMasivas,
  upsertNota,
  obtenerNotas,
  actualizarRankingPorMateria,
  obtenerNotasPorMatriculayMateria,
  obtenerNotasPorMateria,
  obtenerNotasPorEstudiante,
  actualizarNota,
  eliminarNota,
} = require("../controllers/notas");
const { validarJWT } = require("../middlewares/validar-jwt");

// Rutas para la gestión de notas
router.put("/", validarJWT, upsertNota); // Crear una nota
router.get("/", obtenerNotas); // Obtener todas las notas
router.post("/consolidado-por-periodo", obtenerConsolidadoNotasPorPeriodo);
router.post("/consolidado-general", obtenerConsolidadoGeneralPorGrado);
router.post("/masivas", validarJWT, guardarNotasMasivas); // Guardar notas masivas
router.get("/materia/:materiaId", obtenerNotasPorMateria);
router.put("/ranking/:materiaId", validarJWT, actualizarRankingPorMateria); // Actualizar ranking por materia=
router.get("/estudiante/:matriculaId/:gradoId", validarJWT,  obtenerNotasPorEstudiante); // Obtener notas de un materia
router.get("/por-materia/:gradoId/:materiaId", validarJWT, obtenerTodasNotasPorMateria); // Obtener notas de un curso
router.get("/:matriculaId/:materiaId", validarJWT, obtenerNotasPorMatriculayMateria); // Obtener notas de un estudiante
router.put("/:id", validarJWT, actualizarNota); // Actualizar nota y promedio
router.delete("/:id", validarJWT, eliminarNota); // Anular una nota

module.exports = router;