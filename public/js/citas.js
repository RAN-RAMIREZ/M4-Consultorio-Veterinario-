const API_CONSULTORIO = '/api/consultorio';
const API_M1_BASE = localStorage.getItem('M1_URL') || 'https://nucleo-tr.onrender.com/api/registro';

let currentUser = null;

const alertBox = document.getElementById('alert-box');
const okBox = document.getElementById('ok-box');
const tbody = document.getElementById('citas-tbody');
const formCita = document.getElementById('form-cita');

function obtenerFechaChile() {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago' }).format(new Date());
  } catch {
    const hoy = new Date();
    const y = hoy.getFullYear();
    const m = String(hoy.getMonth() + 1).padStart(2, '0');
    const d = String(hoy.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
}

document.addEventListener('DOMContentLoaded', async () => {
  if (!inicializarPerfil()) return;
  poblarBloquesHorarios();
  const inputFecha = document.getElementById('input-fecha');
  const hoyChile = obtenerFechaChile();
  inputFecha.min = hoyChile;
  inputFecha.value = hoyChile;

  configurarEventos();

  if (['vecino', 'comunitario'].includes(currentUser.perfil)) {
    await cargarMascotasPropias();
  }
  await cargarCitas();
});

function inicializarPerfil() {
  const token = localStorage.getItem('token');
  const usuario = JSON.parse(localStorage.getItem('usuario') || 'null');

  if (!token || !usuario) {
    window.location.href = 'index.html';
    return false;
  }

  if (!['vecino', 'comunitario', 'funcionario'].includes(usuario.perfil)) {
    window.location.href = 'agenda.html';
    return false;
  }

  currentUser = usuario;
  document.getElementById('user-info').textContent = `${usuario.rut} (${usuario.perfil})`;

  const nav = document.getElementById('main-nav');
  if (usuario.perfil === 'funcionario') {
    nav.innerHTML = `
      <a href="agenda.html">Agenda Diaria</a>
      <a href="citas.html" class="active">Agendar Cita</a>
      <button id="btn-logout">Cerrar Sesión</button>
    `;
    document.getElementById('campo-animal-manual').classList.remove('hidden');
    document.getElementById('campo-tutor-rut').classList.remove('hidden');
    document.getElementById('input-animal-id').required = true;
    document.getElementById('input-tutor-rut').required = true;
    document.getElementById('titulo-lista-citas').textContent = 'Citas Recientes';
  } else {
    nav.innerHTML = `
      <a href="citas.html" class="active">Mis Citas</a>
      <a href="historial.html">Historial de Mis Mascotas</a>
      <a href="recetas-vacunas.html">Recetas y Vacunas</a>
      <button id="btn-logout">Cerrar Sesión</button>
    `;
    document.getElementById('campo-select-animal').classList.remove('hidden');
    if (usuario.perfil === 'comunitario') {
      document.getElementById('campo-animal-manual').classList.remove('hidden');
      document.getElementById('label-animal-manual').textContent = 'O ingresa ID de animal comunitario (opcional)';
    }
  }

  return true;
}

function poblarBloquesHorarios() {
  const select = document.getElementById('select-bloque');
  select.replaceChildren();
  for (let hora = 9; hora <= 17; hora++) {
    for (const min of [0, 30]) {
      const hh = String(hora).padStart(2, '0');
      const mm = String(min).padStart(2, '0');
      select.add(new Option(`${hh}:${mm}`, `${hh}:${mm}`));
    }
  }
}

function configurarEventos() {
  document.getElementById('btn-logout')?.addEventListener('click', () => {
    localStorage.clear();
    window.location.href = 'index.html';
  });

  formCita.addEventListener('submit', agendarCita);
  document.getElementById('filtro-estado-citas')?.addEventListener('change', cargarCitas);
}

async function cargarMascotasPropias() {
  const token = localStorage.getItem('token');
  const select = document.getElementById('select-animal');

  try {
    const res = await fetch(`${API_M1_BASE}/animales?tutorRut=${encodeURIComponent(currentUser.rut)}`, {
      headers: { Authorization: `Bearer ${token}` }
    });

    if (!res.ok) {
      select.innerHTML = '<option value="">No se pudieron cargar tus mascotas</option>';
      return;
    }

    const data = await res.json();
    const animales = Array.isArray(data) ? data : (data.datos || data.data || data.animales || []);

    if (animales.length === 0) {
      select.innerHTML = '<option value="">No tienes mascotas registradas a tu RUT</option>';
      return;
    }

    select.innerHTML = '<option value="">-- Selecciona una mascota --</option>' +
      animales
        .filter((a) => a && a.animalId)
        .map((a) => `<option value="${escaparHTML(a.animalId)}">${escaparHTML(a.animalId)} - ${escaparHTML(a.nombre || 'Sin nombre')} (${escaparHTML(a.especie || 'N/A')})</option>`)
        .join('');
  } catch {
    select.innerHTML = '<option value="">Error al consultar mascotas</option>';
  }
}

async function agendarCita(event) {
  event.preventDefault();
  ocultarMensajes();

  const token = localStorage.getItem('token');
  const btn = document.getElementById('btn-agendar');

  const animalSeleccionado = document.getElementById('select-animal').value.trim();
  const animalManual = document.getElementById('input-animal-id').value.trim();
  const animalId = currentUser.perfil === 'funcionario'
    ? animalManual
    : (animalManual || animalSeleccionado);

  const sedeId = document.getElementById('select-sede').value.trim();
  const fecha = document.getElementById('input-fecha').value;
  const bloque = document.getElementById('select-bloque').value;
  const motivo = document.getElementById('input-motivo').value.trim();

  if (!animalId || !sedeId || !fecha || !bloque || !motivo) {
    mostrarAlerta('Completa todos los campos obligatorios para agendar la cita.');
    return;
  }

  const fechaObj = new Date(`${fecha}T${bloque}:00`);
  if (Number.isNaN(fechaObj.getTime()) || fechaObj <= new Date()) {
    mostrarAlerta('Debes elegir una fecha y bloque horario en el futuro.');
    return;
  }

  const body = {
    animalId,
    sedeId,
    fechaHora: fechaObj.toISOString(),
    motivo
  };

  if (currentUser.perfil === 'funcionario') {
    const tutorRut = document.getElementById('input-tutor-rut').value.trim();
    if (!tutorRut) {
      mostrarAlerta('Debes ingresar el RUT del tutor.');
      return;
    }
    body.tutorRut = tutorRut;
  }

  btn.disabled = true;
  try {
    const res = await fetch(`${API_CONSULTORIO}/citas`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify(body)
    });

    if (res.status === 401) {
      localStorage.clear();
      window.location.href = 'index.html';
      return;
    }

    const data = await res.json();
    if (!res.ok) {
      mostrarAlerta(`[${data.error?.codigo || res.status}] ${data.error?.mensaje || 'No se pudo agendar la cita.'}`);
      return;
    }

    mostrarOk('Cita agendada correctamente.');
    document.getElementById('input-motivo').value = '';
    if (currentUser.perfil === 'funcionario') {
      document.getElementById('input-animal-id').value = '';
      document.getElementById('input-tutor-rut').value = '';
    }
    await cargarCitas();
  } catch {
    mostrarAlerta('Error de conexión al agendar la cita.');
  } finally {
    btn.disabled = false;
  }
}

