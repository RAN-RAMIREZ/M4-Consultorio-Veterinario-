# M4 — Consultorio Veterinario Municipal

Módulo de atención clínica veterinaria y gestión de citas del **Sistema Municipal de Tenencia Responsable de Mascotas**, integrado con el servicio de autenticación y padrón (**Núcleo / M1**) y persistencia en **MongoDB Atlas**.

- **URL de despliegue (Render):** https://m4-consultorio-veterinario.onrender.com
- **Repositorio (GitHub):** https://github.com/RAN-RAMIREZ/M4-Consultorio-Veterinario-
- **Rama principal:** `main`
- **SHA del commit de la demo:** `32a8debd0b06ae780704f3ecdfc207459158d8ee`
- **Video demo (acceso público sin permisos):** https://drive.google.com/file/d/12don72zMbY-fLfbk9IKMqHZ6DWWXQYoX/view?usp=sharing
- **Sección y grupo:** `FB50-C1`
- **Equipo de cierre ES4:** Ranses Rafael Encarnación Ramírez (`RAN-RAMIREZ`), Ignacio Torres

## Stack tecnológico

- **Backend:** Node.js, Express, Mongoose, MongoDB Atlas (`tr_consultorio`)
- **Frontend:** HTML5, CSS3, JavaScript modular (`public/*.html` y `public/js/*.js`)
- **Integración externa:** Núcleo / Registro Municipal (`https://nucleo-tr.onrender.com`) para validación JWT y consulta de animales

## Ejecución en local

1. Clonar el repositorio e instalar dependencias:

```bash
git clone https://github.com/RAN-RAMIREZ/M4-Consultorio-Veterinario-
cd M4-Consultorio-Veterinario-
npm install
```

2. Copiar `.env.example` a `.env` y configurar las variables de entorno (sin subir credenciales al repositorio):

```env
PORT=3000
MONGO_URI=mongodb+srv://<usuario>:<password>@cluster.mongodb.net/tr_consultorio
NUCLEO_URL=https://nucleo-tr.onrender.com
```

3. Iniciar el servidor:

```bash
npm start
```

4. Abrir `http://localhost:3000` en el navegador y verificar el estado del servicio en `GET /api/consultorio/estado`.

## Usuarios de prueba del Núcleo

Clave de prueba para todos los usuarios seed del Núcleo: **`tenencia2026`**.

| Perfil | RUT de prueba | Alcance en M4 |
| :--- | :--- | :--- |
| `vecino` | `11111111-1` | Agendar y cancelar citas de sus mascotas; consultar historial clínico, recetas y vacunas propias (HU-03, HU-06, HU-08) |
| `comunitario` | `14444444-2` | Agendar y cancelar citas de animales comunitarios asociados; consultar historial, recetas y vacunas por ID comunitario con validación M1 (HU-03, HU-06, HU-08) |
| `funcionario` | `18888888-7` / `17777777-3` | Ver agenda diaria, agendar citas y gestionar estados (`confirmada`, `ausente`, `cancelada`), sin acceso a fichas clínicas (HU-06, HU-07) |
| `veterinario` | `15555555-6` | Ver agenda diaria, atender citas confirmadas en box, sellar fichas clínicas (RN-06), agregar notas complementarias y registrar recetas/vacunas (HU-01, HU-02, HU-04, HU-05) |

## Historias de usuario implementadas

| ID | Historia | Responsable | Estado | Ruta o pantalla |
| :--- | :--- | :--- | :--- | :--- |
| HU-01 | Como veterinario quiero registrar y sellar la atención clínica de una cita confirmada para dejar un respaldo clínico íntegro y trazable de la consulta | Ignacio Torres | funciona | `POST /api/consultorio/atenciones` (`box.html`) |
| HU-02 | Como veterinario quiero anexar notas complementarias fechadas y firmadas a una ficha ya sellada para agregar antecedentes posteriores sin alterar el registro original | Ignacio Torres | funciona | `POST /api/consultorio/atenciones/:id/notas` (`box.html`, `historial.html`) |
| HU-03 | Como vecino o comunitario quiero consultar el historial clínico de mis mascotas para conocer sus atenciones, diagnósticos y controles previos | RAN-RAMIREZ | funciona | `GET /api/consultorio/historial/:animalId` (`historial.html`) |
| HU-04 | Como veterinario quiero registrar prescripciones digitales (recetas) para indicar tratamientos y dosis de forma estructurada | Ignacio Torres | funciona | `POST /api/consultorio/recetas` (`recetas-vacunas.html`) |
| HU-05 | Como veterinario quiero registrar vacunas administradas (tipo, lote, fecha y próxima dosis) para mantener al día el control sanitario del animal | Ignacio Torres | funciona | `POST /api/consultorio/vacunas` (`recetas-vacunas.html`) |
| HU-06 | Como vecino, comunitario o funcionario quiero agendar y gestionar citas en bloques de 30 minutos para ordenar la atención veterinaria por sede y horario | RAN-RAMIREZ | funciona | `POST /api/consultorio/citas` (`citas.html`) |
| HU-07 | Como funcionario quiero confirmar citas agendadas o registrar ausencias y cancelaciones para preparar la agenda diaria del box clínico | RAN-RAMIREZ | funciona | `PATCH /api/consultorio/citas/:id/estado` (`agenda.html`) |
| HU-08 | Como vecino o comunitario quiero revisar las recetas y vacunas de mis mascotas para seguir los tratamientos y próximas dosis indicadas | RAN-RAMIREZ | funciona | `GET /api/consultorio/recetas` y `/vacunas` (`recetas-vacunas.html`) |

## Arquitectura, seguridad y reglas de negocio

- **Autenticación descentralizada (JWT) y RBAC:** Validación obligatoria de token contra el Núcleo (`Authorization: Bearer <token>`) y control de acceso por perfil en todas las rutas de M4, en cumplimiento de la Ley 21.459 y la Ley 21.719.
- **RN-05 (Privacidad clínica):** Solo el veterinario y el tutor correspondiente (`vecino`/`comunitario` validado por RUT y M1) pueden acceder al historial médico, recetas y vacunas; el perfil funcionario queda bloqueado de fichas clínicas.
- **RN-06 (Sellado e inmutabilidad):** Una ficha sellada no se edita ni se elimina (HTTP `409 Conflict`); los antecedentes posteriores se agregan mediante `NotaComplementaria` con fecha y autor.
- **RN-07 (Trazabilidad de insumos):** Registro de vacunas con tipo, lote, fecha de aplicación y próxima dosis (formateo consistente en UTC).
- **RN-08 (Estados de cita):** Atención en box habilitada únicamente sobre citas en estado `confirmada`, respetando las transiciones (`agendada`, `confirmada`, `atendida`, `cancelada`, `ausente`).
- **RN-09 (Integridad y disponibilidad):** Validación de `ObjectId`, bloques de 30 minutos sin solapamiento y fechas válidas.
