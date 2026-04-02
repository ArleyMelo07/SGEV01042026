const { response } = require("express");
const mongoose = require("mongoose");
const Matricula = require("../models/matricula");
const Estudiante = require("../models/estudiante");
const Materia = require("../models/materia");
const Notas = require("../models/nota");
const AcademicYear = require("../models/academic_year");
const Grado = require("../models/grado");

const getMatriculas = async (req, res = response) => {
  try {
    const desde = Math.max(0, Number(req.query.desde) || 0);
    const hasta = Math.max(0, Number(req.query.hasta) || 10);
    const idSede = req.query.id;
    const search = req.query.search || "";
    const gradoId = req.query.grado || "";
    const activeAcademicYear = await AcademicYear.findOne({ isActive: true });

    if (hasta <= 0 || desde >= hasta) {
      return res.json({
        matriculas: [],
        total: 0,
        stats: { total: 0, active: 0, finished: 0 }
      });
    }

    const limite = hasta - desde;

    // Base query
    let query = {
      sede: idSede,
      academic_year: activeAcademicYear?._id
    };

    if (gradoId) {
      query.grado = gradoId;
    }

    // If search term exists, find matching students first
    if (search) {
      const regex = new RegExp(search, "i");
      const estudiantes = await Estudiante.find({
        $or: [{ nombres: regex }, { apellidos: regex }, { dni: regex }],
      }).select("_id");

      const estudianteIds = estudiantes.map(e => e._id);

      // Query for either student match OR code match
      query.$or = [
        { estudiante: { $in: estudianteIds } },
        { codigo: regex }
      ];
    }

    const [matriculas, total, stats] = await Promise.all([
      Matricula.find(query)
        .populate("academic_year")
        .populate("sede")
        .populate({
          path: "grado",
          select: "nombre nivel docente_titular",
          populate: {
            path: "docente_titular",
            select: "nombre",
          },
        })
        .populate("estudiante")
        .sort({ updatedAt: -1 })
        .skip(desde)
        .limit(limite)
        .lean(),
      Matricula.countDocuments(query),
      // Aggregate stats for the specific sede and academic year (ignoring search for stats usually, but user asked for "counters reflect all records", typically meaning ALL records for the year, not just search results. 
      // However, usually stats cards in dashboards reflect the *context*. If no search, it's all. If search, maybe it should be search?
      // The user requirement says: "Ensure that 'Total Matrículas', 'Activas', and 'Finalizadas' counts reflect all records, not just the current page."
      // BUT typically dashboard stats are summary of the *whole* data, not the filtered data. I will calculate stats for the WHOLE valid dataset for the Sede/Year, independent of search, unless the user specifically wants filtered stats. 
      // Given "reflect all records, not just the current page", it strongly implies "All records in the DB for this view". 
      // I will return stats for ALL matriculas in this Sede/Year.
      Matricula.aggregate([
        {
          $match: {
            sede: idSede ? new mongoose.Types.ObjectId(idSede) : null,
            academic_year: activeAcademicYear?._id,
            ...(gradoId && { grado: new mongoose.Types.ObjectId(gradoId) })
          }
        },
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            active: { $sum: { $cond: [{ $eq: ["$estado", "Activa"] }, 1, 0] } },
            finished: { $sum: { $cond: [{ $eq: ["$estado", "Finalizada"] }, 1, 0] } }
          }
        }
      ])
    ]);

    const globalStats = stats.length > 0 ? stats[0] : { total: 0, active: 0, finished: 0 };

    res.json({
      matriculas,
      total,
      stats: globalStats
    });
  } catch (error) {
    console.log(error);

    res.status(500).json({
      ok: false,
      msg: "Hable con el administrador",
    });
  }
};

const getMatriculasAssigmentsByTeacher = async (req, res = response) => {
  try {
    const desde = Math.max(0, Number(req.query.desde) || 0);
    const hasta = Math.max(0, Number(req.query.hasta) || 10);
    const idSede = req.query.id;
    const idDocente = req.query.idDocente;

    const activeAcademicYear = await AcademicYear.findOne({ isActive: true });

    if (hasta <= 0 || desde >= hasta) {
      return res.json({
        matriculas: [],
        total: 0,
      });
    }

    const matriculas = await Matricula.find({ sede: idSede, academic_year: activeAcademicYear?._id })
      .populate("academic_year")
      .populate("sede")
      .populate({
        path: "grado",
        select: "nombre nivel docente_titular",
        populate: {
          path: "docente_titular",
          select: "nombre",
        },
      })
      .populate("estudiante")

    const matriculasFiltradas = matriculas.filter(data => data?.grado?.docente_titular?._id.toString() === idDocente);

    res.json({
      matriculas: matriculasFiltradas,
      total: matriculasFiltradas.length,
    });
  } catch (error) {
    console.log(error);

    res.status(500).json({
      ok: false,
      msg: "Hable con el administrador",
    });
  }
};

