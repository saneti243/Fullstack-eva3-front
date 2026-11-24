import { peticion } from "./apiClient";

export const listarProductos = () => peticion("/productos");
export const crearProducto = (producto) => peticion("/productos", { metodo: "POST", cuerpo: producto, auth: true });
export const actualizarProducto = (id, producto) =>
  peticion(`/productos/${id}`, { metodo: "PUT", cuerpo: producto, auth: true });
export const eliminarProducto = (id) => peticion(`/productos/${id}`, { metodo: "DELETE", auth: true });
