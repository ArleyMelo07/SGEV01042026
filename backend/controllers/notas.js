const Nota = require("../models/nota");
const mongoose = require("mongoose");
const Matricula = require("../models/matricula");
const AcademicYear = require("../models/academic_year");
const Grado = require("../models/grado");

/**
 * Obtener notas por curso (grado)
 */
const obtenerTodasNotasPorMateria = async (req, res) => {
  try {
    const { gradoId, materiaId } = req.params;

    if (!gradoId || !materiaId) {
      return res.status(400).json({
        ok: false,
        msg: "Debe proporcionar el grado y la materia",
      });
    }

    const activeAcademicYear = await AcademicYear.findOne({ isActive: true });

    // 1. Traer matrículas del grado
    const matriculas = await Matricula.find({ grado: gradoId, academic_year: activeAcademicYear._id, estado: 'Activa' })
      .populate("estudiante", "nombres apellidos dni");

    if (!matriculas.length) {
      return res.status(404).json({
        ok: false,
        msg: "No se encontraron estudiantes matriculados en este grado",
      });
    }

    // 2. Traer notas registradas solo de la materia indicada
    const notas = await Nota.find({
      matricula: { $in: matriculas.map(m => m._id) },
      materia: materiaId
    })
      .populate("materia", "nombre")
      .lean();

    // 3. Construir respuesta: si no hay nota, devolver objeto vacío con la materia
    const resultado = matriculas.map(matricula => {
      const nota = notas.find(n => String(n.matricula) === String(matricula._id));

      return {
        matriculaId: matricula._id,
        estudiante: matricula.estudiante,
        materia: materiaId,
        materiaNombre: nota?.materia?.nombre ?? null,
        profesor: nota?.profesor ?? null,
        fallas: nota?.fallas ?? null,
        observaciones: nota?.observaciones ?? null,
        estado: nota?.estado ?? null,
        indicadores: nota?.indicadores ?? null,
        bimestre1: nota?.bimestre1 ?? null,
        bimestre2: nota?.bimestre2 ?? null,
        bimestre3: nota?.bimestre3 ?? null,
        bimestre4: nota?.bimestre4 ?? null,
        valoracion1: nota?.valoracion1 ?? null,
        valoracion2: nota?.valoracion2 ?? null,
        valoracion3: nota?.valoracion3 ?? null,
        valoracion4: nota?.valoracion4 ?? null,
        promedio: nota?.promedio ?? null,
        valoraciones: nota?.valoraciones ?? null,
        recuperacion: nota?.recuperacion ?? null
      };
    });

    resultado.sort((a, b) => a.estudiante.apellidos.localeCompare(b.estudiante.apellidos));

    res.status(200).json(resultado);

  } catch (error) {
    console.error("Error al obtener notas:", error);
    res.status(500).json({ message: "Error al obtener notas", error: error.message });
  }
};

// consolidados

const obtenerConsolidadoNotasPorPeriodo = async (req, res) => {
  try {
    const { periodo, grado, sede, year } = req.body;

    if (!periodo || !grado || !sede || !year) {
      return res.status(400).json({
        ok: false,
        msg: "Debe proporcionar periodo, grado, sede y año académico",
      });
    }

    // 1. Buscar matrículas del grado y sede para el año específico
    const matriculas = await Matricula.find({
      grado,
      sede,
      academic_year: year,
      estado: 'Activa'
    })
      .populate("estudiante", "nombres apellidos dni");

    if (!matriculas.length) {
      return res.status(200).json([]); // Retornar vacío en lugar de 404 para evitar error en frontend si solo no hay datos
    }

    // 2. Buscar notas de esas matrículas para el periodo
    const notas = await Nota.find({
      matricula: { $in: matriculas.map(m => m._id) },
      periodo
    })
      .populate("materia", "nombre")
      .lean();

    // 3. Construir respuesta agrupada por estudiante
    const resultado = matriculas.map(matricula => {
      // Notas de este estudiante
      const notasEstudiante = notas.filter(n => String(n.matricula) === String(matricula._id));
      return {
        estudiante: matricula.estudiante,
        matriculaId: matricula._id,
        notas: notasEstudiante.map(nota => ({
          materia: nota.materia?._id,
          materiaNombre: nota.materia?.nombre,
          bimestre1: nota.bimestre1 ?? null,
          bimestre2: nota.bimestre2 ?? null,
          bimestre3: nota.bimestre3 ?? null,
          bimestre4: nota.bimestre4 ?? null,
          valoracion1: nota.valoracion1 ?? null,
          valoracion2: nota.valoracion2 ?? null,
          valoracion3: nota.valoracion3 ?? null,
          valoracion4: nota.valoracion4 ?? null,
          promedio: nota.promedio ?? null,
          estado: nota.estado ?? null,
        }))
      };
    });

    res.status(200).json(resultado);
  } catch (error) {
    console.error("Error al obtener consolidado de notas por periodo:", error);
    res.status(500).json({ message: "Error al obtener consolidado de notas", error: error.message });
  }
};

