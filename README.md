# Subvenciones MCP · Accounting Spain

Servidor MCP de solo lectura para consultar convocatorias de subvenciones de España desde Codex, OpenClaw y otros clientes compatibles con stdio. Consulta la BDNS a través de la API pública del [buscador de Accounting Spain](https://www.accountingspain.com/subvenciones/). Cada resultado enlaza a la ficha oficial. Requiere conexión a internet y [uv](https://docs.astral.sh/uv/). No requiere cuenta ni clave de API.

## Instalación

Clona este repositorio y entra en su directorio.

```sh
git clone https://github.com/accountingspain/subvenciones-mcp.git
cd subvenciones-mcp
```

En Codex, registra el servidor desde ese directorio y abre una sesión nueva.

```sh
codex mcp add subvenciones -- "$(command -v uv)" run --script "$PWD/mcp_subvenciones.py"
```

En una versión de OpenClaw con soporte MCP nativo, añade esta entrada a la sección existente de servidores MCP. Conserva los demás servidores y sustituye las dos rutas por las de tu instalación. El proceso que ejecuta OpenClaw necesita acceso a ambas rutas.

```json
{
  "mcp": {
    "servers": {
      "subvenciones": {
        "command": "/ruta/a/uv",
        "args": ["run", "--script", "/ruta/a/subvenciones-mcp/mcp_subvenciones.py"]
      }
    }
  }
}
```

## Consultas

| Herramienta | Ejemplo de argumentos |
|---|---|
| `buscar_subvenciones` | `{"territorio":"ES62","administracion":"LOCAL","texto":"","pagina":0}` |
| `consultar_convocatoria` | `{"codigo_bdns":"945274"}` |

El ejemplo busca convocatorias locales en Murcia. El territorio vacío consulta todos los ámbitos. El código `ES` selecciona el ámbito nacional. El esquema de la herramienta incluye las comunidades y ciudades autónomas. La paginación comienza en cero. La búsqueda incluye histórico y concesiones nominativas. Verifica beneficiarios y plazos en las bases oficiales antes de solicitar una ayuda.

Los filtros y la consulta de búsqueda se transmiten a la API de Accounting Spain para consultar el registro público. Evita incluir datos privados. La disponibilidad depende de esa API y de la BDNS. La licencia MIT cubre el código del proyecto. La reutilización de los datos se rige por las [condiciones de la BDNS](https://www.infosubvenciones.es/bdnstrans/GE/es/avisolegal).

## Prueba en directo

```sh
uv run --with mcp==1.27.1 prueba.py
```

## Conexión remota

En un cliente compatible con MCP Streamable HTTP, añade la URL `https://subvenciones.accountingspain.md/mcp`. El servicio es público, de solo lectura y no necesita clave. Cada petición se procesa sin conservar sesión. Solo se consultan los servicios públicos del buscador y sus fuentes oficiales.

Para reconstruir el módulo de Cloudflare Workers, ejecuta `npm ci` y `npm run build`. El archivo resultante es `dist/worker.mjs`. En Cloudflare Workers, configura un Worker de módulos con ese archivo como módulo principal, compatibilidad Node.js (`nodejs_compat`) y dominio personalizado. El servidor Python local sigue disponible como transporte stdio.
