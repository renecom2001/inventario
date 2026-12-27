# Scaneo etapa 1: plan de construcción

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Escanear artículos desde el celular, guardarlos en un inventario dividido por tipo y ver qué números faltan en cada tirada de cómics.

**Architecture:** Una sola app Next.js. La lógica pura (códigos, numeración, tiradas) vive en `src/lib` y se prueba sin red. El acceso a datos está en `src/lib/repo.ts` con SQL directo. Las fuentes externas están detrás de `src/lib/lookup`.

**Tech Stack:** Next.js 16, TypeScript, PostgreSQL (`pg`), zxing-wasm, Vitest, Playwright con Chrome.

**Spec:** https://claude.ai/artifact/933aYgknEEU3J2ETCWnMGK

## Global Constraints

- Interfaz en español. Uso privado, con contraseña.
- Sin suscripciones de datos. Sin precios de mercado en esta etapa.
- Tipos: cómic, videojuego, LEGO, coleccionable, vinilo, Blu-ray. CGC es una condición de un ejemplar de cómic.
- Una variante cuenta como tener el número y se guarda aparte.
- No guardar imágenes de Discogs; mostrar "Data provided by Discogs." con enlace.

## Review Focus

1. Código leído sin el suplemento de 5 dígitos: esperar un momento antes de aceptarlo.
2. Doble toque en "Agregar": un solo ejemplar.
3. Fuente caída o sin clave: decirlo y permitir captura manual, nunca "no existe".
4. Números que no son enteros (½, 1.MU, 001): ordenar y comparar bien.
5. Borrar el último ejemplar: el número vuelve a faltar.

## Tasks

- [ ] **1. Lógica pura.** `barcode.ts` (`parseBarcode(raw): Barcode|null`), `issues.ts` (`normalizeIssue`, `compareIssues`, `buildRun`), `scan-gate.ts` (`ScanGate.push(code, now)`). Pruebas en `tests/unit.test.ts`.
- [ ] **2. Datos.** `migrations/001_init.sql`, `scripts/migrate.mjs`, `repo.ts`. Pruebas contra PostgreSQL en `tests/repo.test.ts`.
- [ ] **3. Fuentes.** `lookup/` con Metron, Discogs y UPCitemdb. Pruebas con respuestas simuladas en `tests/lookup.test.ts`.
- [ ] **4. Acceso y API.** Sesión firmada, `proxy.ts`, rutas en `src/app/api`.
- [ ] **5. Pantallas.** Inicio, escáner, tipo, artículo, tiradas, serie, pendientes.
- [ ] **6. Prueba completa.** Chrome con cámara simulada en `tests/e2e.mjs`.