const obtenerConsolidadoGeneralPorGrado = async (req, res) => {
  try {
    const { grado, sede, year } = req.body;

    if (!grado || !sede || !year) {
      return res.status(400).json({
        ok: false,
        msg: "Debe proporcionar grado, sede y año académico",
      });
    }

    // 1. Buscar matrículas del grado y sede para el año específico
    const matriculas = await Matricula.find({
      grado,
      sede,
      academic_year: year,
      estado: 'Activa'
    })
      .populate("estudiante", "nombres apellidos dni");

    if (!matriculas.length) {
      return res.status(200).json([]); // Retornar vacío en lugar de 404 para evitar error en frontend si solo no hay datos
    }

    // 2. Buscar todas las notas de esas matrículas (todos los periodos)
    const notasRaw = await Nota.find({
      matricula: { $in: matriculas.map(m => m._id) }
    })
      .populate({
        path: "materia",
        select: "nombre orden estado grado",
        populate: {
          path: "docente",
          select: "nombre apellidos email"
        }
      })
      .lean();

    // 3. Construir respuesta agrupada por estudiante con todas las notas
    const resultado = matriculas.map(matricula => {
      // Notas de este estudiante - filtrar solo materias activas
      const notasEstudiante = notasRaw
        .filter(n => {
          // Verificar que la nota pertenece a este estudiante
          if (String(n.matricula) !== String(matricula._id)) return false;

          // Verificar que la materia existe y está activa
          if (!n.materia || n.materia.estado !== 'activo') return false;

          // Verificar que la materia pertenece al grado consultado
          if (!n.materia.grado) return false;
          if (String(n.materia.grado) !== String(grado)) return false;

          return true;
        })
        .sort((a, b) => (a.materia?.orden || 0) - (b.materia?.orden || 0)); // Ordenar por orden de materia

      return {
        estudiante: matricula.estudiante,
        matriculaId: matricula._id,
        grado: matricula.grado,
        academic_year: matricula.academic_year,
        notas: notasEstudiante.map(nota => ({
          materia: nota.materia?._id,
          materiaNombre: nota.materia?.nombre,
          materiaOrden: nota.materia?.orden,
          materiaEstado: nota.materia?.estado,
          docente: nota.materia?.docente,
          bimestre1: nota.bimestre1 ?? null,
          bimestre2: nota.bimestre2 ?? null,
          bimestre3: nota.bimestre3 ?? null,
          bimestre4: nota.bimestre4 ?? null,
          valoracion1: nota.valoracion1 ?? null,
          valoracion2: nota.valoracion2 ?? null,
          valoracion3: nota.valoracion3 ?? null,
          valoracion4: nota.valoracion4 ?? null,
          promedio: nota.promedio ?? null,
          recuperacion: nota.recuperacion ?? null,
          estado: nota.estado ?? null,
        }))
      };
    });

    res.status(200).json(resultado);
  } catch (error) {
    console.error("Error al obtener consolidado general por grado:", error);
    res.status(500).json({ message: "Error al obtener consolidado general", error: error.message });
  }
};

