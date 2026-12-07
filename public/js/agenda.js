const API_BASE = '/api/consultorio';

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

const state = {
  page: 1,
  limit: 10,
  totalPages: 1,
  fecha: obtenerFechaChile(),
  estado: '',
  usuario: null
};

const tbody = document.getElementById('agenda-tbody');
const alertBox = document.getElementById('alert-box');
const btnPrev = document.getElementById('btn-prev');
const btnNext = document.getElementById('btn-next');
const pageIndicator = document.getElementById('page-indicator');

document.addEventListener('DOMContentLoaded', () => {
  if (!verificarSesion()) return;
  document.getElementById('filtro-fecha').value = state.fecha;
  configurarEventos();
  cargarAgenda();
});

function verificarSesion() {
  const token = localStorage.getItem('token');
  const usuario = JSON.parse(localStorage.getItem('usuario') || 'null');

  if (!token || !usuario || !['funcionario', 'veterinario'].includes(usuario.perfil)) {
    localStorage.clear();
    window.location.href = 'index.html';
    return false;
  }

  state.usuario = usuario;
  document.getElementById('user-info').textContent = `${usuario.rut} (${usuario.perfil})`;

  const nav = document.getElementById('main-nav');
  if (usuario.perfil === 'veterinario') {
    nav.innerHTML = `
      <a href="agenda.html" class="active">Agenda Diaria</a>
      <a href="box.html">Box Clínico</a>
      <a href="historial.html">Historial Clínico</a>
      <a href="recetas-vacunas.html">Recetas y Vacunas</a>
      <button id="btn-logout">Cerrar Sesión</button>
    `;
  } else {
    nav.innerHTML = `
      <a href="agenda.html" class="active">Agenda Diaria</a>
      <a href="citas.html">Agendar Cita</a>
      <button id="btn-logout">Cerrar Sesión</button>
    `;
  }

  return true;
}

function configurarEventos() {
  document.getElementById('btn-filtrar').addEventListener('click', () => {
    state.fecha = document.getElementById('filtro-fecha').value;
    state.estado = document.getElementById('filtro-estado').value;
    state.page = 1;
    cargarAgenda();
  });

  document.getElementById('limit-select').addEventListener('change', (e) => {
    state.limit = Number(e.target.value);
    state.page = 1;
    cargarAgenda();
  });

  btnPrev.addEventListener('click', () => {
    if (state.page > 1) {
      state.page--;
      cargarAgenda();
    }
  });

  btnNext.addEventListener('click', () => {
    if (state.page < state.totalPages) {
      state.page++;
      cargarAgenda();
    }
  });

  document.getElementById('btn-logout')?.addEventListener('click', () => {
    localStorage.clear();
    window.location.href = 'index.html';
  });
}

async function cargarAgenda() {
  ocultarAlerta();
  const token = localStorage.getItem('token');

  const params = new URLSearchParams({
    page: state.page,
    limit: state.limit
  });
  if (state.fecha) params.append('fecha', state.fecha);
  if (state.estado) params.append('estado', state.estado);

  try {
    const res = await fetch(`${API_BASE}/citas?${params.toString()}`, {
      headers: { Authorization: `Bearer ${token}` }
    });

    if (res.status === 401) {
      localStorage.clear();
      window.location.href = 'index.html';
      return;
    }

    const payload = await res.json();

    if (!res.ok) {
      mostrarAlerta(payload.error?.mensaje || 'Error al cargar la agenda.');
      return;
    }

    const citas = payload.datos || [];
    const pag = {
      page: payload.page,
      limit: payload.limit,
      total: payload.total,
      totalPages: payload.totalPaginas
    };

    renderizarTabla(citas);
    actualizarPaginacion(pag);
  } catch {
    mostrarAlerta('Error de conexión con el servidor del consultorio.');
  }
}

function renderizarTabla(citas) {
  if (citas.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" class="text-center">No hay citas registradas para los filtros seleccionados.</td></tr>';
    return;
  }

  const esVet = state.usuario.perfil === 'veterinario';

  tbody.innerHTML = citas.map(cita => {
    const horaFormateada = new Date(cita.fechaHora).toLocaleTimeString('es-CL', {
      hour: '2-digit',
      minute: '2-digit'
    });

    const celdaAnimal = esVet
      ? `<a href="historial.html?animalId=${encodeURIComponent(cita.animalId)}">${escaparHTML(cita.animalId)}</a>`
      : escaparHTML(cita.animalId);

    return `
      <tr>
        <td><strong>${horaFormateada}</strong></td>
        <td>${celdaAnimal}</td>
        <td>${escaparHTML(cita.tutorRut)}</td>
        <td>${escaparHTML(cita.motivo || 'Consulta general')}</td>
        <td><span class="badge badge-${escaparHTML(cita.estado)}">${escaparHTML(cita.estado.toUpperCase())}</span></td>
        <td class="actions-cell">${generarBotonesEstado(cita)}</td>
      </tr>
    `;
  }).join('');
}

function generarBotonesEstado(cita) {
  const rol = state.usuario.perfil;
  const idCita = cita._id || cita.citaId;
  const acciones = [];

  if (cita.estado === 'agendada') {
    if (rol === 'funcionario') {
      acciones.push(`<button class="btn-sm btn-success" onclick="cambiarEstado('${idCita}', 'confirmada')">Confirmar</button>`);
    }
    acciones.push(`<button class="btn-sm btn-danger" onclick="cambiarEstado('${idCita}', 'cancelada')">Cancelar</button>`);
  }

  if (cita.estado === 'confirmada') {
    if (rol === 'veterinario') {
      acciones.push(`<a class="btn-sm btn-primary" href="box.html?citaId=${encodeURIComponent(idCita)}&animalId=${encodeURIComponent(cita.animalId)}">Registrar Atención</a>`);
    }
    acciones.push(`<button class="btn-sm btn-warning" onclick="cambiarEstado('${idCita}', 'ausente')">Marcar Ausente</button>`);
    acciones.push(`<button class="btn-sm btn-danger" onclick="cambiarEstado('${idCita}', 'cancelada')">Cancelar</button>`);
  }

  if (['atendida', 'ausente', 'cancelada'].includes(cita.estado)) {
    return '<span class="text-muted">Estado final</span>';
  }

  return acciones.join(' ');
}

window.cambiarEstado = async function(citaId, nuevoEstado) {
  ocultarAlerta();
  const token = localStorage.getItem('token');

  try {
    const res = await fetch(`${API_BASE}/citas/${citaId}/estado`, {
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
      mostrarAlerta(`[${data.error?.codigo || res.status}] ${data.error?.mensaje || 'Transición no permitida.'}`);
      return;
    }

    cargarAgenda();
  } catch {
    mostrarAlerta('No se pudo actualizar el estado de la cita.');
  }
};

function actualizarPaginacion(pag) {
  state.totalPages = Math.max(1, pag.totalPages || Math.ceil((pag.total || 0) / state.limit));
  pageIndicator.textContent = `Página ${state.page} de ${state.totalPages} (Total: ${pag.total ?? 0})`;
  btnPrev.disabled = state.page <= 1;
  btnNext.disabled = state.page >= state.totalPages;
}

function mostrarAlerta(msg) {
  alertBox.textContent = msg;
  alertBox.classList.remove('hidden');
}

function ocultarAlerta() {
  alertBox.classList.add('hidden');
}

function escaparHTML(str) {
  const div = document.createElement('div');
  div.textContent = str ?? '';
  return div.innerHTML;
}