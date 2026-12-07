"use client";

import { useState } from "react";
import {
  PRODUCTS, buyPart, cat, installBlock, installStored, installedParts, money, partBlock, partKind, partPrice, repairCost,
  repairInstalled, repairStored, salvageValue, sellStored, storageCap, wearFactor, type Game
} from "@/lib/escuderia/engine";
import { PHOTO_CREDITS, SLOTS, SLOT_LABEL, brandById, familyOf, photoOf, productById, type Brand, type PartKind, type Product, type Slot } from "@/lib/escuderia/shop";
import { AREA_LABEL, CATEGORIES, type Area } from "@/lib/escuderia/data";
import type { Act } from "./Escuderia";

/** Mercado Lento: a parody parts marketplace, plus the team's own shelf. */
export function ShopTab({ game, act }: { game: Game; act: Act }) {
  const [kind, setKind] = useState<PartKind>(partKind(game));
  const [slot, setSlot] = useState<Slot | "todo">("todo");
  const slots = SLOTS[familyOf(kind)];
  const shown = slot !== "todo" && !slots.includes(slot) ? "todo" : slot;
  const list = PRODUCTS.filter((p) => p.kind === kind && (shown === "todo" || p.slot === shown));
  const own = kind === partKind(game);
  return (
    <div className="es-shop-page">
      <header className="ml-bar">
        <MercadoLentoLogo />
        <div className="ml-search" role="group" aria-label="Categoría del auto">
          {CATEGORIES.map((c) => (
            <button key={c.id} type="button" aria-pressed={kind === c.id} onClick={() => setKind(c.id)}>{c.short}</button>
          ))}
        </div>
      </header>
      <div className="ml-own">
        <CarParts game={game} act={act} />
        <Depot game={game} act={act} />
      </div>
      <div className="ml-filters" role="group" aria-label="Tipo de pieza">
        <button type="button" aria-pressed={shown === "todo"} onClick={() => setSlot("todo")}>Todo</button>
        {slots.map((s) => <button key={s} type="button" aria-pressed={shown === s} onClick={() => setSlot(s)}>{SLOT_LABEL[s]}</button>)}
      </div>
      <p className="pw-muted ml-note">
        {own
          ? `Repuestos para tu auto de ${cat(game).name}. Lo que compres va puesto; la pieza que sacás va al depósito.`
          : "No es la categoría de tu auto: lo que compres queda guardado en el depósito hasta que lo uses o lo vendas."}{" "}
        Caja: {money(game.money)}.
      </p>
      <ul className="ml-grid">
        {list.map((product) => <ProductCard key={product.id} game={game} act={act} product={product} />)}
      </ul>
      <details className="ml-credits">
        <summary>Fotos de las piezas</summary>
        <p>Fotos ilustrativas de Wikimedia Commons, recortadas. Las marcas de Mercado Lento son parodias inventadas.</p>
        <ul>
          {Object.entries(PHOTO_CREDITS).map(([key, c]) => (
            <li key={key}><a href={c.url} target="_blank" rel="noreferrer">{c.file}</a> · {c.author} · {c.license}</li>
          ))}
        </ul>
      </details>
    </div>
  );
}

function Cond({ value }: { value: number }) {
  const tone = value >= 60 ? "is-ok" : value >= 35 ? "is-warn" : "is-bad";
  return (
    <span className={`ml-cond ${tone}`} title={`Estado ${value} %`}>
      <b><i style={{ width: `${value}%` }} /></b><small>{value} %</small>
    </span>
  );
}

