import React, { useEffect, useState } from "react";
import TablaPedidos from "../components/TablaPedidos";
import { listarMisPedidos } from "../services/pedidoService";

export default function MisPedidos() {
  const [pedidos, setPedidos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let activo = true;
    listarMisPedidos()
      .then((datos) => activo && setPedidos(datos))
      .catch((e) => activo && setError(e.message))
      .finally(() => activo && setCargando(false));
    return () => {
      activo = false;
    };
  }, []);

  return (
    <div className="container py-4">
      <h2 className="mb-4">Mis pedidos</h2>
      {cargando && <p className="text-muted" data-testid="pedidos-cargando">Cargando pedidos...</p>}
      {error && <div className="alert alert-danger" data-testid="pedidos-error">{error}</div>}
      {!cargando && !error && <TablaPedidos pedidos={pedidos} />}
    </div>
  );
}