const guardarNotasMasivas = async (req, res) => {
  try {
    const { notas } = req.body;
    if (!Array.isArray(notas) || notas.length === 0) {
      return res.status(400).json({ message: "Debes enviar al menos una nota" });
    }

    const operaciones = await Promise.all(
      notas.map(async (nota) => {
        const existente = await Nota.findOne({
          matricula: nota.matricula,
          materia: nota.materia,
        });

        // Construir objeto solo con los bimestres que vienen en la petición o que ya existen
        const bimestres = {};

        // Solo agregar bimestres que tienen valor (ya sea nuevo o existente)
        if (nota.bimestre1 !== undefined) {
          bimestres.bimestre1 = nota.bimestre1;
        } else if (existente?.bimestre1 !== undefined && existente?.bimestre1 !== null) {
          bimestres.bimestre1 = existente.bimestre1;
        }

        if (nota.bimestre2 !== undefined) {
          bimestres.bimestre2 = nota.bimestre2;
        } else if (existente?.bimestre2 !== undefined && existente?.bimestre2 !== null) {
          bimestres.bimestre2 = existente.bimestre2;
        }

        if (nota.bimestre3 !== undefined) {
          bimestres.bimestre3 = nota.bimestre3;
        } else if (existente?.bimestre3 !== undefined && existente?.bimestre3 !== null) {
          bimestres.bimestre3 = existente.bimestre3;
        }

        if (nota.bimestre4 !== undefined) {
          bimestres.bimestre4 = nota.bimestre4;
        } else if (existente?.bimestre4 !== undefined && existente?.bimestre4 !== null) {
          bimestres.bimestre4 = existente.bimestre4;
        }

        if (nota.valoracion1 !== undefined) {
          bimestres.valoracion1 = nota.valoracion1;
        } else if (existente?.valoracion1 !== undefined && existente?.valoracion1 !== null) {
          bimestres.valoracion1 = existente.valoracion1;
        }

        if (nota.valoracion2 !== undefined) {
          bimestres.valoracion2 = nota.valoracion2;
        } else if (existente?.valoracion2 !== undefined && existente?.valoracion2 !== null) {
          bimestres.valoracion2 = existente.valoracion2;
        }

        if (nota.valoracion3 !== undefined) {
          bimestres.valoracion3 = nota.valoracion3;
        } else if (existente?.valoracion3 !== undefined && existente?.valoracion3 !== null) {
          bimestres.valoracion3 = existente.valoracion3;
        }

        if (nota.valoracion4 !== undefined) {
          bimestres.valoracion4 = nota.valoracion4;
        } else if (existente?.valoracion4 !== undefined && existente?.valoracion4 !== null) {
          bimestres.valoracion4 = existente.valoracion4;
        }

        // Calcular promedio SOLO de los bimestres que tienen valor
        const notasValidas = Object.values(bimestres).filter(
          (b) => b !== undefined && b !== null && b > 0
        );

        const promedio =
          notasValidas.length > 0
            ? parseFloat(
              (notasValidas.reduce((acc, n) => acc + n, 0) / notasValidas.length).toFixed(1)
            )
            : 0;

        // Procesar indicadores manteniendo ID y texto, eliminando duplicados
        let indicadoresActualizados = existente?.indicadores || [];

        if (nota.indicadores && Array.isArray(nota.indicadores)) {
          // Mantener indicadores de otros periodos
          const otrosPeriodos = indicadoresActualizados.filter(
            ind => !nota.indicadores.some(ni => ni.periodo === ind.periodo)
          );

          // Limpiar duplicados en los nuevos indicadores
          const indicadoresNuevos = nota.indicadores.map(periodo => {
            const indicadoresUnicos = periodo.indicador.reduce((acc, curr) => {
              if (!acc.find(item => item.indicador === curr.indicador)) {
                acc.push(curr);
              }
              return acc;
            }, []);

            return {
              ...periodo,
              indicador: indicadoresUnicos
            };
          });

          indicadoresActualizados = [...otrosPeriodos, ...indicadoresNuevos];
        }

        // Construir updateData con solo los campos necesarios
        const updateData = {
          profesor: nota.profesor ?? existente?.profesor,
          fallas: nota.fallas ?? existente?.fallas ?? 0,
          recuperacion: nota.recuperacion ?? existente?.recuperacion ?? "",
          indicadores: indicadoresActualizados,
          // grado: nota.grado ?? existente?.grado,
          // academic_year: nota.academic_year ?? existente?.academic_year,
          valoraciones: nota.valoraciones ?? existente?.valoraciones ?? [],
          estado: nota.estado ?? existente?.estado ?? "Pendiente",
          observaciones: nota.observaciones ?? existente?.observaciones ?? "",
          promedio,
          ...bimestres, // Agregar solo los bimestres que tienen valor
        };

        return {
          updateOne: {
            filter: { matricula: nota.matricula, materia: nota.materia },
            update: { $set: updateData },
            upsert: true,
          },
        };
      })
    );

    const resultado = await Nota.bulkWrite(operaciones);

    return res.status(200).json({
      message: "Notas guardadas/actualizadas correctamente",
      resultado,
    });
  } catch (error) {
    console.error("❌ Error en guardarNotasMasivas:", error);
    return res.status(500).json({
      message: "Error al guardar notas masivas",
      error: error.message,
    });
  }
};

