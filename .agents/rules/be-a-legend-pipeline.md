# Contrato Operativo del Pipeline — *Be a Legend*

## 1. Regla de Lectura Previa
Antes de crear o editar cualquier mapa, interior, prop o interfaz:
1. Leer `art-direction.md` (paleta exacta 60-30-10 y materiales por interfaz).
2. Leer `.agents/skills/responsive-game-hud/SKILL.md` (4 reglas de anclas, pivotes, stretch y breakpoint `16:9` vs `9:16`).
3. Consultar los catálogos cerrados en `src/data/registries/`:
   - `tiles.registry.json`
   - `props.registry.json`
   - `lighting.registry.json`
   - `materials.registry.json`
   - `palette.registry.json`

## 2. Regla de Lotes Atómicos y Compilación Determinista
- No inventar `propType`, `materialId`, `atmosphereProfileId` ni colores fuera de los registros cerrados.
- Los nuevos interiores se definen primero como blueprints semánticos en `blueprints/interiors/*.blueprint.json` y se compilan mediante:
  ```bash
  npm run level:compile
  ```
- Modificar un subsistema coherente a la vez manteniendo retrocompatibilidad con `LevelSchema` v3.

## 3. Regla de Cierre Verificado
Ninguna tarea se considera completa hasta que:
```bash
npm run check
```
(`npm run validate && npm run build`) devuelva `EXIT 0` sin errores de esquema, accesibilidad BFS, portales, presupuesto lumínico, monotonicidad de curva, CSS responsivo, Zero-GC o accesibilidad QTE.
