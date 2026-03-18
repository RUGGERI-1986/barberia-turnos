import { supabase } from './supabase.js'

// ---- NAVEGACIÓN ----
const btnCliente = document.getElementById('btn-cliente')
const btnBarbero = document.getElementById('btn-barbero')
const vistaCliente = document.getElementById('vista-cliente')
const vistaBarbero = document.getElementById('vista-barbero')

btnCliente.addEventListener('click', () => {
  vistaCliente.style.display = 'block'
  vistaBarbero.style.display = 'none'
  btnCliente.classList.add('active')
  btnBarbero.classList.remove('active')
})

btnBarbero.addEventListener('click', () => {
  const clave = prompt('Ingresá la contraseña del barbero:')
  if (clave !== 'octavioymario') {
    alert('Contraseña incorrecta')
    return
  }
  vistaBarbero.style.display = 'block'
  vistaCliente.style.display = 'none'
  btnBarbero.classList.add('active')
  btnCliente.classList.remove('active')
  cargarTurnosHoy()
})


// ---- HORARIOS ----
const inputFecha = document.getElementById('fecha')
let horaSeleccionada = null

inputFecha.addEventListener('change', async () => {
  const fecha = inputFecha.value
  if (!fecha) return
  await mostrarHorariosDisponibles(fecha)
})

async function mostrarHorariosDisponibles(fecha) {
  const contenedor = document.getElementById('horarios-disponibles')
  contenedor.innerHTML = 'Cargando...'

  const todosLosHorarios = generarHorarios()

  // Traer turnos ya reservados para esa fecha
  const { data: turnosOcupados } = await supabase
    .from('turnos')
    .select('hora')
    .eq('fecha', fecha)
    .eq('estado', 'confirmado')

  // Traer bloqueos que afecten esa fecha
  const { data: bloqueos } = await supabase
    .from('bloqueos')
    .select('*')
    .lte('fecha_inicio', fecha)
    .gte('fecha_fin', fecha)

  const ocupados = turnosOcupados.map(t => t.hora.slice(0, 5))

  contenedor.innerHTML = ''
  todosLosHorarios.forEach(hora => {
    const bloqueado = bloqueos.some(b => {
      if (!b.hora_inicio) return true
      return hora >= b.hora_inicio.slice(0, 5) && hora < b.hora_fin.slice(0, 5)
    })

    const btn = document.createElement('button')
    btn.textContent = hora
    btn.classList.add('horario-btn')

    if (ocupados.includes(hora) || bloqueado) {
      btn.disabled = true
      btn.style.opacity = '0.4'
    } else {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.horario-btn').forEach(b => b.classList.remove('selected'))
        btn.classList.add('selected')
        horaSeleccionada = hora
      })
    }
    contenedor.appendChild(btn)
  })
}

function generarHorarios() {
  const horarios = []
  for (let h = 10; h < 22; h++) {
    horarios.push(`${String(h).padStart(2, '0')}:00`)
    horarios.push(`${String(h).padStart(2, '0')}:30`)
  }
  return horarios
}

// ---- RESERVAR TURNO ----
const btnReservar = document.getElementById('btn-reservar')

btnReservar.addEventListener('click', async () => {
  const nombre = document.getElementById('nombre').value.trim()
  const telefono = document.getElementById('telefono').value.trim()
  const email = document.getElementById('email').value.trim()
  const fecha = inputFecha.value

  if (!nombre || !telefono || !email || !fecha || !horaSeleccionada) {
    alert('Completá todos los campos y seleccioná un horario')
    return
  }

  const token = crypto.randomUUID()

  const { error } = await supabase
    .from('turnos')
    .insert({
      nombre,
      telefono,
      email,
      fecha,
      hora: horaSeleccionada,
      estado: 'confirmado',
      token_cancelacion: token
    })

  if (error) {
    alert('Error al reservar. Intentá de nuevo.')
    return
  }

  // Mostrar confirmación
  document.getElementById('formulario-turno').style.display = 'none'
  document.getElementById('confirmacion').style.display = 'block'
  document.getElementById('detalle-confirmacion').textContent =
    `${nombre}, tu turno es el ${fecha} a las ${horaSeleccionada}`
})

