import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { z } from 'zod';

const api = 'https://www.accountingspain.com/diagnostico-alquiler-vacacional/api/subvenciones/';
const fuente = 'https://www.infosubvenciones.es/bdnstrans/GE/es/convocatoria/';
const territorios = ['', 'ES', 'ES61', 'ES24', 'ES12', 'ES53', 'ES70', 'ES13', 'ES41', 'ES42', 'ES51', 'ES52', 'ES43', 'ES11', 'ES30', 'ES62', 'ES22', 'ES21', 'ES23', 'ES63', 'ES64'];
const annotations = {readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true};

async function consultar(ruta, params) {
  const response = await fetch(api + ruta + '?' + new URLSearchParams(params), {
    headers: {Accept: 'application/json'}, signal: AbortSignal.timeout(25000)
  });
  if (!response.ok) throw new Error('Consulta de la fuente no disponible (HTTP ' + response.status + ').');
  return response.json();
}
const resultado = data => ({content: [{type: 'text', text: JSON.stringify(data)}]});

export default {
  async fetch(request) {
    if (new URL(request.url).pathname !== '/mcp') return new Response('Not found', {status:404});
    if (request.method !== 'POST') return new Response(null, {status:405, headers:{Allow:'POST'}});
    const origin=request.headers.get('Origin');
    if (origin && origin !== new URL(request.url).origin) return new Response(null,{status:403});
    const server = new McpServer({name:'subvenciones-accounting-spain',version:'1.0.0'});
    server.registerTool('buscar_subvenciones',{
      description:'Busca convocatorias de la BDNS en España, incluidas históricas y nominativas. Un territorio vacío incluye todos los ámbitos.',
      inputSchema:{texto:z.string().max(200).default(''),territorio:z.enum(territorios).default(''),administracion:z.enum(['','LOCAL','AUTONOMICA','ESTADO','OTROS']).default(''),pagina:z.number().int().min(0).max(999999).default(0)}, annotations
    },async ({texto,territorio,administracion,pagina})=>{
      const datos=await consultar('busqueda',{q:texto,territorio,tipo:administracion,page:pagina});
      for (const row of datos.content) row.fuente=fuente+row.numeroConvocatoria;
      return resultado(datos);
    });
    server.registerTool('consultar_convocatoria',{
      description:'Consulta beneficiarios, territorio, procedimiento y plazos por código BDNS. Comprueba los plazos relativos en las bases.',
      inputSchema:{codigo_bdns:z.string().regex(/^[0-9]{1,10}$/)}, annotations
    },async ({codigo_bdns})=>{
      const datos=await consultar('ficha',{bdns:codigo_bdns});
      if (String(datos.codigoBDNS)!==codigo_bdns) throw new Error('La ficha no coincide con el código solicitado.');
      return resultado({...datos,fuente:fuente+codigo_bdns});
    });
    const transport = new WebStandardStreamableHTTPServerTransport({sessionIdGenerator:undefined,enableJsonResponse:true});
    await server.connect(transport);
    return transport.handleRequest(request);
  }
};