const upsertNota = async (req, res) => {
  try {
    const {
      matricula,
      materia,
      profesor,
      bimestre1,
      bimestre2,
      bimestre3,
      bimestre4,
      fallas,
      indicadores,
      valoraciones,
      promedio,
      estado,
      observaciones,
      // grado,
      // academic_year,
    } = req.body;

    // El problema está aquí - solo estás actualizando "profesor" pero buscando por todos
    const notaActualizada = await Nota.findOneAndUpdate(
      { matricula, materia }, // Quita "profesor" del filtro
      {
        matricula,
        materia,
        profesor,
        bimestre1,
        bimestre2,
        bimestre3,
        bimestre4,
        fallas,
        indicadores,
        valoraciones,
        promedio,
        estado,
        observaciones,
        // grado,
        // academic_year,
      },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );

    if (!notaActualizada) {
      return res
        .status(404)
        .json({ message: "No se pudo crear/actualizar la nota" });
    }

    return res.status(200).json(notaActualizada);
  } catch (error) {
    console.error("Error en upsertNota:", error);
    return res.status(500).json({
      message: "Error al procesar la nota",
      error: error.message,
      stack: process.env.NODE_ENV === "development" ? error.stack : undefined,
    });
  }
};

/**
 * ACTUALIZAR RANKING POR MATERIA
 * @param {*} materiaId 
 */

const actualizarRankingPorMateria = async (req, res) => {
  try {
    const { materiaId } = req.params;
    console.log("🚀 ~ actualizarRankingPorMateria ~ materiaId:", materiaId)

    if (!materiaId || !mongoose.Types.ObjectId.isValid(materiaId)) {
      return res.status(400).json({ message: "ID de materia inválido" });
    }

    // Asegurarse de que sea un ObjectId para comparación precisa
    const estudiantes = await Nota.find({ materia: new mongoose.Types.ObjectId(materiaId) });

    if (!estudiantes || !Array.isArray(estudiantes) || estudiantes.length === 0) {
      return res.status(404).json({ message: "No se encontraron estudiantes para esta materia" });
    }

    // Ordenar por promedio (mayor a menor)
    estudiantes.sort((a, b) => b.promedio - a.promedio);

    // Asignar ranking y guardar
    for (let i = 0; i < estudiantes.length; i++) {
      const nota = estudiantes[i];
      nota.ranking = i + 1;
      await nota.save();
    }

    return res.status(200).json(estudiantes);

  } catch (error) {
    console.error("❌ Error al actualizar el ranking:", error);
    return res.status(500).json({ message: "Error interno al actualizar el ranking", error: error.message });
  }
};

/**
 * Obtener todas las notas
 */
const obtenerNotas = async (req, res) => {
  try {
    const notas = await Nota.find().populate(
      "matricula materia profesor",
      "nombre apellido"
    );
    res.status(200).json(notas);
  } catch (error) {
    res
      .status(500)
      .json({ message: "Error al obtener las notas", error: error.message });
  }
};

/**
 * Obtener notas por matrícula (estudiante)
 */
const obtenerNotasPorMatriculayMateria = async (req, res) => {
  try {
    const { matriculaId, materiaId } = req.params;
    const nota = await Nota.findOne({
      matricula: matriculaId,
      materia: materiaId,
    }).populate("matricula", "nombre apellido");
    res.status(200).json(nota);
  } catch (error) {
    res
      .status(500)
      .json({ message: "Error al obtener las notas", error: error.message });
  }
};

const obtenerNotasPorMateria = async (req, res) => {
  try {
    const { materiaId } = req.params;
    const notas = await Nota.find({ materia: materiaId }).populate([
      {
        path: "matricula",
        populate: {
          path: "estudiante academic_year",
        },
      },
      {
        path: "materia",
        select: "nombre",
        populate: {
          path: "grado",
          select: "nombre",
        },
      },
      {
        path: "profesor",
        select: "nombre apellidos",
      },
    ]);
    res.status(200).json(notas);
  } catch (error) {
    res
      .status(500)
      .json({ message: "Error al obtener las notas", error: error.message });
  }
};

