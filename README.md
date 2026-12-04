# Integrantes:
- Jose Revete
- Ian Garcia

# Apuntar al objetivo — Fase 2

Juego de práctica de lanzamiento de esferas en 3D para CI4321. La fase 2 añade
un terreno procedural generado con **Perlin noise**, cámaras intercambiables,
movimiento completo y textura mediante FixedFunction 1.2.

## Escena

- Skybox nocturno 360° esférico (Poly Haven).
- Terreno plano texturizado estilo Minecraft con *billboards* cilíndricos de césped distribuidos con ruido Perlin (estéticos, sin colisión).
- Bloques 3D texturizados como obstáculos con colisión AABB contra el tanque y el proyectil.
- Tanque jerárquico (base, orugas, torreta, cañón e indicador de fuerza) con textura neutral en escala de grises para cambiar de color con `V`.
- Tres objetivos temáticos de bloques de TNT de Minecraft con colisión AABB y puntaje en pantalla.
- Vista previa de la trayectoria parabólica, actualizada al cambiar la posición, elevación o fuerza.
- Interfaz 2D (HUD) en WebGL con cámara ortográfica superpuesta, árbol enario, *font mapping* (fuente Minecraft) e iconos texturizados (barra de fuerza y mira en primera persona).

## Controles

| Tecla | Acción |
| --- | --- |
| `W` / `S` | Avanzar / retroceder con la base del tanque |
| `A` / `D` | Girar la base del tanque |
| `←` / `→` | Girar la torreta |
| `↑` / `↓` | Subir o bajar el cañón entre 5° y 90° |
| `1`, `2`, `3` | Elegir nivel de fuerza |
| `F` | Alternar el nivel de fuerza |
| `Espacio` | Disparar si la esfera está disponible |
| `R` | Reiniciar torreta, proyectil y objetivos |
| `C` | Cambiar entre cámara de tercera persona, cenital, primera persona y fija |
| `V` | Alternar color del vehículo |

Solo existe un proyectil en vuelo. Su posición se calcula de forma analítica
(cinemática cerrada) a partir del tiempo transcurrido desde el disparo, y el
instante exacto de impacto con el suelo se resuelve de antemano, por lo que un
mismo disparo dura lo mismo y cae en el mismo lugar sin importar la tasa de
fotogramas. Al tocar el suelo o un objetivo, el proyectil vuelve a estar
disponible.

## Ejecutar

```bash
npm install
npm run dev
```

Abrir `http://localhost:5173` en un navegador con soporte WebGL2.

## Validación

```bash
npm run build
```

El comando verifica los tipos con TypeScript y genera la aplicación con Vite.
El archivo `src/vendor/ff/ff.ts` no se modifica.

## Recursos y atribuciones

- **Skybox nocturno (`src/assets/skybox-noche.jpg`)**: *Qwantani Moonrise (Pure Sky)* de Greg Zaal y Jarod Guest en [Poly Haven](https://polyhaven.com/a/qwantani_moonrise_puresky) (licencia CC0).
- **Fuente del HUD (`src/assets/minecraft-ascii.png`)**: hoja bitmap ASCII 16×16 de Minecraft desde [InventivetalentDev/minecraft-assets](https://github.com/InventivetalentDev/minecraft-assets).
- **Iconos del HUD (`src/assets/minecraft-icons.png`)**: mira y barra de fuerza de Minecraft desde [InventivetalentDev/minecraft-assets](https://github.com/InventivetalentDev/minecraft-assets).
- **Textura del tanque (`src/assets/bedrock.png`)**: textura neutral en escala de grises (*bedrock*) de Minecraft desde [InventivetalentDev/minecraft-assets](https://github.com/InventivetalentDev/minecraft-assets).
- **Terreno, bloques y césped (`src/assets/grass-block-top.png`, `src/assets/grass-block-side.png`, `src/assets/short-grass.png`)**: texturas de bloque de césped y pasto corto de Minecraft (Mojang Studios) desde [InventivetalentDev/minecraft-assets](https://github.com/InventivetalentDev/minecraft-assets).
- **Objetivos TNT (`src/assets/tnt-side.png`, `src/assets/tnt-top.png`)**: texturas de bloque TNT de Minecraft (Mojang Studios) desde [InventivetalentDev/minecraft-assets](https://github.com/InventivetalentDev/minecraft-assets).
