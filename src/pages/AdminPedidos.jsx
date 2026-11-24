import React, { useEffect, useState } from "react";
import AdminNav from "../components/AdminNav";
import TablaPedidos from "../components/TablaPedidos";
import { listarTodosLosPedidos } from "../services/pedidoService";

export default function AdminPedidos({ rol = "vendedor" }) {
  const [pedidos, setPedidos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let activo = true;
    listarTodosLosPedidos()
      .then((datos) => activo && setPedidos(datos))
      .catch((e) => activo && setError(e.message))
      .finally(() => activo && setCargando(false));
    return () => {
      activo = false;
    };
  }, []);

  return (
    <div className="container py-4">
      <h2 className="mb-3 fw-bold">Panel de Administración - Pedidos</h2>
      <AdminNav rol={rol} />
      {cargando && <p className="text-muted" data-testid="pedidos-cargando">Cargando pedidos...</p>}
      {error && <div className="alert alert-danger" data-testid="pedidos-error">{error}</div>}
      {!cargando && !error && <TablaPedidos pedidos={pedidos} mostrarCliente />}
    </div>
  );
}
