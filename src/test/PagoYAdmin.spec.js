import React from "react";
import { esperar } from "./esperar";
import { render, fireEvent } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import Carrito from "../pages/Carrito";
import AdminProductos from "../pages/AdminProductos";
import AdminUsuarios from "../pages/AdminUsuarios";
import Contacto from "../pages/Contacto";
import Blogs from "../pages/Blogs";
import DetalleBlog from "../pages/DetalleBlog";
import DetalleProducto from "../pages/DetalleProducto";

const carritoMock = [{ id: 1, nombre: "Audífonos", categoria: "Tecnología", precio: 10000, cantidad: 2 }];
const productosMock = [
  { id: 1, nombre: "Audífonos", categoria: "Tecnología", precio: 19990, stock: 5, imagen: "/images/audifonos.jpg", descripcion: "d" }
];
const cambiar = (u, id, valor) => fireEvent.change(u.getByTestId(id), { target: { value: valor } });

describe("Checkout del carrito", () => {
  const sesionMock = { correo: "ana@gmail.com", nombre: "Ana", rol: "cliente" };
  const renderCarrito = (onPagar = () => ({ ok: true }), sesion = sesionMock) =>
    render(<MemoryRouter><Carrito carrito={carritoMock} sesion={sesion} onEliminar={() => {}} onVaciar={() => {}} onCambiarCantidad={() => {}} onPagar={onPagar} /></MemoryRouter>);

  it("muestra errores por campo al pagar con el formulario vacío y no llama a onPagar", () => {
    const onPagar = jasmine.createSpy("pagar");
    const u = renderCarrito(onPagar);
    fireEvent.click(u.getByTestId("btn-pagar"));
    expect(u.getByTestId("error-pago-tarjeta")).not.toBeNull();
    expect(u.getByTestId("error-pago-cvv")).not.toBeNull();
    expect(onPagar).not.toHaveBeenCalled();
  });

  it("aplica formato automático a la tarjeta y al vencimiento", () => {
    const u = renderCarrito();
    cambiar(u, "pago-tarjeta", "1234567812345678");
    cambiar(u, "pago-vencimiento", "1230");
    expect(u.getByTestId("pago-tarjeta").value).toBe("1234 5678 1234 5678");
    expect(u.getByTestId("pago-vencimiento").value).toBe("12/30");
  });

  it("rechaza una tarjeta vencida", () => {
    const u = renderCarrito();
    cambiar(u, "pago-nombre", "Ana Pérez");
    cambiar(u, "pago-run", "19011022K");
    cambiar(u, "pago-direccion", "Av. Providencia 123");
    cambiar(u, "pago-tarjeta", "1234567812345678");
    cambiar(u, "pago-vencimiento", "0120");
    cambiar(u, "pago-cvv", "123");
    fireEvent.click(u.getByTestId("btn-pagar"));
    expect(u.getByTestId("error-pago-vencimiento").textContent).toContain("vencida");
  });

  it("sin sesión deshabilita el pago e invita a iniciar sesión", () => {
    const u = renderCarrito(undefined, null);
    expect(u.getByTestId("pago-requiere-sesion")).not.toBeNull();
    expect(u.getByTestId("btn-pagar").disabled).toBeTrue();
  });

  it("muestra el error del servidor (p. ej. stock insuficiente) y no confirma la compra", async () => {
    const onPagar = jasmine.createSpy("pagar").and.resolveTo({ ok: false, error: "Stock insuficiente para \"Audífonos\". Disponible: 1." });
    const u = renderCarrito(onPagar);
    cambiar(u, "pago-nombre", "Ana Pérez");
    cambiar(u, "pago-run", "19011022K");
    cambiar(u, "pago-direccion", "Av. Providencia 123");
    cambiar(u, "pago-tarjeta", "1234567812345678");
    cambiar(u, "pago-vencimiento", "1235");
    cambiar(u, "pago-cvv", "123");
    fireEvent.click(u.getByTestId("btn-pagar"));
    await esperar(() => u.getByTestId("pago-error").textContent.includes("Stock insuficiente"));
    expect(u.queryByTestId("pago-exitoso")).toBeNull();
  });

  it("con datos válidos llama a onPagar (sin datos de tarjeta) y muestra la confirmación", async () => {
    const onPagar = jasmine.createSpy("pagar").and.resolveTo({ ok: true, pedido: { id: 7, total: 20000 } });
    const u = renderCarrito(onPagar);
    cambiar(u, "pago-nombre", "Ana Pérez");
    cambiar(u, "pago-run", "19011022K");
    cambiar(u, "pago-direccion", "Av. Providencia 123");
    cambiar(u, "pago-tarjeta", "1234567812345678");
    cambiar(u, "pago-vencimiento", "1235");
    cambiar(u, "pago-cvv", "123");
    fireEvent.click(u.getByTestId("btn-pagar"));
    await esperar(() => u.getByTestId("pago-exitoso").textContent.includes("Ana Pérez"));
    expect(onPagar).toHaveBeenCalledTimes(1);
    const enviado = onPagar.calls.mostRecent().args[0];
    expect(enviado.total).toBe(20000);
    expect(enviado.tarjeta).toBeUndefined();
    expect(enviado.cvv).toBeUndefined();
    expect(u.getByTestId("pago-exitoso").textContent).toContain("N° 7");
  });
});