async function cargarCitas() {
  const token = localStorage.getItem('token');
  const estadoFiltro = document.getElementById('filtro-estado-citas')?.value || '';
  const params = new URLSearchParams({ page: 1, limit: 20 });
  if (estadoFiltro) params.append('estado', estadoFiltro);

  try {
    const res = await fetch(`${API_CONSULTORIO}/citas?${params.toString()}`, {
      headers: { Authorization: `Bearer ${token}` }
    });

    if (res.status === 401) {
      localStorage.clear();
      window.location.href = 'index.html';
      return;
    }

    const payload = await res.json();
    if (!res.ok) {
      mostrarAlerta(`[${payload.error?.codigo || res.status}] ${payload.error?.mensaje || 'No se pudieron cargar las citas.'}`);
      return;
    }

    renderizarCitas(payload.datos || []);
  } catch {
    mostrarAlerta('Error de red al consultar tus citas.');
  }
}

function renderizarCitas(citas) {
  if (citas.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" class="text-center">No hay citas registradas.</td></tr>';
    return;
  }

  tbody.innerHTML = citas.map((cita) => {
    const fechaHora = new Date(cita.fechaHora).toLocaleString('es-CL', {
      dateStyle: 'short',
      timeStyle: 'short'
    });
    const idCita = cita._id || cita.citaId;
    const acciones = [];

    if (cita.estado === 'agendada' && currentUser.perfil === 'funcionario') {
      acciones.push(`<button class="btn-sm btn-success" onclick="cambiarEstadoCita('${idCita}', 'confirmada')">Confirmar</button>`);
    }
    if (['agendada', 'confirmada'].includes(cita.estado) && currentUser.perfil === 'funcionario') {
      acciones.push(`<button class="btn-sm btn-warning" onclick="cambiarEstadoCita('${idCita}', 'ausente')">Marcar Ausente</button>`);
    }
    if (['agendada', 'confirmada'].includes(cita.estado)) {
      acciones.push(`<button class="btn-sm btn-danger" onclick="cambiarEstadoCita('${idCita}', 'cancelada')">Cancelar</button>`);
    }

    return `
      <tr>
        <td><strong>${escaparHTML(fechaHora)}</strong></td>
        <td>${escaparHTML(cita.animalId)}</td>
        <td>${escaparHTML(cita.sedeId)}</td>
        <td>${escaparHTML(cita.motivo)}</td>
        <td><span class="badge badge-${escaparHTML(cita.estado)}">${escaparHTML(cita.estado.toUpperCase())}</span></td>
        <td class="actions-cell">${acciones.length ? acciones.join(' ') : '<span class="text-muted">Estado final</span>'}</td>
      </tr>
    `;
  }).join('');
}

window.cambiarEstadoCita = async function (citaId, nuevoEstado) {
  ocultarMensajes();
  const token = localStorage.getItem('token');

  try {
    const res = await fetch(`${API_CONSULTORIO}/citas/${citaId}/estado`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ estado: nuevoEstado })
    });

    if (res.status === 401) {
      localStorage.clear();
      window.location.href = 'index.html';
      return;
    }

    const data = await res.json();
    if (!res.ok) {
      mostrarAlerta(`[${data.error?.codigo || res.status}] ${data.error?.mensaje || 'No se pudo actualizar la cita.'}`);
      return;
    }

    mostrarOk(`Cita actualizada a estado "${nuevoEstado}".`);
    await cargarCitas();
  } catch {
    mostrarAlerta('Error de red al actualizar la cita.');
  }
};

function mostrarAlerta(msg) {
  alertBox.textContent = msg;
  alertBox.classList.remove('hidden');
}

function mostrarOk(msg) {
  okBox.textContent = msg;
  okBox.classList.remove('hidden');
}

function ocultarMensajes() {
  alertBox.classList.add('hidden');
  okBox.classList.add('hidden');
}

function escaparHTML(str) {
  const div = document.createElement('div');
  div.textContent = str ?? '';
  return div.innerHTML;
}