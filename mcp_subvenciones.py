# /// script
# requires-python = ">=3.10"
# dependencies = ["mcp==1.27.1"]
# ///
"""Adaptador stdio del MCP público de Accounting Spain."""
import asyncio
from contextlib import asynccontextmanager

import httpx
from mcp import ClientSession
from mcp.client.streamable_http import streamable_http_client
from mcp.server.lowlevel import Server
from mcp.server.stdio import stdio_server

URL = "https://www.accountingspain.com/subvenciones/mcp"
server = Server("Subvenciones Accounting Spain")


@asynccontextmanager
async def remoto():
    async with httpx.AsyncClient(timeout=90, headers={"User-Agent": "AccountingSpain-MCP/1.1"}) as http:
        async with streamable_http_client(URL, http_client=http) as (entrada, salida, _):
            async with ClientSession(entrada, salida) as sesion:
                await sesion.initialize()
                yield sesion


@server.list_tools()
async def listar():
    async with remoto() as sesion:
        return (await sesion.list_tools()).tools


@server.call_tool()
async def invocar(name, arguments):
    async with remoto() as sesion:
        return await sesion.call_tool(name, arguments)


async def main():
    async with stdio_server() as (entrada, salida):
        await server.run(entrada, salida, server.create_initialization_options())


if __name__ == "__main__":
    asyncio.run(main())