describe("Paneles de administración", () => {
  beforeEach(() => spyOn(window, "confirm").and.returnValue(true));

  it("editar un producto carga el formulario y envía el producto modificado", async () => {
    const onEditar = jasmine.createSpy("editar").and.resolveTo({ ok: true });
    const u = render(<MemoryRouter><AdminProductos productos={productosMock} onEditarProducto={onEditar} /></MemoryRouter>);
    fireEvent.click(u.getByTestId("btn-editar-1"));
    expect(u.getByTestId("admin-form-titulo").textContent).toContain("Modificar");
    cambiar(u, "admin-nombre", "Audífonos Gamer");
    fireEvent.click(u.getByTestId("admin-guardar"));
    await esperar(() => onEditar.calls.count() === 1);
    expect(onEditar.calls.mostRecent().args[0].id).toBe(1);
    expect(onEditar.calls.mostRecent().args[0].nombre).toBe("Audífonos Gamer");
  });

  it("el administrador puede eliminar: pide confirmación y llama al callback", async () => {
    const onEliminar = jasmine.createSpy("eliminar").and.resolveTo({ ok: true });
    const u = render(<MemoryRouter><AdminProductos rol="administrador" productos={productosMock} onEliminarProducto={onEliminar} /></MemoryRouter>);
    fireEvent.click(u.getByTestId("btn-eliminar-1"));
    expect(window.confirm).toHaveBeenCalled();
    await esperar(() => onEliminar.calls.allArgs().some((a) => a[0] === 1));
  });

  it("el vendedor puede editar pero NO ve el botón Eliminar (acción restringida)", () => {
    const u = render(<MemoryRouter><AdminProductos rol="vendedor" productos={productosMock} /></MemoryRouter>);
    expect(u.getByTestId("btn-editar-1")).not.toBeNull();
    expect(u.queryByTestId("btn-eliminar-1")).toBeNull();
  });

  it("muestra el error del servidor al guardar un producto", async () => {
    const onAgregar = jasmine.createSpy("agregar").and.resolveTo({ ok: false, error: "No tienes permisos para realizar esta acción." });
    const u = render(<MemoryRouter><AdminProductos productos={[]} onAgregarProducto={onAgregar} /></MemoryRouter>);
    cambiar(u, "admin-nombre", "Mouse Gamer");
    cambiar(u, "admin-precio", "15990");
    fireEvent.click(u.getByTestId("admin-guardar"));
    await esperar(() => u.getByTestId("admin-error").textContent.includes("permisos"));
  });

  it("AdminUsuarios crea un usuario con el rol elegido", async () => {
    const onGuardar = jasmine.createSpy("guardar").and.resolveTo({ ok: true });
    const u = render(<MemoryRouter><AdminUsuarios usuarios={[]} onGuardarUsuario={onGuardar} /></MemoryRouter>);
    cambiar(u, "usu-run", "19011022K");
    cambiar(u, "usu-nombre", "Pedro Soto");
    cambiar(u, "usu-correo", "pedro@duoc.cl");
    cambiar(u, "usu-password", "abcd");
    cambiar(u, "usu-rol", "vendedor");
    fireEvent.click(u.getByTestId("usu-guardar"));
    await esperar(() => u.getByTestId("usuarios-mensaje").textContent.includes("creado"));
    expect(onGuardar.calls.mostRecent().args[0].rol).toBe("vendedor");
    expect(onGuardar.calls.mostRecent().args[1]).toBeNull();
  });

  it("AdminUsuarios al editar no exige contraseña y no la envía si queda vacía", async () => {
    const onGuardar = jasmine.createSpy("guardar").and.resolveTo({ ok: true });
    const usuarios = [{ id: 5, run: "19011022K", nombre: "Pedro Soto", correo: "pedro@duoc.cl", rol: "cliente" }];
    const u = render(<MemoryRouter><AdminUsuarios usuarios={usuarios} onGuardarUsuario={onGuardar} /></MemoryRouter>);
    fireEvent.click(u.getByTestId("usu-editar-pedro@duoc.cl"));
    cambiar(u, "usu-rol", "vendedor");
    fireEvent.click(u.getByTestId("usu-guardar"));
    await esperar(() => onGuardar.calls.count() === 1);
    const [datos, id] = onGuardar.calls.mostRecent().args;
    expect(id).toBe(5);
    expect(datos.rol).toBe("vendedor");
    expect(datos.password).toBeUndefined();
  });

  it("AdminUsuarios no permite eliminar la cuenta con la sesión activa", () => {
    const onEliminar = jasmine.createSpy("eliminar");
    const usuarios = [{ id: 1, run: "19011022K", nombre: "Ana", correo: "ana@duoc.cl", rol: "administrador" }];
    const u = render(
      <MemoryRouter>
        <AdminUsuarios usuarios={usuarios} correoSesion="ana@duoc.cl" onEliminarUsuario={onEliminar} />
      </MemoryRouter>
    );
    fireEvent.click(u.getByTestId("usu-eliminar-ana@duoc.cl"));
    expect(onEliminar).not.toHaveBeenCalled();
    expect(u.getByTestId("usuarios-mensaje").textContent).toContain("propia cuenta");
  });
});

