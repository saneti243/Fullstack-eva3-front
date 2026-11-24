import { peticion, guardarSesion, borrarSesion, leerSesionGuardada } from "./apiClient";

// Del usuario del backend solo se conserva lo necesario para la interfaz (nunca hay contraseña).
export const aSesionUI = (u) => ({ correo: u.correo, nombre: u.nombre, rol: u.rol });

export const registrar = (datos) => peticion("/auth/register", { metodo: "POST", cuerpo: datos });

export const iniciarSesion = async (correo, password) => {
  const r = await peticion("/auth/login", { metodo: "POST", cuerpo: { correo, password } });
  guardarSesion({ accessToken: r.accessToken, refreshToken: r.refreshToken, usuario: aSesionUI(r.usuario) });
  return aSesionUI(r.usuario);
};

// Valida contra el servidor la sesión guardada (por ejemplo tras recargar la página).
export const validarSesion = async () => {
  const perfil = await peticion("/auth/me", { auth: true });
  const guardada = leerSesionGuardada();
  if (guardada) guardarSesion({ ...guardada, usuario: aSesionUI(perfil) });
  return aSesionUI(perfil);
};

export const cerrarSesion = async () => {
  const guardada = leerSesionGuardada();
  borrarSesion();
  if (!guardada) return;
  try {
    await peticion("/auth/logout", { metodo: "POST", cuerpo: { refreshToken: guardada.refreshToken } });
  } catch {
    // Aunque el servidor no responda, la sesión local ya fue eliminada.
  }
};
