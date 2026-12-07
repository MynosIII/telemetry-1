"use client";

import { TREE, buyNode, cat, money, treeBlock, treeCost, type Game } from "@/lib/escuderia/engine";
import { BRANCH_LABEL, type Branch } from "@/lib/escuderia/tree";
import { EQUIPMENT } from "@/lib/escuderia/data";
import type { Act } from "./Escuderia";

/** The development tree: one column per branch, three steps each, bought with money. */
export function DevTree({ game, act }: { game: Game; act: Act }) {
  const branches = (Object.keys(BRANCH_LABEL) as Branch[]).filter((b) => b !== "aero" || cat(game).weights.aero > 0);
  const owned = new Set(game.tree ?? []);
  return (
    <section className="es-panel es-tree">
      <header className="es-panel-head">
        <h2>Desarrollo</h2>
        <p>Mejoras puntuales para {cat(game).name}. Cada una pide la anterior y, muchas, una máquina del taller. Al subir de categoría el árbol vuelve a empezar.</p>
      </header>
      <div className="es-tree-grid" style={{ gridTemplateColumns: `repeat(${branches.length}, minmax(150px, 1fr))` }}>
        {branches.map((branch) => (
          <div key={branch} className="es-tree-col">
            <h3>{BRANCH_LABEL[branch]}</h3>
            {TREE.filter((node) => node.branch === branch).map((node) => {
              const has = owned.has(node.id);
              const block = has ? null : treeBlock(game, node.id);
              const machine = node.machine ? EQUIPMENT.find((e) => e.id === node.machine![0]) : null;
              const state = has ? "is-done" : block && block !== "No alcanza la plata" ? "is-locked" : "is-open";
              return (
                <div key={node.id} className={`es-node ${state}`}>
                  <strong>{node.name}</strong>
                  <p>{node.blurb}</p>
                  {!has && (machine || node.designer) ? (
                    <small>
                      {machine ? `${machine.name} ${node.machine![1]}` : ""}
                      {machine && node.designer ? " · " : ""}
                      {node.designer ? "ingeniero de diseño" : ""}
                    </small>
                  ) : null}
                  {has ? (
                    <span className="es-node-tag">Hecho</span>
                  ) : (
                    <button type="button" className={block ? "pw-button" : "pw-primary"} disabled={!!block} title={block ?? undefined}
                      onClick={() => act((g) => buyNode(g, node.id))}>
                      {money(treeCost(game, node.id))}
                    </button>
                  )}
                  {block && !has ? <em>{block}</em> : null}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </section>
  );
}