describe("Páginas informativas", () => {
  it("Contacto valida campos y confirma el envío", () => {
    const onEnviar = jasmine.createSpy("enviar");
    const u = render(<Contacto onEnviar={onEnviar} />);
    fireEvent.click(u.getByTestId("contacto-enviar"));
    expect(u.getByTestId("error-contacto-nombre")).not.toBeNull();
    cambiar(u, "contacto-nombre", "Ana Pérez");
    cambiar(u, "contacto-correo", "ana@gmail.com");
    cambiar(u, "contacto-asunto", "Consulta");
    cambiar(u, "contacto-mensaje", "Hola, quisiera más información.");
    fireEvent.click(u.getByTestId("contacto-enviar"));
    expect(onEnviar).toHaveBeenCalledTimes(1);
    expect(u.getByTestId("contacto-exito")).not.toBeNull();
  });

  it("Blogs lista los artículos y DetalleBlog muestra el elegido por la URL", () => {
    const lista = render(<MemoryRouter><Blogs /></MemoryRouter>);
    expect(lista.getByTestId("blog-leer-1")).not.toBeNull();
    expect(lista.getByTestId("blog-leer-2")).not.toBeNull();
    lista.unmount();
    const det = render(
      <MemoryRouter initialEntries={["/blogs/2"]}>
        <Routes><Route path="/blogs/:id" element={<DetalleBlog />} /></Routes>
      </MemoryRouter>
    );
    expect(det.getByTestId("blog-titulo").textContent).toContain("Audio");
  });

  it("DetalleProducto muestra el producto de la URL y agrega al carrito", () => {
    const onAgregar = jasmine.createSpy("agregar");
    const u = render(
      <MemoryRouter initialEntries={["/productos/1"]}>
        <Routes>
          <Route path="/productos/:id" element={<DetalleProducto productos={productosMock} onAgregarAlCarrito={onAgregar} />} />
        </Routes>
      </MemoryRouter>
    );
    expect(u.getByTestId("detalle-precio").textContent).toContain("19.990");
    fireEvent.click(u.getByTestId("detalle-agregar"));
    expect(onAgregar).toHaveBeenCalledWith(productosMock[0]);
  });

  it("DetalleProducto muestra aviso si el producto no existe", () => {
    const u = render(
      <MemoryRouter initialEntries={["/productos/999"]}>
        <Routes><Route path="/productos/:id" element={<DetalleProducto productos={productosMock} />} /></Routes>
      </MemoryRouter>
    );
    expect(u.getByTestId("producto-no-encontrado")).not.toBeNull();
  });
});
