import type { TutorialStep } from "./GameTutorial";

// Clips are recorded from the real games with scripts/tutorial-clips.mjs.

export const PITWALL_TUTORIAL: TutorialStep[] = [
  {
    clip: "pitwall-setup",
    es: ["Elegí piloto y carrera", "Piloto, Gran Premio, cantidad de vueltas y qué tan buenos son los otros muros."],
    en: ["Pick a driver and a race", "Driver, Grand Prix, number of laps and how good the other pit walls are."]
  },
  {
    clip: "pitwall-estrategia",
    es: ["La estrategia", "Antes de largar ves el plan de paradas y cómo rinde cada compuesto. En Pro el plan y la nafta los armás vos."],
    en: ["The strategy", "Before the start you see the stop plan and how each compound performs. In Pro you set the plan and the fuel."]
  },
  {
    clip: "pitwall-ritmo",
    es: ["El ritmo", "Push gana tiempo pero gasta gomas y nafta; lift & coast ahorra. Los tiempos y las temperaturas te dicen cómo va."],
    en: ["The pace", "Push gains time but burns tyres and fuel; lift & coast saves them. Lap times and temperatures tell you how it's going."]
  },
  {
    clip: "pitwall-radio",
    es: ["La radio", "Preguntale al piloto por las gomas o el auto, y a estrategia dónde salís si parás."],
    en: ["The radio", "Ask the driver about the tyres or the car, and strategy where you'd rejoin if you stop."]
  },
  {
    clip: "pitwall-box",
    es: ["Box, box", "Elegí el compuesto y llamalo antes del final de la vuelta. En la parada te dicen el desgaste de cada goma."],
    en: ["Box, box", "Pick the compound and call it before the end of the lap. At the stop the crew reports each tyre's wear."]
  }
];

export const ESCUDERIA_TUTORIAL: TutorialStep[] = [
  {
    clip: "escuderia-equipo",
    es: ["Tu escudería", "Nombre y colores. Arrancás con un kart, un garage alquilado y US$ 25.000."],
    en: ["Your team", "Name and colours. You start with a kart, a rented garage and US$ 25,000."]
  },
  {
    clip: "escuderia-pilotos",
    es: ["Pilotos e ingenieros", "Al principio conviene un piloto que pone plata: sostiene la caja mientras el auto mejora."],
    en: ["Drivers and engineers", "Early on, a driver who brings money keeps the books afloat while the car improves."]
  },
  {
    clip: "escuderia-fecha",
    es: ["Cada fecha", "Ajustás el auto, probás con tandas y leés lo que dice el piloto. Después clasificás y corrés la carrera desde el muro, en circuitos reales (en karting y F4, sin paradas), o la simulás."],
    en: ["Each round", "Adjust the car, try it in practice runs and read what the driver says. Then qualify and run the race from the pit wall on real circuits (no stops in karting and F4), or simulate it."]
  },
  {
    clip: "escuderia-taller",
    es: ["El taller", "Tocá un lugar vacío para comprar equipos: cada uno sube el techo de un área del auto. Abajo, el árbol de desarrollo da mejoras puntuales que piden esas máquinas."],
    en: ["The workshop", "Tap an empty spot to buy equipment: each one raises the ceiling of an area of the car. Below, the development tree gives specific upgrades that need those machines."]
  },
  {
    clip: "escuderia-auto",
    es: ["El auto", "Elegí qué se desarrolla entre fechas y, con un ingeniero de diseño, armá el motor. Arrastrá el auto para verlo de todos lados."],
    en: ["The car", "Choose what gets developed between rounds and, with a design engineer, build the engine. Drag the car to see it from every side."]
  },
  {
    clip: "escuderia-sponsors",
    es: ["Sponsors", "Aceptá la oferta o negociá: más fijo y menos bono, o al revés. Si pedís de más, se van."],
    en: ["Sponsors", "Take the offer or negotiate: more fixed and less bonus, or the other way round. Ask too much and they walk."]
  }
];
