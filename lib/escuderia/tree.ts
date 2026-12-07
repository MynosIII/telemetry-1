/**
 * Escudería development tree, in the spirit of a racing game's R&D tree and a mechanic sim's unlocks:
 * every node is a concrete improvement, bought with money and unlocked by the one before it and by the
 * machine it needs in the workshop. The tree belongs to the class: a new category starts it from scratch.
 */

import type { Area } from "./data";

export type Branch = "motor" | "chasis" | "aero" | "fiab" | "pista" | "taller";

export type Perk = {
  /** Points over the regulations' ceiling for an area. */
  cap?: Partial<Record<Area, number>>;
  /** Share faster development between rounds. */
  dev?: number;
  /** Extra practice runs. */
  runs?: number;
  /** Less noise in what the driver says after a run. */
  read?: number;
  /** Share fewer retirements. */
  dnf?: number;
  /** Share cheaper repairs. */
  repair?: number;
  /** Extra places in the depósito. */
  storage?: number;
  /** Extra share of a part's price recovered when it's taken apart. */
  salvage?: number;
  /** Share slower wear of parts. */
  wear?: number;
};

export type TreeNode = {
  id: string;
  branch: Branch;
  step: 1 | 2 | 3;
  name: string;
  /** What it does, in plain words: shown on the node. */
  blurb: string;
  /** Cost in units of the class's build cost per round. */
  cost: number;
  needs?: string;
  /** Workshop machine and level it needs. */
  machine?: [string, number];
  /** A design engineer must be on the staff. */
  designer?: boolean;
  perk: Perk;
};

export const BRANCH_LABEL: Record<Branch, string> = {
  motor: "Motor", chasis: "Chasis", aero: "Aerodinámica", fiab: "Fiabilidad", pista: "Pista y fábrica", taller: "Taller y depósito"
};

export const TREE: TreeNode[] = [
  { id: "m1", branch: "motor", step: 1, name: "Mapa de encendido", blurb: "+2 al techo del motor.", cost: 4, machine: ["dino", 1], perk: { cap: { motor: 2 } } },
  { id: "m2", branch: "motor", step: 2, name: "Admisión pulida", blurb: "+3 al techo del motor.", cost: 9, needs: "m1", machine: ["dino", 2], perk: { cap: { motor: 3 } } },
  { id: "m3", branch: "motor", step: 3, name: "Escape sintonizado", blurb: "+3 al techo del motor y menos roturas (−5 %).", cost: 18, needs: "m2", machine: ["dino", 4], designer: true, perk: { cap: { motor: 3 }, dnf: 0.05 } },

  { id: "c1", branch: "chasis", step: 1, name: "Geometría de suspensión", blurb: "+2 al techo del chasis.", cost: 4, machine: ["banco", 1], perk: { cap: { chasis: 2 } } },
  { id: "c2", branch: "chasis", step: 2, name: "Rigidez torsional", blurb: "+3 al techo del chasis.", cost: 9, needs: "c1", machine: ["banco", 3], perk: { cap: { chasis: 3 } } },
  { id: "c3", branch: "chasis", step: 3, name: "Reparto de pesos", blurb: "+3 al techo del chasis y lectura de tandas más precisa.", cost: 18, needs: "c2", machine: ["mesa", 3], designer: true, perk: { cap: { chasis: 3 }, read: 0.15 } },

  { id: "a1", branch: "aero", step: 1, name: "Alerón de baja carga", blurb: "+2 al techo aerodinámico.", cost: 5, machine: ["compuestos", 1], perk: { cap: { aero: 2 } } },
  { id: "a2", branch: "aero", step: 2, name: "Piso con difusor", blurb: "+3 al techo aerodinámico.", cost: 11, needs: "a1", machine: ["compuestos", 3], perk: { cap: { aero: 3 } } },
  { id: "a3", branch: "aero", step: 3, name: "Paquete por circuito", blurb: "+4 al techo aerodinámico.", cost: 22, needs: "a2", machine: ["tunel", 1], designer: true, perk: { cap: { aero: 4 } } },

  { id: "f1", branch: "fiab", step: 1, name: "Control de calidad", blurb: "10 % menos abandonos.", cost: 3, machine: ["herramientas", 1], perk: { dnf: 0.1 } },
  { id: "f2", branch: "fiab", step: 2, name: "Piezas con vida útil", blurb: "+3 al techo de fiabilidad y 10 % menos abandonos.", cost: 8, needs: "f1", machine: ["herramientas", 3], perk: { cap: { fiab: 3 }, dnf: 0.1 } },
  { id: "f3", branch: "fiab", step: 3, name: "Telemetría de desgaste", blurb: "15 % menos abandonos.", cost: 16, needs: "f2", machine: ["fatiga", 1], perk: { dnf: 0.15 } },

  { id: "p1", branch: "pista", step: 1, name: "Planilla de tandas", blurb: "+1 tanda de prueba por fecha.", cost: 3, perk: { runs: 1 } },
  { id: "p2", branch: "pista", step: 2, name: "Lectura de neumáticos", blurb: "Lo que dice el piloto después de cada tanda es más preciso.", cost: 7, needs: "p1", machine: ["mesa", 1], perk: { read: 0.25 } },
  { id: "t1", branch: "taller", step: 1, name: "Banco de reparación", blurb: "Reparar piezas cuesta 30 % menos y el depósito suma 2 lugares.", cost: 2, machine: ["banco", 1], perk: { repair: 0.3, storage: 2 } },
  { id: "t2", branch: "taller", step: 2, name: "Recuperación de piezas", blurb: "Al desarmar una pieza recuperás el doble y se gastan 15 % más despacio.", cost: 5, needs: "t1", machine: ["herramientas", 2], perk: { salvage: 0.25, wear: 0.15 } },
  { id: "t3", branch: "taller", step: 3, name: "Reacondicionado propio", blurb: "Reparar cuesta otro 30 % menos, 3 lugares más en el depósito y las piezas duran 20 % más.", cost: 10, needs: "t2", machine: ["herramientas", 4], perk: { repair: 0.3, storage: 3, wear: 0.2 } },

  { id: "p3", branch: "pista", step: 3, name: "Oficina técnica", blurb: "El auto se desarrolla 20 % más rápido entre fechas.", cost: 15, needs: "p2", designer: true, perk: { dev: 0.2 } }
];

export function nodeById(id: string) {
  return TREE.find((node) => node.id === id);
}