const obtenerNotasPorEstudiante = async (req, res) => {
  try {
    const { matriculaId, gradoId } = req.params;

    if (!matriculaId || !gradoId) {
      return res.status(400).json({
        ok: false,
        msg: "Debe proporcionar el grado y la matricula",
      });
    }

    // Consulta para obtener las notas
    const notasRaw = await Nota.find({ matricula: matriculaId })
      .populate([
        {
          path: "materia",
          select: "nombre orden estado esComportamental intensidadHorariaSemanal descripcionComportamental indicadores",
          populate: [
            {
              path: "docente",
              select: "nombre apellidos email"
            },
            {
              path: "grado",
              select: "nombre nivel docente_titular orden", // AGREGADO 'orden' aquí
              populate: {
                path: "docente_titular",
                select: "nombre apellidos"
              }
            }
          ]
        },
        {
          path: "profesor",
          select: "nombre apellidos email",
        },
        {
          path: "matricula",
          populate: [
            {
              path: "estudiante",
              select: "nombres apellidos dni",
            },
            {
              path: "academic_year",
              select: "year periodo fecha_inicio fecha_fin",
            },
            {
              path: "grado",
              select: "nombre nivel docente_titular orden", // AGREGADO 'orden' aquí
              populate: {
                path: "docente_titular",
                select: "nombre apellidos"
              }
            }
          ],
        },
      ]);

    // Filtrado de notas (Materias activas y del grado correcto)
    const notas = notasRaw.filter(nota => {
      if (!nota.materia || nota.materia.estado !== 'activo') {
        return false;
      }

      if (!nota.materia.grado || !nota.materia.grado._id) {
        return false;
      }

      const materiaGradoId = nota.materia.grado._id.toString();
      const gradoIdParam = gradoId.toString();

      return materiaGradoId === gradoIdParam;
    });

    // Ordenamiento de notas por el campo 'orden' de la materia
    notas.sort((a, b) => {
      if (!a.materia || !b.materia) return 0;
      return a.materia.orden - b.materia.orden;
    });

    if (notas.length === 0) {
      return res.status(404).json({
        message: "No se encontraron notas para esta matrícula con materias activas del grado correspondiente",
        suggestion: "Verifique que el ID de matrícula es correcto y que el estudiante tiene materias activas asignadas en este grado",
      });
    }

    // Lógica de Aprobación
    let materiasReprobadas = 0;
    let materiasConRecuperacion = 0;

    notas.forEach(nota => {
      if (nota.materia.esComportamental) {
        return;
      }

      let notaDefinitiva = nota.promedio;

      if (nota.recuperacion !== null && nota.recuperacion !== undefined) {
        materiasConRecuperacion++;
        notaDefinitiva = nota.recuperacion;
      }

      if (notaDefinitiva < 3) {
        materiasReprobadas++;
      }
    });

    const condicionFinal = (materiasReprobadas === 0) ? "APROBADO" : "REPROBADO";
    let siguienteGrado = null;

    // Lógica para el Siguiente Grado (Solo si está APROBADO)
    if (condicionFinal === "APROBADO") {
      // 1. Obtener todos los grados ordenados por su campo 'orden'
      const todosLosGrados = await Grado.find().sort({ orden: 1 }).select('nombre orden');

      // 2. Encontrar el grado actual y determinar el siguiente
      const gradoActualObj = todosLosGrados.find(g => g._id.toString() === gradoId.toString());

      if (gradoActualObj) {
        const ordenActual = gradoActualObj.orden;
        const siguienteOrden = ordenActual + 1;

        // 3. Buscar el grado con el siguiente orden
        const siguienteGradoObj = todosLosGrados.find(g => g.orden === siguienteOrden);

        if (siguienteGradoObj) {
          siguienteGrado = {
            id: siguienteGradoObj._id,
            nombre: siguienteGradoObj.nombre,
            orden: siguienteGradoObj.orden
          };
        } else {
          // Caso: Ya está en el último grado (orden 11)
          siguienteGrado = {
            id: null,
            nombre: "FIN DE ESTUDIOS",
            orden: siguienteOrden
          };
        }
      }
    }

    // Respuesta
    // Lógica para calcular el Ranking y Promedio General
    let ranking = 0;
    let promedioGeneralEstudiante = 0;
    let totalEstudiantes = 0;

    try {
      // 1. Obtener todas las matrículas del mismo grado y año
      const matriculaActual = await Matricula.findById(matriculaId);
      if (matriculaActual) {
        const matrículasGrado = await Matricula.find({
          grado: matriculaActual.grado,
          academic_year: matriculaActual.academic_year,
          estado: 'Activa'
        }).select('_id');

        const idsMatriculas = matrículasGrado.map(m => m._id);

        // 2. Obtener todas las notas de estas matrículas (solo materias no comportamentales y activas)
        const notasGrado = await Nota.find({
          matricula: { $in: idsMatriculas }
        }).populate('materia', 'esComportamental estado');

        // 3. Agrupar notas por estudiante y calcular promedios
        const promediosEstudiantes = idsMatriculas.map(idMat => {
          const notasEst = notasGrado.filter(n =>
            String(n.matricula) === String(idMat) &&
            n.materia &&
            !n.materia.esComportamental &&
            n.materia.estado === 'activo'
          );

          if (notasEst.length === 0) return { id: String(idMat), promedio: 0 };

          const sumaPromedios = notasEst.reduce((sum, n) => sum + (n.promedio || 0), 0);
          const promedio = sumaPromedios / notasEst.length;

          return { id: String(idMat), promedio };
        });

        // 4. Ordenar por promedio descendente
        promediosEstudiantes.sort((a, b) => b.promedio - a.promedio);

        // 5. Encontrar la posición del estudiante actual
        const index = promediosEstudiantes.findIndex(p => p.id === String(matriculaId));
        ranking = index !== -1 ? index + 1 : 0;

        // 6. Obtener el promedio exacto calculado
        const datosEstudianteActual = promediosEstudiantes.find(p => p.id === String(matriculaId));
        promedioGeneralEstudiante = datosEstudianteActual ? parseFloat(datosEstudianteActual.promedio.toFixed(2)) : 0;

        // 7. Actualizar total de estudiantes
        totalEstudiantes = promediosEstudiantes.length;
      }
    } catch (err) {
      console.error("Error calculando ranking:", err);
      // No fallar el request principal si falla el ranking
    }

    // Respuesta

    res.status(200).json({
      condicionFinal,
      siguienteGrado: siguienteGrado,
      estadisticas: {
        materiasReprobadas,
        materiasConRecuperacion
      },
      ranking,
      promedioGeneral: promedioGeneralEstudiante,
      totalEstudiantes, // Nuevo campo
      notas
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: "Error al obtener el historial académico del estudiante",
      error: error.message,
      details: {
        endpoint: "/api/notas/estudiante/:matriculaId",
        method: "GET",
      },
    });
  }
};

