import React, { useCallback, useEffect, useState } from "react";
import { BrowserRouter as Router, Routes, Route, useNavigate } from "react-router-dom";
import Navbar from "./components/Navbar";
import Footer from "./components/Footer";
import RutaProtegida from "./components/RutaProtegida";
import Home from "./pages/Home";
import Productos from "./pages/Productos";
import DetalleProducto from "./pages/DetalleProducto";
import Carrito from "./pages/Carrito";
import Registro from "./pages/Registro";
import Login from "./pages/Login";
import Nosotros from "./pages/Nosotros";
import Blogs from "./pages/Blogs";
import DetalleBlog from "./pages/DetalleBlog";
import Contacto from "./pages/Contacto";
import AdminProductos from "./pages/AdminProductos";
import AdminUsuarios from "./pages/AdminUsuarios";
import MisPedidos from "./pages/MisPedidos";
import AdminPedidos from "./pages/AdminPedidos";
import useLocalStorage from "./hooks/useLocalStorage";
import { EVENTO_SESION_EXPIRADA, leerSesionGuardada } from "./services/apiClient";
import * as authService from "./services/authService";
import * as productoService from "./services/productoService";
import * as usuarioService from "./services/usuarioService";
import * as pedidoService from "./services/pedidoService";

// Roles del sistema
const ROLES_PERSONAL = ["administrador", "vendedor"];
const ROLES_TODOS = ["administrador", "vendedor", "cliente"];

const falla = (error) => ({ ok: false, error: error.message, errores: error.errores || {} });

function RegistroRoute({ onRegistrarUsuario }) {
  const navigate = useNavigate();
  return (
    <Registro
      onRegistrarUsuario={onRegistrarUsuario}
      onExito={() => navigate("/login", { state: { registroExitoso: true } })}
    />
  );
}

