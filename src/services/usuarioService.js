import { peticion } from "./apiClient";

export const listarUsuarios = () => peticion("/usuarios", { auth: true });
export const crearUsuario = (usuario) => peticion("/usuarios", { metodo: "POST", cuerpo: usuario, auth: true });
export const actualizarUsuario = (id, usuario) =>
  peticion(`/usuarios/${id}`, { metodo: "PUT", cuerpo: usuario, auth: true });
export const eliminarUsuario = (id) => peticion(`/usuarios/${id}`, { metodo: "DELETE", auth: true });
