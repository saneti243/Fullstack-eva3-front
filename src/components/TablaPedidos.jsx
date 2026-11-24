import React from "react";

const formatoFecha = (iso) => {
  const f = new Date(iso);
  return isNaN(f.getTime()) ? "-" : f.toLocaleString("es-CL");
};

// Tabla de pedidos reutilizada por "Mis pedidos" (cliente) y "Pedidos" (vendedor/administrador).
export default function TablaPedidos({ pedidos, mostrarCliente = false }) {
  if (pedidos.length === 0) {
    return (
      <div className="alert alert-info" data-testid="sin-pedidos">
        No hay pedidos registrados.
      </div>
    );
  }
  return (
    <div className="table-responsive">
      <table className="table table-striped align-middle" data-testid="tabla-pedidos">
        <thead className="table-dark">
          <tr>
            <th>N°</th>
            <th>Fecha</th>
            {mostrarCliente && <th>Cliente</th>}
            <th>Productos</th>
            <th>Dirección</th>
            <th>Total</th>
            <th>Estado</th>
          </tr>
        </thead>
        <tbody>
          {pedidos.map((p) => (
            <tr key={p.id} data-testid={`pedido-${p.id}`}>
              <td>{p.id}</td>
              <td>{formatoFecha(p.fecha)}</td>
              {mostrarCliente && (
                <td>
                  {p.nombreCliente}
                  <div className="small text-muted">{p.correoUsuario}</div>
                </td>
              )}
              <td>
                <ul className="list-unstyled mb-0 small">
                  {p.items.map((i) => (
                    <li key={i.productoId}>
                      {i.cantidad} × {i.nombreProducto}
                    </li>
                  ))}
                </ul>
              </td>
              <td>{p.direccion}</td>
              <td className="fw-semibold">${p.total.toLocaleString("es-CL")}</td>
              <td><span className="badge bg-success">{p.estado}</span></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
