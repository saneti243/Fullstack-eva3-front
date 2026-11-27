# Tienda67 – Frontend (React) integrado con backend Spring Boot

Proyecto de **DSY1104 – Desarrollo Fullstack II** (Duoc UC) · **Evaluación Parcial 3: integrando backend y frontend**.

Este repositorio es el **frontend**. El backend (Spring Boot + JWT + Swagger) está en su propio repositorio: `tienda67-backend`.

## Tecnologías
React 18 · React Router 6 · Bootstrap 5 · `fetch` (cliente HTTP propio con JWT) · Jasmine + Karma · React Testing Library.

## Requisitos
- Node.js 18+ y npm
- Backend en ejecución en `http://localhost:8080` (ver README del backend)
- Chrome/Chromium solo para las pruebas Karma

## Ejecutar
```bash
npm install
npm start          # http://localhost:3000
```
Si el backend corre en otra dirección, crea un archivo `.env` (hay un ejemplo en `.env.example`):
```
REACT_APP_API_URL=http://localhost:8080/api
```
> Importante: levanta primero el backend. Sin él el catálogo no carga y se muestra un aviso con botón **Reintentar**.

## Usuarios de prueba (los crea el backend)
| Rol | Correo | Contraseña |
|---|---|---|
| Administrador | `admin@duoc.cl` | `admin123` |
| Vendedor | `vendedor@duoc.cl` | `vend123` |
| Cliente | `cliente@gmail.com` | `cli123` |

Los usuarios que se registran desde la página siempre quedan como **cliente**. Solo un administrador puede crear vendedores o administradores desde *Panel → Usuarios*.

## Qué cambió respecto a la Evaluación 2
| Antes (Eva 2) | Ahora (Eva 3) |
|---|---|
| Productos, usuarios y sesión en `localStorage` | Productos, usuarios y pedidos en la **base de datos** vía API REST |
| Login comparaba contraseñas en el navegador | Login contra `POST /api/auth/login`; el servidor devuelve **JWT** |
| Rol asignado por palabra clave del correo | Rol decidido **solo por el servidor** |
| Pago simulado | `POST /api/pedidos`: el servidor valida stock, descuenta y calcula el total |
| Carrito en `localStorage` | Igual (el carrito sigue siendo del navegador) |

## Arquitectura de la integración
```
src/services/
├── apiClient.js       fetch central: agrega Bearer token, renueva el token en 401, emite evento si la sesión expira
├── authService.js     login / registro / validar sesión / logout
├── productoService.js CRUD de productos
├── usuarioService.js  CRUD de usuarios (admin)
└── pedidoService.js   crear pedido, mis pedidos, todos los pedidos
```

### Flujo de datos
1. `App` carga el catálogo con `GET /api/productos` (público).
2. Login: `POST /api/auth/login` → `{accessToken, refreshToken, usuario}`; se guardan en `sessionStorage`.
3. Cada petición protegida envía `Authorization: Bearer <accessToken>`.
4. Si el servidor responde **401**, `apiClient` llama una sola vez a `POST /api/auth/refresh`, guarda el nuevo par de tokens y repite la petición. Si el refresh falla, se limpia la sesión y se vuelve al login.
5. Pagar: se envían solo `nombre`, `dirección` y `[{productoId, cantidad}]`. **Nunca** se envían los datos de tarjeta ni el total.

### Gestión de sesión
- Tokens y datos básicos del usuario viven en **`sessionStorage`**: sobreviven a recargas (F5) y se borran al cerrar la pestaña.
- Al iniciar, `App` restaura la sesión **de forma síncrona** (sin parpadeo hacia `/login`) y luego la valida con `GET /api/auth/me`; también refresca nombre/rol por si cambiaron.
- Cerrar sesión borra el storage y revoca el refresh token en el servidor (`POST /api/auth/logout`).
- La contraseña nunca se guarda en el navegador.

### Restricciones de acceso por rol
| Interfaz / acción | Invitado | Cliente | Vendedor | Administrador |
|---|:-:|:-:|:-:|:-:|
| Catálogo, detalle, carrito, blogs | ✅ | ✅ | ✅ | ✅ |
| Pagar (botón habilitado) | ❌ pide login | ✅ | ✅ | ✅ |
| `/mis-pedidos` | ❌ → login | ✅ | ✅ | ✅ |
| `/admin` (productos: crear/editar) | ❌ → login | ❌ → inicio | ✅ | ✅ |
| Botón **Eliminar** producto | — | — | ❌ oculto | ✅ |
| `/admin/pedidos` | ❌ → login | ❌ → inicio | ✅ | ✅ |
| `/admin/usuarios` | ❌ → login | ❌ → inicio | ❌ → `/admin` | ✅ |

Se aplica en **dos capas**: el componente `RutaProtegida` y la ocultación de botones en la interfaz (experiencia de usuario), y el **backend** que responde 401/403 aunque alguien intente llamar a la API directamente (seguridad real).

## Pruebas unitarias e integración (Jasmine + Karma)
```bash
npm test           # karma start karma.conf.js --single-run
```
- `ApiClient.spec.js`: encabezado Bearer, errores, renovación de token, renovaciones simultáneas, evento de sesión expirada.
- `App.spec.js`: integración de toda la aplicación contra un **backend simulado** (login, persistencia tras recarga, renovación, rutas por rol, CRUD, pago, errores del servidor).
- `Autenticacion.spec.js`, `PagoYAdmin.spec.js`, `Tienda67.spec.js`, `Validaciones.spec.js`: componentes y validaciones.

El reporte de cobertura queda en `coverage/`.

## Estructura
```
src/
├── components/   Navbar, Footer, ProductCard, RutaProtegida, AdminNav, TablaPedidos
├── pages/        Home, Productos, DetalleProducto, Carrito, Login, Registro, MisPedidos,
│                 AdminProductos, AdminUsuarios, AdminPedidos, Nosotros, Blogs, Contacto
├── services/     capa HTTP (ver arriba)
├── hooks/        useLocalStorage (carrito)
├── utils/        validaciones y storage
└── test/         specs Jasmine
```

## Solución de problemas
| Problema | Causa / solución |
|---|---|
| "No se pudo conectar con el servidor" | El backend no está corriendo o `REACT_APP_API_URL` es incorrecta |
| Error CORS en la consola | El backend solo permite `http://localhost:3000`; usa ese puerto o define `CORS_ORIGINS` en el backend |
| "Debes iniciar sesión o tu sesión expiró" | El refresh token venció (7 días) o se cerró la sesión: vuelve a iniciar sesión |
| Karma no abre Chrome | Instala Chrome/Chromium o define `CHROME_BIN` |

## Scripts
| Comando | Descripción |
|---|---|
| `npm start` | Servidor de desarrollo |
| `npm run build` | Build de producción |
| `npm test` | Pruebas Karma (una sola ejecución) |
