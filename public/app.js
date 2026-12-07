const loginForm = document.getElementById('login-form');
const mensajeEl = document.getElementById('mensaje');
const submitBtn = loginForm.querySelector('button[type="submit"]');

const PERFILES_AGENDA = ['funcionario', 'veterinario'];
const PERFILES_HISTORIAL = ['vecino', 'comunitario'];

function mostrarMensaje(texto) {
  mensajeEl.textContent = texto;
}

loginForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  mostrarMensaje('');

  const rut = document.getElementById('rut').value.trim();
  const clave = document.getElementById('password').value;

  if (!rut || !clave) {
    mostrarMensaje('Ingresa tu RUT y contraseña.');
    return;
  }

  submitBtn.disabled = true;
  submitBtn.textContent = 'Validando...';

  try {
    const response = await fetch('https://nucleo-tr.onrender.com/api/nucleo/sesiones', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rut, clave })
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok || !data.token) {
      mostrarMensaje(data.error?.mensaje || data.mensaje || 'Credenciales inválidas.');
      return;
    }

    if (!PERFILES_AGENDA.includes(data.perfil) && !PERFILES_HISTORIAL.includes(data.perfil)) {
      localStorage.clear();
      mostrarMensaje(`El perfil "${data.perfil}" no está autorizado para operar en el Consultorio Veterinario (M4).`);
      return;
    }

    localStorage.setItem('token', data.token);
    localStorage.setItem('usuario', JSON.stringify({
      rut: data.rut,
      perfil: data.perfil,
      nombre: data.nombre
    }));

    if (PERFILES_AGENDA.includes(data.perfil)) {
      window.location.href = 'agenda.html';
    } else {
      window.location.href = 'historial.html';
    }
  } catch {
    mostrarMensaje('No se pudo conectar con el servicio de autenticación (Núcleo). Intenta nuevamente.');
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = 'Iniciar sesión';
  }
});