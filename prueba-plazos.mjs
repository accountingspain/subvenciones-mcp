import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clasificar } from './mejoras.mjs';
import { interpretarPlazo } from './plazos.mjs';
import worker from './worker.mjs';

const ficha = {
  codigoBDNS:'932993',
  fechaInicioSolicitud:'2027-01-01',
  fechaFinSolicitud:'2027-02-25',
  textInicio:'1 de enero del 2027',
  textFin:'31 de enero del 2027, con sanción al 25de febrero de 2027'
};
const {codigoBDNS, ...originales} = ficha;
const ordinaria = {codigoBDNS:'947090', fechaInicioSolicitud:'2026-12-01', fechaFinSolicitud:'2026-12-31'};
const fuenteBOC = 'https://www.gobiernodecanarias.org/boc/2026/204/3529.html';

for (const [instante, estado, defecto] of [
  ['2026-12-31T23:59:59Z', 'no_iniciado'],
  ['2027-01-31T23:30:00Z', 'ordinario_abierto'],
  ['2027-01-31T23:59:00Z', 'ordinario_abierto'],
  ['2027-01-31T23:59:59.999Z', 'ordinario_abierto'],
  ['2027-02-01T00:00:00Z', 'admision_con_penalizacion', /Todavía se admite/],
  ['2027-02-25T23:30:00Z', 'admision_con_penalizacion', /Todavía se admite/],
  ['2027-02-26T00:00:00Z', 'cerrado', /Plazo definitivo cerrado/]
]) {
  test(`BDNS 932993 en Canarias ${instante}`, () => {
    const encaje = clasificar(ficha, {}, new Date(instante));
    assert.equal(encaje.plazo.estado, estado);
    if (defecto) assert.match(encaje.no_cumple[0].criterio, defecto);
    else assert.deepEqual(encaje.no_cumple, []);
  });
}

test('Plazo ordinario informado por BDNS y sin penalización', () => {
  const plazo = interpretarPlazo(ordinaria, new Date('2026-12-31T12:00:00Z'));
  assert.equal(plazo.estado, 'ordinario_abierto');
  assert.equal(plazo.cierre_ordinario, '2026-12-31');
  assert.equal(plazo.cierre_con_penalizacion, null);
  assert.equal(plazo.penalizacion, null);
  assert.equal(plazo.zona_horaria, null);
  assert.equal(plazo.verificacion, 'informado_bdns');
  assert.equal(interpretarPlazo({...ordinaria, textFin:'31 de diciembre de 2026'}).cierre_ordinario, '2026-12-31');
  assert.equal(interpretarPlazo(ordinaria, new Date('2026-12-31T23:30:00Z')).estado, 'por_verificar');
  assert.equal(interpretarPlazo(ordinaria, new Date('2027-01-01T00:00:00Z')).estado, 'cerrado');
});

for (const [tipo, datos] of [
  ['relativo de cierre', {...ordinaria, textFin:'En los 15 días hábiles siguientes a la publicación'}],
  ['relativo de apertura', {...ordinaria, textInicio:'Desde el día siguiente a la publicación'}],
  ['discrepante', {...ordinaria, codigoBDNS:'947073', textFin:'Sin plazo de solicitud'}],
  ['fecha discrepante', {...ordinaria, textFin:'30 de diciembre de 2026'}],
  ['fecha inválida', {...ordinaria, fechaFinSolicitud:'2026-12-32'}],
  ['ventana penalizada de otro código', {...ficha, codigoBDNS:'123456'}],
  ['ficha 932993 modificada', {...ficha, fechaFinSolicitud:'2027-02-26'}]
]) {
  test(`Plazo ${tipo} queda por verificar`, () => {
    const {plazo, no_cumple, pendiente} = clasificar(datos, {}, new Date('2027-03-01T12:00:00Z'));
    assert.equal(plazo.estado, 'por_verificar');
    assert.equal(plazo.cierre_ordinario, null);
    assert.equal(plazo.cierre_con_penalizacion, null);
    assert.equal(plazo.penalizacion, null);
    assert.deepEqual(no_cumple, []);
    assert.match(pendiente[0].criterio, /Revisar la fuente oficial/);
  });
}

test('Las tres herramientas del Worker conservan los datos BDNS y distinguen los cierres', async t => {
  t.mock.timers.enable({apis:['Date'], now:new Date('2027-02-01T00:00:00Z')});
  t.mock.method(globalThis, 'fetch', async url => {
    const peticion = new URL(url);
    const id = peticion.searchParams.get('bdns') ?? peticion.searchParams.get('numConv');
    if (id === codigoBDNS) return Response.json(ficha);
    if (id === ordinaria.codigoBDNS) return Response.json(ordinaria);
    if (peticion.pathname.endsWith('/busqueda')) {
      return Response.json({content:[{numeroConvocatoria:'947090'}],hasNext:false});
    }
    throw new Error(`Petición inesperada: ${peticion}`);
  });

  async function llamar(name, args) {
    const respuesta = await worker.fetch(new Request('https://mcp.example/mcp', {
      method:'POST',
      headers:{Accept:'application/json, text/event-stream','Content-Type':'application/json'},
      body:JSON.stringify({jsonrpc:'2.0', id:1, method:'tools/call', params:{name, arguments:args}})
    }));
    assert.equal(respuesta.status, 200);
    const mensaje = await respuesta.json();
    assert.ok(mensaje.result && !mensaje.result.isError, JSON.stringify(mensaje));
    return JSON.parse(mensaje.result.content[0].text);
  }

  const consulta = await llamar('consultar_convocatoria', {codigo_bdns:codigoBDNS});
  const encaje = await llamar('evaluar_encaje', {codigo_bdns:codigoBDNS, perfil:{territorio:'ES70'}});
  const solicitud = await llamar('preparar_solicitud', {codigo_bdns:codigoBDNS});
  for (const [clave, valor] of Object.entries(originales)) assert.equal(consulta[clave], valor);
  for (const {plazo} of [consulta, encaje, solicitud]) {
    assert.deepEqual(plazo.bdns, originales);
    assert.equal(plazo.inicio_ordinario, '2027-01-01');
    assert.equal(plazo.cierre_ordinario, '2027-01-31');
    assert.equal(plazo.cierre_con_penalizacion, '2027-02-25');
    assert.equal(plazo.hora_cierre, '23:59');
    assert.equal(plazo.zona_horaria, 'Atlantic/Canary');
    assert.equal(plazo.fuente, fuenteBOC);
    assert.equal(plazo.verificacion, 'verificado_fuente_oficial');
    assert.equal(plazo.estado, 'admision_con_penalizacion');
    assert.match(plazo.penalizacion, /1 %.*día hábil/);
  }
  assert.equal(solicitud.fin, '2027-01-31');
  assert.match(encaje.no_cumple[0].criterio, /Todavía se admite/);
  assert.equal((await llamar('preparar_solicitud', {codigo_bdns:ordinaria.codigoBDNS})).fin, '2026-12-31');
  assert.equal((await llamar('buscar_subvenciones', {texto:'agricultura'})).content[0].numeroConvocatoria, '947090');
});
