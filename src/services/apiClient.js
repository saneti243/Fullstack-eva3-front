// Cliente HTTP central. Todas las llamadas al backend pasan por aquí:
//  - agrega el encabezado Authorization: Bearer <accessToken>
//  - si el servidor responde 401 intenta renovar la sesión UNA vez con el refresh token y repite la petición
//  - si la renovación falla, borra la sesión y avisa a la aplicación (evento "tienda67:sesion-expirada")

const URL_BASE = (() => {
  try {
    // En el build de React esta expresión se reemplaza por el valor de la variable REACT_APP_API_URL.
    return process.env.REACT_APP_API_URL;
  } catch {
    return undefined; // En las pruebas (Karma) "process" no existe.
  }
})() || "http://localhost:8080/api";

export const API_URL = URL_BASE.replace(/\/$/, "");
export const EVENTO_SESION_EXPIRADA = "tienda67:sesion-expirada";

// La sesión se guarda en sessionStorage: sobrevive a las recargas de página (F5) pero se borra al cerrar
// la pestaña, lo que limita el tiempo de exposición del token si alguien usa el mismo equipo.
const CLAVE_SESION = "sesion_tienda67";

export class ApiError extends Error {
  constructor(status, mensaje, errores = null) {
    super(mensaje);
    this.name = "ApiError";
    this.status = status;
    this.errores = errores; // { campo: mensaje } cuando el backend valida por campo
  }
}

export const leerSesionGuardada = () => {
  try {
    const crudo = window.sessionStorage.getItem(CLAVE_SESION);
    const sesion = crudo ? JSON.parse(crudo) : null;
    return sesion && sesion.accessToken && sesion.refreshToken && sesion.usuario ? sesion : null;
  } catch {
    return null;
  }
};

export const guardarSesion = ({ accessToken, refreshToken, usuario }) => {
  try {
    window.sessionStorage.setItem(CLAVE_SESION, JSON.stringify({ accessToken, refreshToken, usuario }));
  } catch {
    // almacenamiento no disponible: la sesión vivirá solo mientras no se recargue la página
  }
};

export const borrarSesion = () => {
  try {
    window.sessionStorage.removeItem(CLAVE_SESION);
  } catch {
    // nada que hacer
  }
};

const leerCuerpo = async (respuesta) => {
  if (respuesta.status === 204) return null;
  const texto = await respuesta.text();
  if (!texto) return null;
  try {
    return JSON.parse(texto);
  } catch {
    return null;
  }
};

const enviar = async (ruta, { metodo = "GET", cuerpo, token } = {}) => {
  const encabezados = {};
  if (cuerpo !== undefined) encabezados["Content-Type"] = "application/json";
  if (token) encabezados.Authorization = `Bearer ${token}`;

  let respuesta;
  try {
    respuesta = await fetch(`${API_URL}${ruta}`, {
      method: metodo,
      headers: encabezados,
      body: cuerpo !== undefined ? JSON.stringify(cuerpo) : undefined
    });
  } catch {
    throw new ApiError(0, "No se pudo conectar con el servidor. Verifica que el backend esté en ejecución.");
  }

  const datos = await leerCuerpo(respuesta);
  if (!respuesta.ok) {
    throw new ApiError(
      respuesta.status,
      (datos && datos.message) || "Ocurrió un error inesperado.",
      (datos && datos.errores) || null
    );
  }
  return datos;
};

// Se comparte una única renovación en curso para que varias peticiones simultáneas no gasten el
// refresh token más de una vez (el backend lo rota y rechazaría el segundo uso).
let renovacionEnCurso = null;

const renovarSesion = () => {
  if (renovacionEnCurso) return renovacionEnCurso;
  const guardada = leerSesionGuardada();
  if (!guardada) return Promise.reject(new ApiError(401, "No hay sesión activa."));

  renovacionEnCurso = enviar("/auth/refresh", { metodo: "POST", cuerpo: { refreshToken: guardada.refreshToken } })
    .then((r) => {
      guardarSesion({ accessToken: r.accessToken, refreshToken: r.refreshToken, usuario: r.usuario });
      return r;
    })
    .finally(() => {
      renovacionEnCurso = null;
    });
  return renovacionEnCurso;
};

const expirarSesion = () => {
  borrarSesion();
  window.dispatchEvent(new Event(EVENTO_SESION_EXPIRADA));
};

/**
 * @param {string} ruta  Ruta relativa a la API, ej: "/productos"
 * @param {{metodo?:string, cuerpo?:any, auth?:boolean}} opciones  auth=true envía el token de la sesión
 */
export const peticion = async (ruta, { metodo = "GET", cuerpo, auth = false } = {}) => {
  const sesion = auth ? leerSesionGuardada() : null;
  try {
    return await enviar(ruta, { metodo, cuerpo, token: sesion?.accessToken });
  } catch (error) {
    if (!(auth && sesion && error instanceof ApiError && error.status === 401)) throw error;
    // El access token venció o fue rechazado: se intenta renovar una sola vez.
    try {
      const nueva = await renovarSesion();
      return await enviar(ruta, { metodo, cuerpo, token: nueva.accessToken });
    } catch (errorRenovacion) {
      if (errorRenovacion instanceof ApiError && errorRenovacion.status === 401) expirarSesion();
      throw errorRenovacion;
    }
  }
};
