const meses = 'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split(' ');
const fuenteBDNS = 'https://www.infosubvenciones.es/bdnstrans/GE/es/convocatoria/';
const fuenteBOC = 'https://www.gobiernodecanarias.org/boc/2026/204/3529.html';
const fechaLocal = {
  'Atlantic/Canary': new Intl.DateTimeFormat('sv-SE', {timeZone:'Atlantic/Canary'}),
  'Europe/Madrid': new Intl.DateTimeFormat('sv-SE', {timeZone:'Europe/Madrid'})
};
const normalizar = valor => String(valor ?? '').trim().toLowerCase().normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ');

function fechaISO(valor) {
  if (typeof valor !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return null;
  const fecha = new Date(valor);
  return Number.isFinite(fecha.getTime()) && fecha.toISOString().slice(0, 10) === valor ? valor : null;
}

function concuerda(texto, fecha) {
  const limpio = normalizar(texto);
  if (!limpio || limpio === fecha) return true;
  const numerica = limpio.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  const escrita = limpio.match(/^(\d{1,2}) de ([a-z]+) del? (\d{4})$/);
  if (!numerica && !escrita) return false;
  const [, dia, mes, anio] = numerica ?? escrita;
  const numeroMes = numerica ? mes : String(meses.indexOf(mes) + 1);
  return `${anio}-${numeroMes.padStart(2, '0')}-${dia.padStart(2, '0')}` === fecha;
}

function estadoEnFecha(plazo, hoy) {
  if (plazo.inicio_ordinario && hoy < plazo.inicio_ordinario) return 'no_iniciado';
  if (hoy <= plazo.cierre_ordinario) return 'ordinario_abierto';
  if (plazo.cierre_con_penalizacion && hoy <= plazo.cierre_con_penalizacion) return 'admision_con_penalizacion';
  return 'cerrado';
}

export function interpretarPlazo(d, ahora = new Date()) {
  const {codigoBDNS, fechaInicioSolicitud, fechaFinSolicitud, textInicio, textFin} = d;
  const bdns = {
    fechaInicioSolicitud:fechaInicioSolicitud ?? null, fechaFinSolicitud:fechaFinSolicitud ?? null,
    textInicio:textInicio ?? null, textFin:textFin ?? null
  };
  const inicio = fechaISO(fechaInicioSolicitud);
  const fin = fechaISO(fechaFinSolicitud);
  const plazo = {
    bdns, inicio_ordinario:null, cierre_ordinario:null, cierre_con_penalizacion:null,
    hora_cierre:null, zona_horaria:null, penalizacion:null,
    fuente:fuenteBDNS + codigoBDNS, verificacion:'por_verificar', estado:'por_verificar'
  };
  if (String(codigoBDNS) === '932993') {
    // Apartado quinto del BOC. Si la ficha cambia, hay que cotejar la convocatoria de nuevo.
    if (inicio !== '2027-01-01' || fin !== '2027-02-25' || !concuerda(textInicio, inicio) ||
        !/^31 de enero del? 2027, con sancion al 25\s*de febrero del? 2027\.?$/.test(normalizar(textFin))) return plazo;
    Object.assign(plazo, {
      inicio_ordinario:inicio, cierre_ordinario:'2027-01-31', cierre_con_penalizacion:fin,
      hora_cierre:'23:59', zona_horaria:'Atlantic/Canary', penalizacion:'Reducción del 1 % por cada día hábil fuera del plazo ordinario.',
      fuente:fuenteBOC, verificacion:'verificado_fuente_oficial'
    });
  } else {
    // shortcut: los textos con condiciones requieren revisar las bases, ampliar al verificar un formato recurrente.
    if (!fin || (fechaInicioSolicitud && !inicio) || (inicio && inicio > fin) ||
        !concuerda(textInicio, inicio) || !concuerda(textFin, fin)) return plazo;
    Object.assign(plazo, {inicio_ordinario:inicio, cierre_ordinario:fin, verificacion:'informado_bdns'});
  }
  const canarias = estadoEnFecha(plazo, fechaLocal['Atlantic/Canary'].format(ahora));
  const peninsular = estadoEnFecha(plazo, fechaLocal['Europe/Madrid'].format(ahora));
  if (plazo.zona_horaria || canarias === peninsular) plazo.estado = canarias;
  return plazo;
}
