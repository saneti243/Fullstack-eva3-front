import { peticion, ApiError, guardarSesion, leerSesionGuardada, borrarSesion, EVENTO_SESION_EXPIRADA } from "../services/apiClient";

const resp = (status, cuerpo) =>
  Promise.resolve({ ok: status < 300, status, text: () => Promise.resolve(cuerpo === undefined ? "" : JSON.stringify(cuerpo)) });

describe("apiClient (comunicación con la API REST)", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    guardarSesion({ accessToken: "A1", refreshToken: "R1", usuario: { correo: "a@duoc.cl", nombre: "A", rol: "cliente" } });
  });
  afterEach(() => borrarSesion());

  it("agrega el encabezado Bearer solo cuando auth=true", async () => {
    const f = spyOn(window, "fetch").and.callFake(() => resp(200, []));
    await peticion("/productos");
    await peticion("/pedidos/mis-pedidos", { auth: true });
    expect(f.calls.argsFor(0)[1].headers.Authorization).toBeUndefined();
    expect(f.calls.argsFor(1)[1].headers.Authorization).toBe("Bearer A1");
  });

  it("serializa el cuerpo como JSON y usa el método indicado", async () => {
    const f = spyOn(window, "fetch").and.callFake(() => resp(201, { id: 1 }));
    await peticion("/productos", { metodo: "POST", cuerpo: { nombre: "x" }, auth: true });
    const init = f.calls.mostRecent().args[1];
    expect(init.method).toBe("POST");
    expect(init.headers["Content-Type"]).toBe("application/json");
    expect(init.body).toBe('{"nombre":"x"}');
  });

  it("convierte las respuestas de error en ApiError con mensaje y errores por campo", async () => {
    spyOn(window, "fetch").and.callFake(() => resp(400, { message: "Datos inválidos", errores: { nombre: "obligatorio" } }));
    try {
      await peticion("/productos", { metodo: "POST", cuerpo: {}, auth: true });
      fail("debía lanzar");
    } catch (e) {
      expect(e instanceof ApiError).toBeTrue();
      expect(e.status).toBe(400);
      expect(e.message).toBe("Datos inválidos");
      expect(e.errores.nombre).toBe("obligatorio");
    }
  });

  it("informa un mensaje claro cuando no hay conexión con el servidor", async () => {
    spyOn(window, "fetch").and.returnValue(Promise.reject(new TypeError("Failed")));
    try {
      await peticion("/productos");
      fail("debía lanzar");
    } catch (e) {
      expect(e.status).toBe(0);
      expect(e.message).toContain("No se pudo conectar");
    }
  });

  it("ante un 401 renueva el token UNA vez, guarda el nuevo par y repite la petición", async () => {
    const f = spyOn(window, "fetch").and.callFake((url, init) => {
      if (url.endsWith("/auth/refresh")) return resp(200, { accessToken: "A2", refreshToken: "R2", usuario: { correo: "a@duoc.cl", nombre: "A", rol: "cliente" } });
      return init.headers.Authorization === "Bearer A2" ? resp(200, { ok: true }) : resp(401, { message: "expirado" });
    });
    const r = await peticion("/pedidos/mis-pedidos", { auth: true });
    expect(r.ok).toBeTrue();
    expect(f.calls.count()).toBe(3); // original, refresh, reintento
    expect(JSON.parse(f.calls.argsFor(1)[1].body).refreshToken).toBe("R1");
    const guardada = leerSesionGuardada();
    expect(guardada.accessToken).toBe("A2");
    expect(guardada.refreshToken).toBe("R2");
  });

  it("peticiones simultáneas con token vencido comparten una sola renovación", async () => {
    let refrescos = 0;
    spyOn(window, "fetch").and.callFake((url, init) => {
      if (url.endsWith("/auth/refresh")) {
        refrescos += 1;
        return resp(200, { accessToken: "A2", refreshToken: "R2", usuario: { correo: "a@duoc.cl", nombre: "A", rol: "cliente" } });
      }
      return init.headers.Authorization === "Bearer A2" ? resp(200, []) : resp(401, { message: "expirado" });
    });
    await Promise.all([peticion("/pedidos/mis-pedidos", { auth: true }), peticion("/auth/me", { auth: true })]);
    expect(refrescos).toBe(1);
  });

  it("si la renovación falla borra la sesión y emite el evento de sesión expirada", async () => {
    spyOn(window, "fetch").and.callFake(() => resp(401, { message: "no" }));
    const alExpirar = jasmine.createSpy("expirada");
    window.addEventListener(EVENTO_SESION_EXPIRADA, alExpirar);
    try {
      await peticion("/auth/me", { auth: true });
      fail("debía lanzar");
    } catch (e) {
      expect(e.status).toBe(401);
    } finally {
      window.removeEventListener(EVENTO_SESION_EXPIRADA, alExpirar);
    }
    expect(alExpirar).toHaveBeenCalledTimes(1);
    expect(leerSesionGuardada()).toBeNull();
  });

  it("una petición pública con 401 no intenta renovar la sesión", async () => {
    const f = spyOn(window, "fetch").and.callFake(() => resp(401, { message: "Correo o contraseña incorrectos." }));
    try {
      await peticion("/auth/login", { metodo: "POST", cuerpo: { correo: "a", password: "b" } });
      fail("debía lanzar");
    } catch (e) {
      expect(e.message).toContain("incorrectos");
    }
    expect(f.calls.count()).toBe(1);
  });

  it("leerSesionGuardada ignora datos corruptos", () => {
    window.sessionStorage.setItem("sesion_tienda67", "{no-json");
    expect(leerSesionGuardada()).toBeNull();
  });
});