const getMatricula = async (req, res = response) => {
  try {
    const matricula = await Matricula.findById(req.params.id).populate(
      "grado academic_year estudiante"
    );

    if (!matricula) {
      return res.status(404).json({
        ok: false,
        msg: "Registro no encontrado",
      });
    }

    res.json(matricula);
  } catch (error) {
    console.log(error);

    res.status(500).json({
      ok: false,
      msg: "Hable con el administrador",
    });
  }
};

// obtener los estudiantes por grados
const getMatriculasByGrado = async (req, res = response) => {
  try {
    const { gradoId } = req.params;
    const activeAcademicYear = await AcademicYear.findOne({ isActive: true });

    if (!gradoId) {
      return res.status(400).json({
        ok: false,
        msg: "Debe proporcionar un grado específico",
      });
    }

    const [matriculas, total] = await Promise.all([
      Matricula.find({ grado: gradoId, academic_year: activeAcademicYear?._id }) // Filtramos por grado
        .populate("academic_year")
        .populate({
          path: "grado",
          select: "nombre nivel docente_titular", // Campos del grado
          populate: {
            path: "docente_titular",
            select: "nombre",
          },
        })
        .populate("estudiante")
        .sort({ updatedAt: -1 })
        .lean(),
      Matricula.countDocuments({ grado: gradoId }), // Contamos solo las matriculas del grado
    ]);

    res.json({
      matriculas,
      total,
    });
  } catch (error) {
    console.log(error);

    res.status(500).json({
      ok: false,
      msg: "Hable con el administrador",
    });
  }
};

const getEstudiantesByMateria = async (req, res = response) => {
  try {
    const { materiaId } = req.params;
    const activeAcademicYear = await AcademicYear.findOne({ isActive: true });

    // Validar el ID de la materia
    if (!materiaId.match(/^[0-9a-fA-F]{24}$/)) {
      return res.status(400).json({
        success: false,
        error: "ID de materia inválido",
      });
    }

    // Buscar la materia y obtener el grado asociado
    const materia = await Materia.findById(materiaId).populate("grado");
    if (!materia) {
      return res.status(404).json({
        success: false,
        error: "Materia no encontrada",
      });
    }

    // Buscar estudiantes matriculados en el grado de la materia
    const matriculas = await Matricula.find({
      grado: materia.grado._id,
      academic_year: activeAcademicYear?._id,
      estado: "Activa",
    }).populate("estudiante grado");

    if (matriculas.length === 0) {
      return res.status(404).json({
        success: false,
        error: "No se encontraron estudiantes matriculados en esta materia",
      });
    }

    res.status(200).json(matriculas);
  } catch (error) {
    console.error(error);
    res.status(500).json({
      success: false,
      error: "Error del servidor",
    });
  }
};

const registrarMatricula = async (req, res = response) => {
  try {
    const { estudiante } = req.body;

    const activeAcademicYear = await AcademicYear.findOne({ isActive: true });

    const matriculaExistente = await Matricula.findOne({
      estudiante,
      academic_year: activeAcademicYear?._id,
    }).lean();

    if (matriculaExistente) {
      return res.status(400).json({
        ok: false,
        msg: `El estudiante ya está matriculado en este año académico`,
      });
    }

    if (!activeAcademicYear) {
      return res.status(404).json({
        ok: false,
        msg: "No se encontraron años académicos activos",
      });
    }

    const anio = activeAcademicYear?.year?.toString().padStart(4, "0");
    const prefijo = `M${anio}-`;

    let codigoUnico;
    let intento = 0;

    do {
      // 2. Generar número aleatorio de 4 dígitos (puedes cambiar a más si prefieres)
      const numero = Math.floor(1000 + Math.random() * 9000); // entre 1000 y 9999
      codigoUnico = `${prefijo}${numero}`;

      // 3. Verificar que no exista ya en la base de datos
      const existe = await Matricula.exists({ codigo: codigoUnico });
      if (!existe) break;

      intento++;
      if (intento > 10) throw new Error("No se pudo generar un código único");
    } while (true);

    // Crear la nueva matrícula
    const matricula = new Matricula({
      ...req.body,
      codigo: codigoUnico,
      academic_year: activeAcademicYear?._id,
    });

    // Guardar la matrícula en la base de datos
    await matricula.save();

    // Poblar las relaciones para devolver una respuesta completa
    const matriculaPopulada = await Matricula.findById(matricula._id)
      .populate("academic_year")
      .populate("estudiante")
      .populate({
        path: "grado",
        select: "nombre nivel docente_titular", // Campos del grado
        populate: {
          path: "docente_titular",
          select: "nombre",
        },
      })

    res.status(201).json({
      ok: true,
      matricula: matriculaPopulada,
    });
  } catch (error) {
    console.log(error);
    res.status(500).json({
      ok: false,
      msg: "Hable con el administrador",
    });
  }
};