export default function App() {
  // El catálogo, los usuarios y los pedidos viven en el backend. Solo el carrito se guarda en el navegador.
  const [productos, setProductos] = useState([]);
  const [cargandoCatalogo, setCargandoCatalogo] = useState(true);
  const [errorCatalogo, setErrorCatalogo] = useState("");
  const [carrito, setCarrito] = useLocalStorage("carrito_tienda67", []);
  const [usuarios, setUsuarios] = useState([]);

  // Sesión: se restaura de forma síncrona desde sessionStorage, así una recarga (F5) no te saca de la sesión
  // ni te redirige a /login antes de tiempo. Luego se valida contra el servidor (efecto de más abajo).
  const [sesion, setSesion] = useState(() => {
    const guardada = leerSesionGuardada();
    return guardada ? authService.aSesionUI(guardada.usuario) : null;
  });

  // ---------- Catálogo ----------
  const cargarProductos = useCallback(async () => {
    try {
      setProductos(await productoService.listarProductos());
      setErrorCatalogo("");
    } catch (error) {
      setErrorCatalogo(error.message);
    } finally {
      setCargandoCatalogo(false);
    }
  }, []);

  useEffect(() => {
    cargarProductos();
  }, [cargarProductos]);

  // ---------- Sesión ----------
  useEffect(() => {
    if (!leerSesionGuardada()) return undefined;
    let activo = true;
    authService
      .validarSesion()
      .then((usuario) => activo && setSesion(usuario))
      .catch((error) => {
        // 401 = token inválido y no se pudo renovar (apiClient ya limpió el storage). Otros errores
        // (p. ej. servidor caído) no cierran la sesión.
        if (activo && error.status === 401) setSesion(null);
      });
    return () => {
      activo = false;
    };
  }, []);

  useEffect(() => {
    const alExpirar = () => {
      setSesion(null);
      setUsuarios([]);
    };
    window.addEventListener(EVENTO_SESION_EXPIRADA, alExpirar);
    return () => window.removeEventListener(EVENTO_SESION_EXPIRADA, alExpirar);
  }, []);

  const iniciarSesion = async (correo, password) => {
    try {
      const usuario = await authService.iniciarSesion(correo, password);
      setSesion(usuario);
      return { ok: true, usuario };
    } catch (error) {
      return falla(error);
    }
  };

  const cerrarSesion = () => {
    authService.cerrarSesion();
    setSesion(null);
    setUsuarios([]);
  };

  const registrarUsuario = async (datos) => {
    try {
      await authService.registrar(datos);
      return { ok: true };
    } catch (error) {
      return falla(error);
    }
  };

  // ---------- Carrito ----------
  const agregarAlCarrito = (producto) => {
    setCarrito((prev) => {
      const existe = prev.find((item) => item.id === producto.id);
      if (existe) {
        return prev.map((item) =>
          item.id === producto.id ? { ...item, cantidad: item.cantidad + 1 } : item
        );
      }
      return [...prev, { ...producto, cantidad: 1 }];
    });
  };

  const eliminarDelCarrito = (id) => setCarrito((prev) => prev.filter((item) => item.id !== id));

  const cambiarCantidad = (id, delta) => {
    setCarrito((prev) =>
      prev
        .map((item) => (item.id === id ? { ...item, cantidad: item.cantidad + delta } : item))
        .filter((item) => item.cantidad > 0)
    );
  };

  const vaciarCarrito = () => setCarrito([]);

  const pagarCarrito = async ({ nombre, direccion }) => {
    try {
      const pedido = await pedidoService.crearPedido({ nombre, direccion, carrito });
      setCarrito([]);
      cargarProductos(); // el stock cambió en el servidor
      return { ok: true, pedido };
    } catch (error) {
      return falla(error);
    }
  };

  // ---------- Administración de productos (vendedor / administrador) ----------
  const cuerpoProducto = ({ nombre, categoria, precio, stock, imagen, descripcion }) => ({
    nombre, categoria, precio, stock, imagen, descripcion
  });

  const agregarProductoCatalogo = async (nuevo) => {
    try {
      const creado = await productoService.crearProducto(cuerpoProducto(nuevo));
      setProductos((prev) => [...prev, creado]);
      return { ok: true };
    } catch (error) {
      return falla(error);
    }
  };

  const editarProductoCatalogo = async (editado) => {
    try {
      const actualizado = await productoService.actualizarProducto(editado.id, cuerpoProducto(editado));
      setProductos((prev) => prev.map((p) => (p.id === actualizado.id ? actualizado : p)));
      return { ok: true };
    } catch (error) {
      return falla(error);
    }
  };

  const eliminarProductoCatalogo = async (id) => {
    try {
      await productoService.eliminarProducto(id);
      setProductos((prev) => prev.filter((p) => p.id !== id));
      return { ok: true };
    } catch (error) {
      return falla(error);
    }
  };

  // ---------- Administración de usuarios (solo administrador) ----------
  const esAdministrador = sesion?.rol === "administrador";

  useEffect(() => {
    if (!esAdministrador) return;
    usuarioService.listarUsuarios().then(setUsuarios).catch(() => setUsuarios([]));
  }, [esAdministrador]);

  // idEdicion != null => edición.
  const guardarUsuarioAdmin = async (datos, idEdicion) => {
    try {
      if (idEdicion) {
        const original = usuarios.find((u) => u.id === idEdicion);
        const actualizado = await usuarioService.actualizarUsuario(idEdicion, datos);
        setUsuarios((prev) => prev.map((u) => (u.id === idEdicion ? actualizado : u)));
        if (sesion && original && sesion.correo === original.correo) {
          setSesion(authService.aSesionUI(actualizado));
        }
        return { ok: true };
      }
      const creado = await usuarioService.crearUsuario(datos);
      setUsuarios((prev) => [...prev, creado]);
      return { ok: true };
    } catch (error) {
      return falla(error);
    }
  };

  const eliminarUsuario = async (id) => {
    try {
      await usuarioService.eliminarUsuario(id);
      setUsuarios((prev) => prev.filter((u) => u.id !== id));
      return { ok: true };
    } catch (error) {
      return falla(error);
    }
  };

  const totalItems = carrito.reduce((acc, item) => acc + item.cantidad, 0);
  const puedeAdministrar = !!sesion && ROLES_PERSONAL.includes(sesion.rol);

  const Cargando = (
    <div className="container py-5 text-center" data-testid="cargando-catalogo">
      <div className="spinner-border" role="status" aria-hidden="true" />
      <p className="mt-3 text-muted">Cargando catálogo...</p>
    </div>
  );

  return (
    <Router>
      <Navbar totalItems={totalItems} sesion={sesion} onCerrarSesion={cerrarSesion} />
      <main className="flex-grow-1">
        {errorCatalogo && (
          <div className="container pt-3">
            <div className="alert alert-danger d-flex justify-content-between align-items-center" data-testid="error-catalogo">
              <span>{errorCatalogo}</span>
              <button className="btn btn-sm btn-outline-danger" onClick={cargarProductos}>Reintentar</button>
            </div>
          </div>
        )}
        <Routes>
          <Route path="/" element={<Home productos={productos} onAgregarAlCarrito={agregarAlCarrito} />} />
          <Route path="/productos" element={<Productos productos={productos} onAgregarAlCarrito={agregarAlCarrito} />} />
          <Route
            path="/productos/:id"
            element={
              cargandoCatalogo
                ? Cargando
                : <DetalleProducto productos={productos} onAgregarAlCarrito={agregarAlCarrito} />
            }
          />
          <Route
            path="/carrito"
            element={
              <Carrito
                carrito={carrito}
                sesion={sesion}
                onEliminar={eliminarDelCarrito}
                onVaciar={vaciarCarrito}
                onCambiarCantidad={cambiarCantidad}
                onPagar={pagarCarrito}
              />
            }
          />
          <Route path="/registro" element={<RegistroRoute onRegistrarUsuario={registrarUsuario} />} />
          <Route path="/login" element={<Login onLogin={iniciarSesion} />} />
          <Route path="/nosotros" element={<Nosotros />} />
          <Route path="/blogs" element={<Blogs />} />
          <Route path="/blogs/:id" element={<DetalleBlog />} />
          <Route path="/contacto" element={<Contacto />} />

          {/* Cualquier usuario con sesión */}
          <Route
            path="/mis-pedidos"
            element={
              <RutaProtegida sesion={sesion} rolesPermitidos={ROLES_TODOS}>
                <MisPedidos />
              </RutaProtegida>
            }
          />

          {/* Vendedor y administrador */}
          <Route
            path="/admin"
            element={
              <RutaProtegida sesion={sesion} rolesPermitidos={ROLES_PERSONAL}>
                <AdminProductos
                  productos={productos}
                  rol={sesion?.rol}
                  onAgregarProducto={agregarProductoCatalogo}
                  onEliminarProducto={eliminarProductoCatalogo}
                  onEditarProducto={editarProductoCatalogo}
                />
              </RutaProtegida>
            }
          />
          <Route
            path="/admin/pedidos"
            element={
              <RutaProtegida sesion={sesion} rolesPermitidos={ROLES_PERSONAL} redirigirA="/">
                <AdminPedidos rol={sesion?.rol} />
              </RutaProtegida>
            }
          />

          {/* Solo administrador */}
          <Route
            path="/admin/usuarios"
            element={
              <RutaProtegida sesion={sesion} rolesPermitidos={["administrador"]} redirigirA="/admin">
                <AdminUsuarios
                  usuarios={usuarios}
                  correoSesion={sesion?.correo}
                  onGuardarUsuario={guardarUsuarioAdmin}
                  onEliminarUsuario={eliminarUsuario}
                />
              </RutaProtegida>
            }
          />
        </Routes>
      </main>
      <Footer nombreTienda="Tienda67" anio={2026} puedeAdministrar={puedeAdministrar} />
    </Router>
  );
}
