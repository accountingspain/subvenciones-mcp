# /// script
# requires-python = ">=3.10"
# dependencies = ["mcp==1.27.1"]
# ///
"""MCP de solo lectura del buscador de Accounting Spain."""
from typing import Literal

import httpx
from mcp.server.fastmcp import FastMCP
from pydantic import Field
from typing import Annotated

server = FastMCP("Subvenciones Accounting Spain")
API = "https://www.accountingspain.com/diagnostico-alquiler-vacacional/api/subvenciones/"
OFICIAL = "https://www.infosubvenciones.es/bdnstrans/GE/es/convocatoria/"
TERRITORIOS = dict(zip(
    "ES ES61 ES24 ES12 ES53 ES70 ES13 ES41 ES42 ES51 ES52 ES43 ES11 ES30 ES62 ES22 ES21 ES23 ES63 ES64".split(),
    "Ámbito nacional|Andalucía|Aragón|Asturias|Illes Balears|Canarias|Cantabria|Castilla y León|Castilla-La Mancha|Cataluña|Comunidad Valenciana|Extremadura|Galicia|Madrid|Murcia|Navarra|País Vasco|La Rioja|Ceuta|Melilla".split("|"),
    strict=True,
))

async def consultar(ruta, parametros):
    async with httpx.AsyncClient(timeout=25) as client:
        response = await client.get(API + ruta, params=parametros)
        response.raise_for_status()
        return response.json()

@server.tool()
async def buscar_subvenciones(
    texto: Annotated[str, Field(max_length=200)] = "",
    territorio: Annotated[str, Field(description=str(TERRITORIOS))] = "",
    administracion: Literal["", "LOCAL", "AUTONOMICA", "ESTADO", "OTROS"] = "",
    pagina: Annotated[int, Field(ge=0, le=999999)] = 0,
) -> dict:
    """Busca convocatorias de toda España. Territorio vacío incluye todos los ámbitos. La primera página es 0. Los resultados incluyen histórico y concesiones nominativas."""
    if territorio and territorio not in TERRITORIOS:
        raise ValueError("Selecciona un código de territorio válido.")
    params = dict(q=texto, territorio=territorio, tipo=administracion, page=pagina)
    datos = await consultar("busqueda", params)
    for row in datos["content"]:
        row["fuente"] = OFICIAL + str(row["numeroConvocatoria"])
    return datos

@server.tool()
async def consultar_convocatoria(codigo_bdns: Annotated[str, Field(pattern=r"^[0-9]{1,10}$")]) -> dict:
    """Consulta beneficiarios, territorio, procedimiento y plazos por código BDNS. Si el plazo depende de las bases, indícalo expresamente."""
    datos = await consultar("ficha", {"bdns": codigo_bdns})
    if str(datos.get("codigoBDNS")) != codigo_bdns:
        raise ValueError("La ficha devuelta no coincide con el código solicitado.")
    datos["fuente"] = OFICIAL + codigo_bdns
    return datos

if __name__ == "__main__":
    server.run()
