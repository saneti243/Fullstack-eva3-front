import { peticion } from "./apiClient";

// Solo viajan nombre, dirección y los pares producto/cantidad. El total lo calcula el servidor
// y los datos de la tarjeta nunca salen del navegador.
export const crearPedido = ({ nombre, direccion, carrito }) =>
  peticion("/pedidos", {
    metodo: "POST",
    auth: true,
    cuerpo: {
      nombre,
      direccion,
      items: carrito.map((i) => ({ productoId: i.id, cantidad: i.cantidad }))
    }
  });

export const listarMisPedidos = () => peticion("/pedidos/mis-pedidos", { auth: true });
export const listarTodosLosPedidos = () => peticion("/pedidos", { auth: true });
