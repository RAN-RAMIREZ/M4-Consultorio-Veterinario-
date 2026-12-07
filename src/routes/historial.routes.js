const express = require('express');
const router = express.Router();
const AtencionClinica = require('../models/AtencionClinica');
const Receta = require('../models/Receta');
const Vacuna = require('../models/Vacuna');
const { validarSesion, permitirPerfiles } = require('../middlewares/auth');

const fallar = (res, status, codigo, mensaje) => res.status(status).json({ error: { codigo, mensaje } });

router.get('/:animalId', validarSesion, permitirPerfiles('veterinario', 'vecino', 'comunitario'), async (req, res) => {
  const animalId = req.params.animalId.trim();
  const page = req.query.page === undefined ? 1 : Number(req.query.page);
  const limit = req.query.limit === undefined ? 20 : Number(req.query.limit);
  if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 100) {
    return fallar(res, 400, 'PAGINACION_INVALIDA', 'page y limit deben ser enteros positivos (limit máximo 100)');
  }

  let resM1;
  try {
    resM1 = await fetch(`${process.env.NUCLEO_URL}/api/registro/animales/${encodeURIComponent(animalId)}`, {
      headers: { Authorization: req.headers.authorization },
      signal: AbortSignal.timeout(10000)
    });
  } catch {
    return fallar(res, 503, 'M1_NO_DISPONIBLE', 'No se pudo conectar con M1');
  }
  if (resM1.status === 404) return fallar(res, 404, 'ANIMAL_NO_ENCONTRADO', 'El animal no existe en M1');
  if (resM1.status === 401) return fallar(res, 401, 'TOKEN_INVALIDO', 'El token no es válido o expiró');
  if (resM1.status === 403) return fallar(res, 403, 'ANIMAL_NO_PERTENECE', 'No puedes ver el historial de este animal');
  if (!resM1.ok) return fallar(res, 503, 'M1_NO_DISPONIBLE', 'Error inesperado al consultar M1');
  const animal = await resM1.json();

  // RN-05: Vecino y comunitario solo ven el historial de sus propios animales
  const esVet = req.usuario.perfil === 'veterinario';
  const esDueno =
    animal.tutorRut === req.usuario.rut ||
    animal.responsableRut === req.usuario.rut ||
    animal.tutor?.rut === req.usuario.rut;

  if (!esVet && !esDueno) {
    return fallar(res, 403, 'ANIMAL_NO_PERTENECE', 'No puedes ver el historial de este animal');
  }

  const [total, atenciones] = await Promise.all([
    AtencionClinica.countDocuments({ animalId }),
    AtencionClinica.find({ animalId }).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean()
  ]);

  const atencionIds = atenciones.map((at) => at._id);
  const [recetas, vacunas] = atencionIds.length
    ? await Promise.all([
        Receta.find({ atencionId: { $in: atencionIds } }).sort({ createdAt: -1 }).lean(),
        Vacuna.find({ atencionId: { $in: atencionIds } }).sort({ fechaAplicacion: -1 }).lean()
      ])
    : [[], []];

  const recetasPorAtencion = new Map();
  for (const r of recetas) {
    const key = String(r.atencionId);
    if (!recetasPorAtencion.has(key)) recetasPorAtencion.set(key, []);
    recetasPorAtencion.get(key).push({
      recetaId: r._id,
      medicamento: r.medicamento,
      dosis: r.dosis,
      frecuencia: r.frecuencia,
      duracion: r.duracion,
      veterinarioRut: r.veterinarioRut,
      fechaHora: r.createdAt
    });
  }

  const vacunasPorAtencion = new Map();
  for (const v of vacunas) {
    const key = String(v.atencionId);
    if (!vacunasPorAtencion.has(key)) vacunasPorAtencion.set(key, []);
    vacunasPorAtencion.get(key).push({
      vacunaId: v._id,
      tipo: v.tipo,
      lote: v.lote,
      fechaAplicacion: v.fechaAplicacion,
      proximaDosis: v.proximaDosis,
      veterinarioRut: v.veterinarioRut
    });
  }

  const datos = atenciones.map((at) => {
    const key = String(at._id);
    return {
      atencionId: at._id,
      fechaHora: at.createdAt,
      veterinarioRut: at.veterinarioRut,
      motivoConsulta: at.motivoConsulta,
      diagnostico: at.diagnostico,
      examenFisico: esVet ? at.examenFisico : undefined,
      obsEsterilizacion: at.obsEsterilizacion,
      recetas: recetasPorAtencion.get(key) || [],
      vacunas: vacunasPorAtencion.get(key) || [],
      notasComplementarias: (at.notasComplementarias || []).map((n) => ({
        texto: n.texto,
        veterinarioRut: n.veterinarioRut,
        fechaHora: n.fecha
      }))
    };
  });

  res.json({ page, limit, total, totalPaginas: Math.ceil(total / limit), datos });
});

module.exports = router;