/**
 * Actualizar una nota y recalcular promedio
 */
const actualizarNota = async (req, res) => {
  try {
    const { id } = req.params;
    const { bimestre1, bimestre2, bimestre3, bimestre4 } = req.body;

    // Buscar y actualizar la nota
    const notaActualizada = await Nota.findByIdAndUpdate(
      id,
      { bimestre1, bimestre2, bimestre3, bimestre4 },
      { new: true }
    );

    if (!notaActualizada) {
      return res.status(404).json({ message: "Nota no encontrada." });
    }

    // Recalcular promedio
    notaActualizada.promedio = (
      (bimestre1 + bimestre2 + bimestre3 + bimestre4) /
      4
    ).toFixed(2);
    await notaActualizada.save();

    res
      .status(200)
      .json({ message: "Nota actualizada con éxito", nota: notaActualizada });
  } catch (error) {
    res
      .status(500)
      .json({ message: "Error al actualizar la nota", error: error.message });
  }
};

/**
 * Eliminar (anular) una nota
 */
const eliminarNota = async (req, res) => {
  try {
    const { id } = req.params;

    // Marcar la nota como anulada
    const notaAnulada = await Nota.findByIdAndUpdate(
      id,
      { estado: "anulado" },
      { new: true }
    );

    if (!notaAnulada) {
      return res.status(404).json({ message: "Nota no encontrada." });
    }

    res
      .status(200)
      .json({ message: "Nota anulada correctamente", nota: notaAnulada });
  } catch (error) {
    res
      .status(500)
      .json({ message: "Error al anular la nota", error: error.message });
  }
};

// Exportar los controladores
module.exports = {
  obtenerTodasNotasPorMateria,
  obtenerConsolidadoNotasPorPeriodo,
  obtenerConsolidadoGeneralPorGrado,
  guardarNotasMasivas,
  upsertNota,
  actualizarRankingPorMateria,
  obtenerNotas,
  obtenerNotasPorMatriculayMateria,
  obtenerNotasPorMateria,
  obtenerNotasPorEstudiante,
  actualizarNota,
  eliminarNota,
};
