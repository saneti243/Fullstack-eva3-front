import { waitFor } from "@testing-library/react";

// En Jasmine, un expect() que falla dentro de waitFor() se registra como fallo aunque luego se cumpla.
// Este helper lanza una excepción mientras la condición no se cumple, y así waitFor() reintenta sin ensuciar el resultado.
export const esperar = (condicion, opciones) =>
  waitFor(() => {
    if (!condicion()) throw new Error("La condición aún no se cumple");
  }, opciones);
