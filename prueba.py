"""Comprueba el registro de herramientas y una búsqueda seguida de la ficha oficial."""
import asyncio
import json
import sys
from pathlib import Path

from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client


async def comprobar():
    script = Path(__file__).with_name("mcp_subvenciones.py")
    params = StdioServerParameters(command=sys.executable, args=[str(script)])
    async with stdio_client(params) as (reader, writer), ClientSession(reader, writer) as session:
        await session.initialize()
        nombres = {tool.name for tool in (await session.list_tools()).tools}
        assert nombres == {"buscar_subvenciones", "consultar_convocatoria"}
        resultado = await session.call_tool("buscar_subvenciones", {"territorio": "ES62", "administracion": "LOCAL"})
        assert not resultado.isError, resultado.content
        filas = json.loads(resultado.content[0].text)["content"]
        assert filas and all(fila["nivel1"] == "LOCAL" for fila in filas)
        codigo = str(filas[0]["numeroConvocatoria"])
        ficha = await session.call_tool("consultar_convocatoria", {"codigo_bdns": codigo})
        assert not ficha.isError, ficha.content
        assert str(json.loads(ficha.content[0].text)["codigoBDNS"]) == codigo
        print("Consulta y ficha verificadas", codigo)


if __name__ == "__main__":
    asyncio.run(comprobar())
