import React, { useState } from "react";
import AdminNav from "../components/AdminNav";
import { formatearRun, validarCorreo, validarPassword, validarRun } from "../utils/validaciones";

const BADGES = { administrador: "bg-danger", vendedor: "bg-warning text-dark", cliente: "bg-secondary" };

export default function AdminUsuarios({
  usuarios = [],
  correoSesion,
  onGuardarUsuario,
  onEliminarUsuario
}) {
  const [run, setRun] = useState("");
  const [nombre, setNombre] = useState("");
  const [correo, setCorreo] = useState("");
  const [password, setPassword] = useState("");
  const [rol, setRol] = useState("cliente");
  const [idEdicion, setIdEdicion] = useState(null);
  const [errores, setErrores] = useState({});
  const [mensaje, setMensaje] = useState("");

  const limpiar = () => {
    setRun(""); setNombre(""); setCorreo(""); setPassword(""); setRol("cliente");
    setIdEdicion(null); setErrores({});
  };

  const handleEditar = (u) => {
    setIdEdicion(u.id);
    setRun(u.run || "");
    setNombre(u.nombre);
    setCorreo(u.correo);
    setPassword(""); // el servidor nunca devuelve contraseñas; vacío = conservar la actual
    setRol(u.rol);
    setErrores({});
    setMensaje("");
  };

  const handleEliminar = async (u) => {
    if (u.correo === correoSesion) {
      setMensaje("No puedes eliminar tu propia cuenta mientras estás en sesión.");
      return;
    }
    if (window.confirm("¿Estás seguro de eliminar este usuario?")) {
      const r = onEliminarUsuario ? await onEliminarUsuario(u.id) : { ok: true };
      if (r && r.ok === false) {
        setMensaje(r.error);
        return;
      }
      if (idEdicion === u.id) limpiar();
      setMensaje("");
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setMensaje("");
    const nuevos = {};
    if (!validarRun(run)) nuevos.run = "RUN inválido (7 a 9 caracteres, sin puntos ni guion).";
    if (nombre.trim().length < 3) nuevos.nombre = "El nombre debe tener al menos 3 caracteres.";
    if (!validarCorreo(correo)) nuevos.correo = "Correo inválido (@duoc.cl, @profesor.duoc.cl o @gmail.com).";
    // Al crear la contraseña es obligatoria; al editar solo se valida si se escribió una nueva.
    if ((idEdicion === null || password !== "") && !validarPassword(password)) {
      nuevos.password = "La contraseña debe tener entre 4 y 10 caracteres.";
    }
    if (Object.keys(nuevos).length) {
      setErrores(nuevos);
      return;
    }
    const datos = { run: run.trim().toUpperCase(), nombre: nombre.trim(), correo: correo.trim(), rol };
    if (password !== "") datos.password = password;
    const resultado = onGuardarUsuario ? await onGuardarUsuario(datos, idEdicion) : { ok: true };
    if (resultado && resultado.ok === false) {
      setErrores(
        resultado.errores && Object.keys(resultado.errores).length > 0
          ? resultado.errores
          : { correo: resultado.error }
      );
      return;
    }
    setMensaje(idEdicion !== null ? "Usuario modificado correctamente." : "Nuevo usuario creado correctamente.");
    limpiar();
  };

  const cls = (c) => `form-control ${errores[c] ? "is-invalid" : ""}`;
  const err = (c) => errores[c] && <div className="invalid-feedback d-block">{errores[c]}</div>;

  return (
    <div className="container py-4">
      <h2 className="mb-3 fw-bold">Panel de Administración - Gestión de Usuarios</h2>
      <AdminNav rol="administrador" />

      <div className="row g-4">
        <div className="col-12 col-lg-5">
          <div className="card shadow-sm p-4">
            <h4 className="mb-3" data-testid="usuario-form-titulo">
              {idEdicion !== null ? "Modificar Usuario" : "Agregar Nuevo Usuario"}
            </h4>
            {mensaje && <div className="alert alert-info py-2" data-testid="usuarios-mensaje">{mensaje}</div>}
            <form onSubmit={handleSubmit} noValidate>
              <div className="row g-2 mb-3">
                <div className="col-6">
                  <label className="form-label">RUN</label>
                  <input className={cls("run")} data-testid="usu-run" maxLength={9} value={run}
                    onChange={(e) => setRun(formatearRun(e.target.value))} />
                  {err("run")}
                </div>
                <div className="col-6">
                  <label className="form-label">Rol del sistema</label>
                  <select className="form-select" data-testid="usu-rol" value={rol}
                    onChange={(e) => setRol(e.target.value)}>
                    <option value="cliente">Cliente</option>
                    <option value="vendedor">Vendedor</option>
                    <option value="administrador">Administrador</option>
                  </select>
                </div>
              </div>
              <div className="mb-3">
                <label className="form-label">Nombre completo</label>
                <input className={cls("nombre")} data-testid="usu-nombre" value={nombre}
                  onChange={(e) => setNombre(e.target.value)} />
                {err("nombre")}
              </div>
              <div className="mb-3">
                <label className="form-label">Correo</label>
                <input type="email" className={cls("correo")} data-testid="usu-correo" value={correo}
                  disabled={idEdicion !== null} onChange={(e) => setCorreo(e.target.value)} />
                {err("correo")}
              </div>
              <div className="mb-3">
                <label className="form-label">Contraseña</label>
                <input type="password" className={cls("password")} data-testid="usu-password" value={password}
                  placeholder={idEdicion !== null ? "Dejar vacío para conservar la actual" : ""}
                  onChange={(e) => setPassword(e.target.value)} />
                {err("password")}
              </div>
              <button type="submit" className="btn btn-primary w-100" data-testid="usu-guardar">
                Guardar Usuario
              </button>
              {idEdicion !== null && (
                <button type="button" className="btn btn-outline-secondary w-100 mt-2" onClick={limpiar}>
                  Cancelar edición
                </button>
              )}
            </form>
          </div>
        </div>

        <div className="col-12 col-lg-7">
          <div className="card shadow-sm p-4">
            <h4 className="mb-3">Usuarios registrados ({usuarios.length})</h4>
            <div className="table-responsive">
              <table className="table table-hover align-middle">
                <thead className="table-dark">
                  <tr><th>RUN</th><th>Nombre</th><th>Correo</th><th>Rol</th><th>Acciones</th></tr>
                </thead>
                <tbody>
                  {usuarios.length === 0 && (
                    <tr><td colSpan="5" className="text-center">No hay usuarios registrados.</td></tr>
                  )}
                  {usuarios.map((u) => (
                    <tr key={u.id}>
                      <td>{u.run || "N/A"}</td>
                      <td>{u.nombre}</td>
                      <td>{u.correo}</td>
                      <td><span className={`badge ${BADGES[u.rol] || "bg-secondary"}`}>{u.rol.toUpperCase()}</span></td>
                      <td className="text-nowrap">
                        <button className="btn btn-outline-primary btn-sm me-1"
                          data-testid={`usu-editar-${u.correo}`} onClick={() => handleEditar(u)}>Editar</button>
                        <button className="btn btn-outline-danger btn-sm"
                          data-testid={`usu-eliminar-${u.correo}`} onClick={() => handleEliminar(u)}>Eliminar</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