const actualizarMatricula = async (req, res = response) => {
  const id = req.params.id;

  try {
    const matriculaDB = await Matricula.findById(id);

    if (!matriculaDB) {
      return res.status(404).json({
        ok: false,
        msg: "No existe un estudiante con ese id",
      });
    }

    const gradoDB = await Grado.findById(req.body.grado);
    const notasDB = await Notas.find({ matricula: id });

    const cambiosMatricula = { ...req.body };

    // si un estudiante esta tiene notas registradas y quiere cambiar de grado, se debe cambiar de estado a inactiva
    if (notasDB.length > 0 && gradoDB._id.toString() !== matriculaDB.grado.toString()) {
      return res.status(400).json({
        ok: false,
        msg: "No se puede cambiar de grado a un estudiante con notas registradas, tiene que cambiar de estado a trasladado",
      });
    }

    const matriculaActualizado = await Matricula.findByIdAndUpdate(
      id,
      cambiosMatricula,
      { new: true }
    )
      .populate("academic_year")
      .populate("estudiante")
      .populate({
        path: "grado",
        select: "nombre nivel docente_titular", // Campos del grado
        populate: {
          path: "docente_titular",
          select: "nombre",
        },
      })

    res.json({
      ok: true,
      matricula: matriculaActualizado,
    });
  } catch (error) {
    console.log(error);

    res.status(500).json({
      ok: false,
      msg: "Hable con el administrador",
    });
  }
};

