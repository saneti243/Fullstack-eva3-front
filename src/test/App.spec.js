import React from "react";
import { esperar } from "./esperar";
import { render, fireEvent, waitFor, cleanup } from "@testing-library/react";
import App from "../App";

// ---------- Backend simulado (se reemplaza window.fetch) ----------
const USUARIOS = {
  "admin@duoc.cl": { id: 1, run: "11111111K", nombre: "Admin", correo: "admin@duoc.cl", rol: "administrador", password: "admin123" },
  "vendedor@duoc.cl": { id: 2, run: "22222222K", nombre: "Vera Vendedora", correo: "vendedor@duoc.cl", rol: "vendedor", password: "vend123" },
  "cliente@gmail.com": { id: 3, run: "33333333K", nombre: "Carlos Cliente", correo: "cliente@gmail.com", rol: "cliente", password: "cli123" }
};
const PRODUCTOS = () => [
  { id: 1, nombre: "Audífonos In-Ear Pro", categoria: "Tecnología", precio: 19990, stock: 15, imagen: "/images/audifonos.jpg", descripcion: "d" },
  { id: 2, nombre: "Libro Verity", categoria: "Libros", precio: 16990, stock: 20, imagen: "/images/verity.jpg", descripcion: "d" }
];

const json = (status, cuerpo) =>
  Promise.resolve({ ok: status >= 200 && status < 300, status, text: () => Promise.resolve(cuerpo === undefined ? "" : JSON.stringify(cuerpo)) });

// tokens: "acc-<correo>" válido; "viejo-<correo>" provoca 401 hasta renovar; refresh "ref-<correo>"
function instalarBackend(opciones = {}) {
  const llamadas = [];
  const productos = PRODUCTOS();
  const sinPassword = ({ password, ...resto }) => resto; // eslint-disable-line no-unused-vars
  const respuestaAuth = (u) => ({ accessToken: `acc-${u.correo}`, refreshToken: `ref-${u.correo}`, usuario: sinPassword(u) });

  spyOn(window, "fetch").and.callFake((url, init = {}) => {
    const ruta = url.replace("http://localhost:8080/api", "");
    const metodo = init.method || "GET";
    const auth = (init.headers && init.headers.Authorization) || "";
    const cuerpo = init.body ? JSON.parse(init.body) : undefined;
    llamadas.push({ ruta, metodo, auth, cuerpo });

    const token = auth.replace("Bearer ", "");
    const correoToken = token.split("-").slice(1).join("-");
    const usuario = token.startsWith("acc-") ? USUARIOS[correoToken] : null;
    const exigir = (...roles) => {
      if (!usuario) return json(401, { message: "Debes iniciar sesión o tu sesión expiró." });
      if (roles.length && !roles.includes(usuario.rol)) return json(403, { message: "No tienes permisos para realizar esta acción." });
      return null;
    };

    if (ruta === "/productos" && metodo === "GET") return json(200, productos);
    if (ruta === "/auth/login") {
      const u = USUARIOS[cuerpo.correo];
      return u && u.password === cuerpo.password ? json(200, respuestaAuth(u)) : json(401, { message: "Correo o contraseña incorrectos." });
    }
    if (ruta === "/auth/refresh") {
      const correo = cuerpo.refreshToken.replace("ref-", "");
      return USUARIOS[correo] && !opciones.refreshInvalido ? json(200, respuestaAuth(USUARIOS[correo])) : json(401, { message: "Refresh token inválido." });
    }
    if (ruta === "/auth/logout") return json(204);
    if (ruta === "/auth/me") return exigir() || json(200, sinPassword(usuario));
    if (ruta === "/auth/register") {
      if (USUARIOS[cuerpo.correo]) return json(409, { message: "Este correo ya está registrado.", errores: { correo: "Este correo ya está registrado." } });
      return json(201, { id: 9, ...cuerpo, rol: "cliente", password: undefined });
    }
    if (ruta === "/productos" && metodo === "POST") {
      return exigir("administrador", "vendedor") || json(201, { id: 99, ...cuerpo });
    }
    if (ruta.startsWith("/productos/") && metodo === "DELETE") return exigir("administrador") || json(204);
    if (ruta === "/usuarios") return exigir("administrador") || json(200, Object.values(USUARIOS).map(sinPassword));
    if (ruta === "/pedidos" && metodo === "POST") {
      const falla = exigir();
      if (falla) return falla;
      if (opciones.sinStock) return json(409, { message: 'Stock insuficiente para "Audífonos In-Ear Pro". Disponible: 1.' });
      return json(201, { id: 41, total: 19990, items: [], estado: "PAGADO" });
    }
    if (ruta === "/pedidos/mis-pedidos") return exigir() || json(200, []);
    if (ruta === "/pedidos") return exigir("administrador", "vendedor") || json(200, []);
    return json(404, { message: "no existe" });
  });
  return llamadas;
}