function CarParts({ game, act }: { game: Game; act: Act }) {
  const parts = installedParts(game);
  return (
    <section className="es-panel">
      <header className="es-panel-head">
        <h2>En el auto</h2>
        <p>Cada carrera gasta las piezas. Por debajo del 60 % rinden menos y en cero se rompen.</p>
      </header>
      {parts.length === 0 ? <p className="pw-muted">Todavía no compraste nada: el auto lleva lo de fábrica.</p> : (
        <ul className="ml-rows">
          {parts.map(({ slot, product, cond }) => {
            const cost = repairCost(game, product!.id, cond);
            return (
              <li key={slot}>
                <img src={photoOf(product!)} alt="" />
                <div><strong>{product!.name}</strong><small>{SLOT_LABEL[slot]}{wearFactor(cond) < 1 ? ` · rinde al ${Math.round(wearFactor(cond) * 100)} %` : ""}</small></div>
                <Cond value={cond} />
                {cond < 100 && (
                  <button type="button" className="pw-button" disabled={game.money < cost} onClick={() => act((g) => repairInstalled(g, slot))}>Reparar · {money(cost)}</button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function Depot({ game, act }: { game: Game; act: Act }) {
  const items = game.storage ?? [];
  return (
    <section className="es-panel">
      <header className="es-panel-head">
        <h2>Depósito ({items.length} de {storageCap(game)})</h2>
        <p>Repuestos, piezas gastadas y lo que trajiste de otra categoría. Se amplía y se repara más barato con la rama Taller y depósito del árbol.</p>
      </header>
      {items.length === 0 ? <p className="pw-muted">Vacío.</p> : (
        <ul className="ml-rows">
          {items.map((item, i) => {
            const product = productById(item.id);
            if (!product) return null;
            const block = installBlock(game, item);
            const fix = repairCost(game, item.id, item.cond);
            return (
              <li key={`${item.id}-${i}`} className="has-actions">
                <img src={photoOf(product)} alt="" />
                <div><strong>{product.name}</strong><small>{SLOT_LABEL[product.slot]} · {CATEGORIES.find((c) => c.id === product.kind)?.short}</small></div>
                <Cond value={item.cond} />
                <span className="ml-actions">
                  {!block && <button type="button" className="pw-button" onClick={() => act((g) => installStored(g, i))}>Poner</button>}
                  {item.cond < 100 && <button type="button" className="pw-button" disabled={game.money < fix} onClick={() => act((g) => repairStored(g, i))}>Reparar · {money(fix)}</button>}
                  <button type="button" className="pw-link" onClick={() => act((g) => sellStored(g, i))}>Desarmar · +{money(salvageValue(game, item.id, item.cond))}</button>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function ProductCard({ game, act, product }: { game: Game; act: Act; product: Product }) {
  const brand = brandById(product.brand);
  const installed = game.parts?.[product.slot] === product.id && product.kind === partKind(game);
  const block = partBlock(game, product.id);
  const price = partPrice(game, product.id);
  return (
    <li className={`ml-card${installed ? " is-installed" : ""}`}>
      <div className="ml-photo">
        <img src={photoOf(product)} alt={SLOT_LABEL[product.slot]} loading="lazy" />
        <div className="ml-logo"><BrandLogo brand={brand} /></div>
      </div>
      <div className="ml-body">
        <h3>{product.name}</h3>
        <p className="ml-stars" aria-label={`${product.stars} de 5 estrellas`}>
          <span className="ml-starbox"><i style={{ width: `${(product.stars / 5) * 100}%` }} /></span>
          <small>{product.stars.toLocaleString("es-AR")} · {product.sold.toLocaleString("es-AR")} vendidos</small>
        </p>
        <p className="ml-price">{money(price)}</p>
        <p className="ml-terms">{product.used ? `Usado · estado ${product.cond} % · sin garantía` : "Nuevo · 12 cuotas sin interés"}{product.tag ? ` · ${product.tag}` : ""}</p>
        <ul className="ml-gives">
          {Object.entries(product.gives).map(([area, value]) => (
            <li key={area} className={value! < 0 ? "is-bad" : "is-good"}>{value! > 0 ? "+" : "−"}{Math.abs(value!).toLocaleString("es-AR")} {AREA_LABEL[area as Area].toLowerCase()}</li>
          ))}
        </ul>
        <p className="ml-motto">“{brand.motto}”</p>
        {installed && block === "Ya está puesto" ? (
          <span className="ml-installed">Puesto en el auto</span>
        ) : (
          <button type="button" className={block ? "pw-button" : "pw-primary"} disabled={!!block} onClick={() => act((g) => buyPart(g, product.id))}>
            {block ?? (product.kind === partKind(game) ? "Comprar ahora" : "Comprar y guardar")}
          </button>
        )}
      </div>
    </li>
  );
}

/** Our own parody wordmarks: colours and badge shapes that evoke the brand, no copied artwork. */
export function BrandLogo({ brand }: { brand: Brand }) {
  const { bg, fg, accent, shape, italic, caps } = brand.logo;
  const text = caps ? brand.name.toUpperCase() : brand.name;
  const W = 180;
  const H = 64;
  const size = Math.min(26, (caps ? 190 : 215) / Math.max(5, text.length));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={brand.name}>
      {shape === "slant" && <path d={`M14 6H${W - 4}L${W - 14} ${H - 6}H4Z`} fill={bg} />}
      {shape === "oval" && <ellipse cx={W / 2} cy={H / 2} rx={W / 2 - 4} ry={H / 2 - 5} fill={bg} />}
      {shape === "box" && <rect x={4} y={8} width={W - 8} height={H - 16} rx={4} fill={bg} />}
      {shape === "banner" && <path d={`M4 10H${W - 4}L${W - 16} ${H / 2}L${W - 4} ${H - 10}H4L16 ${H / 2}Z`} fill={bg} />}
      {shape === "shield" && <path d={`M10 8H${W - 10}V${H - 22}Q${W / 2} ${H + 2} 10 ${H - 22}Z`} fill={bg} />}
      {shape === "slant" && <path d={`M20 ${H - 14}H${W - 24}`} stroke={accent} strokeWidth={3} />}
      {shape === "oval" && <ellipse cx={W / 2} cy={H / 2} rx={W / 2 - 9} ry={H / 2 - 10} fill="none" stroke={accent} strokeWidth={2} />}
      {shape === "box" && <rect x={10} y={H - 15} width={W - 20} height={3} fill={accent} />}
      {shape === "shield" && <path d={`M20 14H${W - 20}`} stroke={accent} strokeWidth={2} />}
      <text x={W / 2} y={H / 2 + size * 0.36} textAnchor="middle" fill={fg} fontSize={size} fontWeight={800}
        fontStyle={italic ? "italic" : "normal"} fontFamily="Arial Black, Helvetica Neue, Arial, sans-serif" letterSpacing={caps ? 1 : 0}>
        {text}
      </text>
    </svg>
  );
}

/** The marketplace's own parody mark: a snail on a yellow badge. */
function MercadoLentoLogo() {
  return (
    <svg className="ml-mark" viewBox="0 0 220 48" role="img" aria-label="Mercado Lento">
      <ellipse cx={26} cy={24} rx={22} ry={18} fill="#ffffff" stroke="#2d3277" strokeWidth={2} />
      <circle cx={28} cy={24} r={9} fill="none" stroke="#2d3277" strokeWidth={3} />
      <path d="M28 24m-4 0a4 4 0 1 0 8 0" fill="none" stroke="#2d3277" strokeWidth={2.5} />
      <path d="M8 34Q26 40 44 32" stroke="#2d3277" strokeWidth={3} fill="none" strokeLinecap="round" />
      <path d="M40 30L46 18M44 31L50 20" stroke="#2d3277" strokeWidth={2} strokeLinecap="round" />
      <text x={56} y={22} fill="#2d3277" fontSize={17} fontWeight={800} fontFamily="Arial, sans-serif">mercado</text>
      <text x={56} y={41} fill="#2d3277" fontSize={17} fontWeight={800} fontFamily="Arial, sans-serif">lento</text>
    </svg>
  );
}