// ---- CANCELAR TURNO ----
async function cancelarTurno() {
  const params = new URLSearchParams(window.location.search)
  const token = params.get('cancelar')

  if (!token) return

  const { data, error } = await supabase
    .from('turnos')
    .select('*')
    .eq('token_cancelacion', token)
    .single()

  if (error || !data) {
    alert('Link de cancelación inválido.')
    return
  }

  if (data.estado === 'cancelado') {
    alert('Este turno ya fue cancelado.')
    return
  }

  const confirmar = confirm(
    `¿Cancelar el turno de ${data.nombre} el ${data.fecha} a las ${data.hora.slice(0, 5)}?`
  )

  if (!confirmar) return

  await supabase
    .from('turnos')
    .update({ estado: 'cancelado' })
    .eq('token_cancelacion', token)

  alert('Turno cancelado correctamente.')
}

cancelarTurno()
// ---- PANEL BARBERO ----
async function cargarTurnosHoy() {
  const hoy = new Date().toISOString().split('T')[0]
  await cargarTurnos(hoy, hoy)
}

document.getElementById('btn-hoy').addEventListener('click', cargarTurnosHoy)

document.getElementById('btn-semana').addEventListener('click', async () => {
  const hoy = new Date()
  const inicio = hoy.toISOString().split('T')[0]
  const fin = new Date(hoy.setDate(hoy.getDate() + 6)).toISOString().split('T')[0]
  await cargarTurnos(inicio, fin)
})

async function cargarTurnos(inicio, fin) {
  const { data, error } = await supabase
    .from('turnos')
    .select('*')
    .gte('fecha', inicio)
    .lte('fecha', fin)
    .eq('estado', 'confirmado')
    .order('fecha')
    .order('hora')

  const lista = document.getElementById('lista-turnos')

  if (error || !data.length) {
    lista.innerHTML = '<p>No hay turnos en este período.</p>'
    return
  }

  lista.innerHTML = data.map(t => `
    <div class="turno-card">
      <strong>${t.fecha} - ${t.hora.slice(0, 5)}</strong>
      <p>${t.nombre} | ${t.telefono}</p>
      <a href="https://wa.me/54${t.telefono}" target="_blank">Enviar WhatsApp</a>
      <button onclick="cancelarTurnoBarbero(${t.id})" style="background:#e53e3e; margin-top:10px; margin-right:8px;">Cancelar turno</button>
      <button onclick="completarTurno(${t.id})" style="background:#38a169; margin-top:10px;">Completado</button>
    </div>
  `).join('')
}

// ---- BLOQUEOS ----
document.getElementById('btn-bloquear').addEventListener('click', async () => {
  const fechaInicio = document.getElementById('bloqueo-fecha-inicio').value
  const fechaFin = document.getElementById('bloqueo-fecha-fin').value
  const horaInicio = document.getElementById('bloqueo-hora-inicio').value
  const horaFin = document.getElementById('bloqueo-hora-fin').value
  const motivo = document.getElementById('bloqueo-motivo').value

  if (!fechaInicio || !fechaFin) {
    alert('Completá las fechas de bloqueo')
    return
  }

  const { error } = await supabase
    .from('bloqueos')
    .insert({
      fecha_inicio: fechaInicio,
      fecha_fin: fechaFin,
      hora_inicio: horaInicio || null,
      hora_fin: horaFin || null,
      motivo: motivo || null
    })

  if (error) {
    alert('Error al bloquear. Intentá de nuevo.')
    return
  }

  alert('Horario bloqueado correctamente.')
})

window.cancelarTurnoBarbero = async (id) => {
  const confirmar = confirm('¿Cancelar este turno?')
  if (!confirmar) return

  const { error } = await supabase
    .from('turnos')
    .update({ estado: 'cancelado' })
    .eq('id', id)

  if (error) {
    alert('Error al cancelar.')
    return
  }

  alert('Turno cancelado.')
  cargarTurnosHoy()
}

window.completarTurno = async (id) => {
  const { error } = await supabase
    .from('turnos')
    .update({ estado: 'completado' })
    .eq('id', id)

  if (error) {
    alert('Error al marcar como completado.')
    return
  }

  alert('Turno marcado como completado.')
  cargarTurnosHoy()
}