const cambiar = (u, id, valor) => fireEvent.change(u.getByTestId(id), { target: { value: valor } });
const irA = (ruta) => window.history.pushState({}, "", ruta);
const sembrarSesion = (correo, accessToken) => {
  const { password, ...usuario } = USUARIOS[correo]; // eslint-disable-line no-unused-vars
  window.sessionStorage.setItem("sesion_tienda67", JSON.stringify({
    accessToken: accessToken || `acc-${correo}`, refreshToken: `ref-${correo}`,
    usuario: { correo: usuario.correo, nombre: usuario.nombre, rol: usuario.rol }
  }));
};
const iniciarSesionUI = async (u, correo, password) => {
  cambiar(u, "login-correo", correo);
  cambiar(u, "login-password", password);
  fireEvent.click(u.getByTestId("btn-login"));
};

describe("Integración Frontend ↔ Backend (App con API simulada)", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    irA("/");
  });
  afterEach(() => {
    cleanup();
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  it("carga el catálogo desde la API (GET /productos) y lo muestra", async () => {
    const llamadas = instalarBackend();
    const u = render(<App />);
    await esperar(() => !!u.getByTestId("btn-add-1"));
    expect(llamadas.some((l) => l.ruta === "/productos" && l.metodo === "GET")).toBeTrue();
  });

  it("muestra un aviso con botón Reintentar cuando el backend no responde", async () => {
    spyOn(window, "fetch").and.returnValue(Promise.reject(new TypeError("Failed to fetch")));
    const u = render(<App />);
    await esperar(() => u.getByTestId("error-catalogo").textContent.includes("No se pudo conectar"));
  });

  it("agregar al carrito persiste en localStorage y actualiza el badge", async () => {
    instalarBackend();
    const u = render(<App />);
    await waitFor(() => u.getByTestId("btn-add-1"));
    fireEvent.click(u.getByTestId("btn-add-1"));
    fireEvent.click(u.getByTestId("btn-add-1"));
    expect(u.getByTestId("cart-badge").textContent).toBe("2");
    expect(JSON.parse(window.localStorage.getItem("carrito_tienda67"))[0].cantidad).toBe(2);
  });

  it("login correcto guarda tokens en sessionStorage (no en localStorage) y lleva al panel", async () => {
    instalarBackend();
    irA("/login");
    const u = render(<App />);
    await iniciarSesionUI(u, "vendedor@duoc.cl", "vend123");
    await esperar(() => !!u.getByTestId("admin-form-titulo"));
    expect(u.getByTestId("nav-saludo").textContent).toContain("Vera Vendedora");
    const guardada = JSON.parse(window.sessionStorage.getItem("sesion_tienda67"));
    expect(guardada.accessToken).toBe("acc-vendedor@duoc.cl");
    expect(guardada.refreshToken).toBe("ref-vendedor@duoc.cl");
    expect(window.localStorage.getItem("sesion_tienda67")).toBeNull();
    expect(JSON.stringify(guardada)).not.toContain("password");
  });

  it("login incorrecto muestra el mensaje del servidor y no crea sesión", async () => {
    instalarBackend();
    irA("/login");
    const u = render(<App />);
    await iniciarSesionUI(u, "admin@duoc.cl", "equivocada");
    await esperar(() => u.getByTestId("error-login-correo").textContent.includes("incorrectos"));
    expect(window.sessionStorage.getItem("sesion_tienda67")).toBeNull();
  });

  it("PERSISTENCIA: al recargar la página la sesión sigue activa y se valida con /auth/me", async () => {
    const llamadas = instalarBackend();
    sembrarSesion("vendedor@duoc.cl");
    irA("/admin");
    const u = render(<App />); // equivale a un F5 con la sesión guardada
    expect(u.getByTestId("nav-saludo").textContent).toContain("Vera Vendedora"); // inmediato, sin parpadeo a /login
    expect(u.getByTestId("admin-form-titulo")).not.toBeNull();
    await esperar(() => llamadas.some((l) => l.ruta === "/auth/me" && l.auth === "Bearer acc-vendedor@duoc.cl"));
  });

  it("RENOVACIÓN: si el access token venció, se renueva con el refresh token y se repite la petición", async () => {
    const llamadas = instalarBackend();
    sembrarSesion("cliente@gmail.com", "viejo-cliente@gmail.com");
    const u = render(<App />);
    await esperar(() => llamadas.some((l) => l.ruta === "/auth/refresh"));
    await esperar(() => JSON.parse(window.sessionStorage.getItem("sesion_tienda67")).accessToken === "acc-cliente@gmail.com");
    expect(u.getByTestId("nav-saludo").textContent).toContain("Carlos Cliente");
  });

  it("si el token venció y no se puede renovar, la sesión se cierra y se limpia el storage", async () => {
    instalarBackend({ refreshInvalido: true });
    sembrarSesion("cliente@gmail.com", "viejo-cliente@gmail.com");
    const u = render(<App />);
    await esperar(() => !!u.getByTestId("nav-login"));
    expect(window.sessionStorage.getItem("sesion_tienda67")).toBeNull();
  });

  it("cerrar sesión borra el storage y revoca el refresh token en el servidor", async () => {
    const llamadas = instalarBackend();
    sembrarSesion("cliente@gmail.com");
    const u = render(<App />);
    fireEvent.click(u.getByTestId("btn-logout"));
    expect(u.getByTestId("nav-login")).not.toBeNull();
    expect(window.sessionStorage.getItem("sesion_tienda67")).toBeNull();
    await esperar(() => llamadas.some((l) => l.ruta === "/auth/logout" && l.cuerpo.refreshToken === "ref-cliente@gmail.com"));
  });

  it("ACCESO: un invitado que entra a /admin es enviado al login con aviso de acceso denegado", async () => {
    instalarBackend();
    irA("/admin");
    const u = render(<App />);
    expect(u.getByTestId("login-acceso-denegado")).not.toBeNull();
  });

  it("ACCESO: un cliente no puede abrir /admin ni /admin/usuarios y no ve el panel en el menú", async () => {
    instalarBackend();
    sembrarSesion("cliente@gmail.com");
    irA("/admin");
    const u = render(<App />);
    expect(u.queryByTestId("admin-form-titulo")).toBeNull();
    expect(u.queryByTestId("nav-panel")).toBeNull();
    expect(window.location.pathname).toBe("/");
  });

  it("ACCESO: un vendedor entra al panel de productos, pero /admin/usuarios lo devuelve a /admin", async () => {
    instalarBackend();
    sembrarSesion("vendedor@duoc.cl");
    irA("/admin/usuarios");
    const u = render(<App />);
    expect(u.getByTestId("admin-form-titulo")).not.toBeNull();
    expect(u.queryByText("Usuarios", { selector: "a" })).toBeNull();
  });

  it("ACCIÓN: el vendedor no ve el botón Eliminar; el administrador sí", async () => {
    instalarBackend();
    sembrarSesion("vendedor@duoc.cl");
    irA("/admin");
    const v = render(<App />);
    await waitFor(() => v.getByTestId("btn-editar-1"));
    expect(v.queryByTestId("btn-eliminar-1")).toBeNull();
    v.unmount();
    window.sessionStorage.clear();
    sembrarSesion("admin@duoc.cl");
    const a = render(<App />);
    await waitFor(() => a.getByTestId("btn-editar-1"));
    expect(a.getByTestId("btn-eliminar-1")).not.toBeNull();
  });

  it("el administrador gestiona usuarios (GET /usuarios con su token)", async () => {
    const llamadas = instalarBackend();
    sembrarSesion("admin@duoc.cl");
    irA("/admin/usuarios");
    const u = render(<App />);
    await esperar(() => !!u.getByTestId("usu-editar-cliente@gmail.com"));
    const peticion = llamadas.find((l) => l.ruta === "/usuarios");
    expect(peticion.auth).toBe("Bearer acc-admin@duoc.cl");
  });

  it("el vendedor crea un producto con POST /productos y aparece en el inventario", async () => {
    const llamadas = instalarBackend();
    sembrarSesion("vendedor@duoc.cl");
    irA("/admin");
    const u = render(<App />);
    await waitFor(() => u.getByTestId("btn-editar-1"));
    cambiar(u, "admin-nombre", "Mouse Gamer");
    cambiar(u, "admin-precio", "15990");
    fireEvent.click(u.getByTestId("admin-guardar"));
    await esperar(() => !!u.getByText("Mouse Gamer"));
    const post = llamadas.find((l) => l.ruta === "/productos" && l.metodo === "POST");
    expect(post.cuerpo.precio).toBe(15990);
    expect(post.cuerpo.id).toBeUndefined();
    expect(post.auth).toBe("Bearer acc-vendedor@duoc.cl");
  });

  it("registro: envía los datos sin rol y, si el correo existe, muestra el error del servidor", async () => {
    const llamadas = instalarBackend();
    irA("/registro");
    const u = render(<App />);
    cambiar(u, "input-nombre", "Ana Admin");
    cambiar(u, "input-run", "19011022K");
    cambiar(u, "input-correo", "cliente@gmail.com");
    cambiar(u, "input-password", "1234");
    cambiar(u, "select-region", "Biobío");
    cambiar(u, "select-comuna", "Concepción");
    fireEvent.click(u.getByTestId("btn-submit-registro"));
    await esperar(() => u.getByTestId("form-error").textContent.includes("ya está registrado"));
    const envio = llamadas.find((l) => l.ruta === "/auth/register");
    expect(envio.cuerpo.rol).toBeUndefined();
  });

  it("PAGO: crea el pedido enviando solo producto/cantidad (sin tarjeta ni total) y vacía el carrito", async () => {
    const llamadas = instalarBackend();
    sembrarSesion("cliente@gmail.com");
    window.localStorage.setItem("carrito_tienda67", JSON.stringify([
      { id: 1, nombre: "Audífonos In-Ear Pro", categoria: "Tecnología", precio: 19990, cantidad: 1, imagen: "/x.jpg", descripcion: "" }
    ]));
    irA("/carrito");
    const u = render(<App />);
    cambiar(u, "pago-nombre", "Carlos Cliente");
    cambiar(u, "pago-run", "19011022K");
    cambiar(u, "pago-direccion", "Av. Providencia 123");
    cambiar(u, "pago-tarjeta", "1234567812345678");
    cambiar(u, "pago-vencimiento", "1235");
    cambiar(u, "pago-cvv", "123");
    fireEvent.click(u.getByTestId("btn-pagar"));
    await esperar(() => u.getByTestId("pago-exitoso").textContent.includes("N° 41"));
    const pedido = llamadas.find((l) => l.ruta === "/pedidos" && l.metodo === "POST");
    expect(pedido.cuerpo.items).toEqual([{ productoId: 1, cantidad: 1 }]);
    const texto = JSON.stringify(pedido.cuerpo);
    expect(texto).not.toContain("1234");
    expect(texto).not.toContain("total");
    expect(JSON.parse(window.localStorage.getItem("carrito_tienda67")).length).toBe(0);
  });

  it("PAGO: si el servidor responde stock insuficiente, se muestra el error y el carrito se conserva", async () => {
    instalarBackend({ sinStock: true });
    sembrarSesion("cliente@gmail.com");
    window.localStorage.setItem("carrito_tienda67", JSON.stringify([
      { id: 1, nombre: "Audífonos In-Ear Pro", categoria: "Tecnología", precio: 19990, cantidad: 5, imagen: "/x.jpg", descripcion: "" }
    ]));
    irA("/carrito");
    const u = render(<App />);
    cambiar(u, "pago-nombre", "Carlos Cliente");
    cambiar(u, "pago-run", "19011022K");
    cambiar(u, "pago-direccion", "Av. Providencia 123");
    cambiar(u, "pago-tarjeta", "1234567812345678");
    cambiar(u, "pago-vencimiento", "1235");
    cambiar(u, "pago-cvv", "123");
    fireEvent.click(u.getByTestId("btn-pagar"));
    await esperar(() => u.getByTestId("pago-error").textContent.includes("Stock insuficiente"));
    expect(JSON.parse(window.localStorage.getItem("carrito_tienda67")).length).toBe(1);
  });
});