const actualizarPromediosYRanking = async (req, res = response) => {
  const idGrado = req.params.idGrado;


  try {
    // 1️⃣ Obtener el año académico activo
    const activeAcademicYear = await AcademicYear.findOne({ isActive: true });
    if (!activeAcademicYear) {
      return res.status(400).json({
        ok: false,
        msg: "No se encontró un año académico activo.",
      });
    }

    const currentPeriodo = activeAcademicYear.periodo;

    // 2️⃣ Obtener matrículas activas del grado
    let matriculas = await Matricula.find({
      grado: idGrado,
      academic_year: activeAcademicYear._id,
      estado: "Activa",
    });
    if (matriculas.length === 0) {
      return res.status(404).json({
        ok: false,
        msg: "No se encontraron matrículas activas para este grado.",
      });
    }

    // 3️⃣ Calcular promedios para cada matrícula
    for (const matricula of matriculas) {
      const notas = await Notas.find({ matricula: matricula._id }).populate('materia');
      if (notas.length === 0) continue;

      // Obtener solo materias activas del grado
      const materiasActivas = await Materia.find({ grado: idGrado, estado: "activo" });
      const materiasActivasIds = materiasActivas.map(m => m._id.toString());

      // Filtrar solo materias NO comportamentales Y que estén ACTIVAS
      const notasNormales = notas.filter(nota => {
        // Verificar que la nota tenga materia
        if (!nota.materia) return false;

        // Verificar que la materia esté activa
        const esActiva = materiasActivasIds.includes(nota.materia._id.toString());

        // Verificar que NO sea comportamental
        const noEsComportamental = !nota.materia.esComportamental;

        // Solo incluir si es activa Y no es comportamental
        return esActiva && noEsComportamental;
      });

      // Mostrar detalles de las notas encontradas
      if (notas.length > 0) {
        notas.forEach(nota => {
          const materiaId = nota.materia?._id?.toString();
          const esActiva = materiasActivasIds.includes(materiaId);
          const esComportamental = nota.materia?.esComportamental;
        });
      }

      if (notasNormales.length === 0) {
        // Si no hay materias normales, el promedio es 0
        matricula.promedioGeneral = 0;
        matricula.periodoProcesado = currentPeriodo;
        await matricula.save();
        continue;
      }

      let promedio;

      if (currentPeriodo < 4) {
        // Para periodos 1-3: calcular solo el promedio del periodo actual (sin comportamentales)
        const sumaDelPeriodo = notasNormales.reduce((total, nota) => {
          // Si existe nota de recuperación, usarla; si no, usar la nota del periodo
          const notaPeriodo = nota.recuperacion !== undefined && nota.recuperacion !== null
            ? nota.recuperacion
            : (nota[`bimestre${currentPeriodo}`] || 0);
          return total + notaPeriodo;
        }, 0);
        promedio = sumaDelPeriodo / notasNormales.length;
      } else {
        // Para periodo 4: calcular promedio general de todos los periodos (sin comportamentales)
        const sumaTotal = notasNormales.reduce((total, nota) => {
          // Si existe nota de recuperación, usarla para el promedio general
          if (nota.recuperacion !== undefined && nota.recuperacion !== null) {
            return total + nota.recuperacion;
          }
          // Si no hay recuperación, usar el promedio de la materia
          const promedioMateria = nota.promedio || 0;
          return total + promedioMateria;
        }, 0);
        promedio = sumaTotal / notasNormales.length;
      }

      // Guardar promedio y periodo en la matrícula
      matricula.promedioGeneral = Number(promedio.toFixed(2));
      matricula.periodoProcesado = currentPeriodo;
      await matricula.save();
    }

    // 4️⃣ Recargar matrículas con datos actualizados
    matriculas = await Matricula.find({
      grado: idGrado,
      academic_year: activeAcademicYear._id,
    })
      .populate("estudiante")
      .populate({
        path: "grado",
        select: "nombre nivel docente_titular",
        populate: { path: "docente_titular", select: "nombre" },
      })
      .populate("academic_year");

    // 5️⃣ Ordenar y asignar ranking solo a matrículas activas
    const matriculasActivas = matriculas
      .filter(m => m.estado === "Activa")
      .sort((a, b) => (b.promedioGeneral || 0) - (a.promedioGeneral || 0));

    // Asignar ranking
    for (let i = 0; i < matriculasActivas.length; i++) {
      matriculasActivas[i].ranking = i + 1;
      await matriculasActivas[i].save();
    }

    // 6️⃣ Resetear ranking para matrículas inactivas
    const matriculasInactivas = matriculas.filter(m => m.estado !== "Activa");
    for (const m of matriculasInactivas) {
      m.ranking = 0;
      m.promedioGeneral = 0;
      await m.save();
    }

    return res.json({
      ok: true,
      msg: `Promedios y ranking actualizados correctamente para el periodo ${currentPeriodo}`,
      // matriculas: matriculasActivas
    });

  } catch (error) {
    console.error("Error al actualizar promedios y ranking:", error);
    return res.status(500).json({
      ok: false,
      msg: "Error interno del servidor. Hable con el administrador.",
      error: error.message
    });
  }
};

const eliminarMatricula = async (req, res = response) => {
  try {
    const { id } = req.params;

    const matricula = await Matricula.findByIdAndDelete(id);

    res.json({
      ok: true,
      matricula,
    });
  } catch (error) {
    console.log(error);

    res.status(500).json({
      ok: false,
      msg: "Hable con el administrador",
    });
  }
};

const searchStudent = async (req, res = response) => {
  try {
    const { search } = req.params;

    const regex = new RegExp(search, "i");

    const estudiantes = await Estudiante.find({
      $or: [{ nombres: regex }, { apellidos: regex }, { dni: regex }],
    }).populate("grado", "nombre descripcion estado createdAt updatedAt");

    res.json(estudiantes);
  } catch (error) {
    console.log(error);

    res.status(500).json({
      ok: false,
      msg: "Hable con el administrador",
    });
  }
};

module.exports = {
  getMatriculas,
  getMatriculasAssigmentsByTeacher,
  getMatricula,
  getMatriculasByGrado,
  getEstudiantesByMateria,
  registrarMatricula,
  actualizarMatricula,
  actualizarPromediosYRanking,
  eliminarMatricula,
  searchStudent,
};
