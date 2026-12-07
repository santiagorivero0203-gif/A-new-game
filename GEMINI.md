# ⚔️ Be a Legend: Guía Rápida para Gemini

> **Bienvenido a *Be a Legend: El Legado de la Reliquia*.**  
> Toda la base de conocimiento estructurada y libre de ruido está organizada en la carpeta [`gemini/`](file:///c:/Users/user/Desktop/video%20proyectos/Be%20a%20legend/gemini/README.md).

---

## 📌 Acceso Rápido a la Documentación Esencial

* 📖 **Índice General:** [gemini/README.md](file:///c:/Users/user/Desktop/video%20proyectos/Be%20a%20legend/gemini/README.md)
* 🏛️ **Arquitectura del Motor y Game Loop:** [gemini/ARCHITECTURE.md](file:///c:/Users/user/Desktop/video%20proyectos/Be%20a%20legend/gemini/ARCHITECTURE.md)
* ⚔️ **Combate, Entidades y Sinergias:** [gemini/COMBAT_AND_ENTITIES.md](file:///c:/Users/user/Desktop/video%20proyectos/Be%20a%20legend/gemini/COMBAT_AND_ENTITIES.md)
* 📊 **Esquemas de Datos y Niveles JSON:** [gemini/DATA_SCHEMAS.md](file:///c:/Users/user/Desktop/video%20proyectos/Be%20a%20legend/gemini/DATA_SCHEMAS.md)
* 🎨 **HUD Responsivo y Audio Procedural:** [gemini/UI_AND_AUDIO.md](file:///c:/Users/user/Desktop/video%20proyectos/Be%20a%20legend/gemini/UI_AND_AUDIO.md)
* 🖌️ **Dirección de Arte Obligatoria (Paleta 60-30-10 & Assets):** [art-direction.md](file:///c:/Users/user/Desktop/video%20proyectos/Be%20a%20legend/art-direction.md)
* 📜 **Reglas del Desarrollador y Recetas:** [gemini/DEVELOPER_RULES.md](file:///c:/Users/user/Desktop/video%20proyectos/Be%20a%20legend/gemini/DEVELOPER_RULES.md)

---

# Reglas de Generación de Assets Visuales (UI & Arte)

1. PROHIBIDO generar "splash arts" recargados o escenas de acción para usarlos como fondos o elementos de UI.
2. ESTILO Y ANTI-IA:
   - Evitar siempre iluminación monocromática naranja/ámbar, contornos negros gruesos tipo cómic de IA, grabados ornamentales aleatorios (filigree) y mezcla de estilos de VFX.
   - Nunca incluir en prompts palabras como: "epic", "cinematic", "hyperdetailed", "intricate", "glowing sparks", "masterpiece", "dramatic lighting".
   - Usar dirección de arte sobria: acabados mate, siluetas limpias, paleta fría/neutra con un solo acento controlado y contraste moderado.
3. REGLAS POR TIPO DE ASSET:
   - Íconos de interfaz (menús, controles, HUD): SIEMPRE crearlos como código SVG limpio y geométrico, nunca con generación de imágenes.
   - Fondos de UI: Composición minimalista con al menos 60% de espacio negativo de bajo contraste para garantizar legibilidad del texto y botones. Sin personajes centrados ni efectos de partículas dibujados (los VFX se hacen por código).
   - Íconos ilustrados / ítems: Generar en vista 2D frontal centrada sobre fondo plano sólido, sin sombras proyectadas ni brillos externos; priorizar sets en cuadrícula (grid) para mantener coherencia.
   - Marcos y contenedores: Construirlos con CSS/SVG modular, nunca generar paneles completos por IA.
4. COHERENCIA: Antes de generar cualquier imagen, consultar `art-direction.md` y respetar estrictamente los códigos Hex, el ángulo de luz y la técnica definida.

---

## ⚡ Comandos Rápidos del Proyecto
```bash
npm run dev      # Iniciar servidor de desarrollo en localhost:5173
npm run build    # Compilar artefactos para producción
npm run preview  # Previsualizar la compilación de producción
```

---

## 🚫 Datos que NUNCA debes consultar ni cargar
* `Cinematics/`: Imágenes JPG de alta resolución (2-3 MB cada una).
* `revision_esencial/` y `revision_esencial.zip`: Backups antiguos obsoletos.
* `dist/` y `node_modules/`: Archivos generados.
* Imágenes JPG sueltas en la raíz.

