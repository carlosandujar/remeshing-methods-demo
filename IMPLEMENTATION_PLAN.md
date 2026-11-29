# Plan de implementación: Remeshing Lab

Estado: entregas 1–7 completadas. Añadida posteriormente una cuarta demo de Delaunay restringida a superficies cerradas sin características protegidas; la densidad adaptativa sigue aplazada. La aplicación estática se sirve desde `app/` y se prepara para distribución con `npm run package:static`. La validación conjunta, las medidas y sus límites están en `docs/VALIDATION_7.md`; las simplificaciones geométricas siguen documentadas en `docs/ALGORITHMS_5_6.md`.

## Registro de avance

- [x] Entrega 1: conectividad half-edge editable, OBJ poligonal, modelos, dos visores sincronizados y selección independiente.
- [x] Entrega 2: restricciones de referencia, reproyección, Worker aislado, editor de funciones, cancelación e historial exacto acotado.
- [x] Entrega 3: isotrópico con split, collapse, flip, suavizado tangencial e igualación con áreas mixtas de Voronoi.
- [x] Entrega 4: métricas de caras, valencias, densidad, quads, alineación con curvas protegidas y fidelidad muestreada; mapas e histogramas compartidos.
- [x] Entrega 5: variante docente de Lai–Kobbelt–Hu con fuerzas incrementales, campo 4-simétrico, agregación de cadenas, extracción de quads y mejora posterior. Salida conforme con triángulos residuales; simplificaciones explícitas en `docs/ALGORITHMS_5_6.md`.
- [x] Entrega 6: dual contouring uniforme con octree activo, signos, Hermite, QEF restringido, inspector de celdas y validación de cierre/orientación.
- [x] Entrega 7: integración conjunta, 17 casos geométricos, medidas por etapa, control de recursos, interfaz docente con tooltips y autoría, oclusión de puntos, guías y paquete estático verificado bajo subruta. Pasan 34 pruebas numéricas y 18 de navegador.

Decisiones de cierre de la entrega 7:

- Cabecera “Designed by C. Andujar”; eliminados el icono previo al título, la numeración de visores y las etiquetas redundantes. Ayudas centradas en parámetros, medidas y conceptos de remeshing.
- Puntos de diagnóstico y vértices seleccionados con prueba de profundidad; una referencia translúcida también oculta los puntos posteriores.
- Redibujado por cambios, sin renderizado continuo en reposo. Eliminada una reconstrucción duplicada del visor original.
- Caché de métricas LRU independiente de 8 MiB y liberación de Workers de análisis en éxito, error y sustitución. Presupuestos geométricos anteriores conservados según las medidas documentadas.
- Distribución `dist/` con licencias y manifiesto SHA-256; comprobadas carga bajo `/teaching/remeshing/`, las tres demos y exportación OBJ poligonal. Sin publicación automática.
- `.gitignore` revisado: ya excluye `dist/`, `artifacts/`, `tmp/` e informes de pruebas. Los ejemplos añadidos por el propietario se preservan.

Decisiones de implementación para las entregas 1–4:

- Recursos Three.js y CodeMirror distribuidos localmente, con versiones fijas y licencias; funcionamiento sin CDN y sin build.
- Historial de estados exactos con descarte de intermedios al exceder aproximadamente 24 MB o 80 estados. No se recomputa código personalizado durante reproducción.
- Operaciones individuales disponibles para entradas de hasta 250 triángulos iniciales. Las demás registran fases.
- Polígonos originales preservados; el isotrópico muestra explícitamente su triangulación de trabajo.
- Alineación medida respecto a bordes y curvas protegidas; la entrega 5 añade alineación y confianza del campo de direcciones principales.
- `.gitignore` revisado para dependencias, capturas, benchmarks e informes de navegador; modelos, configuraciones y recursos de ejecución siguen versionables.

## 1. Objetivo y decisiones de alcance

Crear una aplicación HTML estática para estudiantes de geometry processing, tomando como referencia la experiencia de la demo de coordenadas baricéntricas.

- Crear todos los archivos del proyecto dentro de `remeshing-app`. Consultar la carpeta de baricéntricas únicamente como referencia de lectura.
- Mostrar la malla original a la izquierda y el resultado a la derecha, con rotación, pan y zoom sincronizados.
- Mantener la selección independiente en cada visor.
- Mostrar todas las aristas poligonales por defecto, incluidas las coplanares, sin diagonales auxiliares de los quads.
- Ofrecer modelos predefinidos e importación local de OBJ.
- Permitir elegir algoritmo, ajustar sus parámetros y editar funciones clave en JavaScript.
- Mostrar evolución por estados discretos cuando el método lo permita.
- Separar la configuración de cada demo de su implementación.
- Implementar exclusivamente el remeshing de los artículos, sin sistemas de modelado multirresolución ni otras aplicaciones asociadas.
- Implementar quad-dominant mediante Lai–Kobbelt–Hu, con alineación incremental.
- Implementar dual contouring con resolución uniforme. No incluir extracción adaptativa entre hojas de distintos tamaños.
- Tratar explícitamente bordes abiertos, aristas características y esquinas desde el diseño del núcleo.

Supuestos de trabajo: interfaz en inglés, densidad objetivo uniforme inicialmente y ejecución local en el navegador sin backend. La función de tamaño permitirá ampliar posteriormente el isotrópico a densidad adaptativa. No se incluye esa ampliación en las entregas iniciales.

## 2. Disciplina del repositorio

El primer archivo añadido es `.gitignore`. Revisarlo en cada entrega y siempre que se introduzca una herramienta, dependencia o nuevo tipo de salida generada.

- Versionar código, configuración, documentación, pruebas, modelos distribuidos, atribuciones y lockfiles.
- Excluir dependencias instaladas, temporales, informes, capturas y artefactos regenerables.
- No excluir globalmente OBJ, imágenes, JSON ni WASM: pueden ser recursos necesarios para servir la aplicación.
- Mantener documentado qué recursos externos necesita la aplicación. Fijar versiones de bibliotecas; distribuir los recursos necesarios si se requiere funcionamiento sin conexión.
- No inicializar, publicar ni configurar un repositorio remoto como parte de este plan.

## 3. Arquitectura propuesta

Conservar la sencillez de una aplicación estática con módulos ES y un servidor HTTP local mínimo. No exigir un framework ni un proceso de build para ejecutar la versión inicial.

```text
app/
  index.html
  styles.css
  js/
    app.js
    core/           # Geometría, conectividad, operaciones y validación
    io/             # Importación OBJ y carga de ejemplos
    viewer/         # Visores, aristas, selección y cámaras
    algorithms/     # Isotrópico, quad-dominant y dual contouring
    execution/      # Workers, aislamiento, cancelación e historial
    metrics/        # Calidad, alineación y fidelidad
    ui/             # Editor, parámetros, inspector y reproducción
  demos/
    isotropic.json
    quad-dominant.json
    dual-contouring.json
  editable/         # Funciones JS editables, agrupadas por demo
  examples/         # Modelos y sus créditos
scripts/
tests/
docs/
```

Los nombres concretos podrán ajustarse durante la implementación sin alterar estas responsabilidades.

Cada configuración declarará identificador, título, referencia, algoritmo registrado, modelo inicial, parámetros con unidades y límites, requisitos de entrada, etapas, funciones editables, métricas y opciones de visualización. Los JSON no contendrán lógica ejecutable: referenciarán módulos y funciones JS mediante identificadores o rutas validadas. Un parámetro desconocido o una configuración inválida producirá un diagnóstico claro.

## 4. Entrega 1: infraestructura geométrica y comparación visual

### 4.1. Modelo de datos

- Mantener la original inmutable y un resultado independiente, siempre en las mismas unidades.
- Conservar listas de caras poligonales, conectividad editable tipo half-edge y etiquetas de restricciones.
- Separar la topología poligonal de la triangulación auxiliar de renderizado y consultas. Mantener correspondencia entre cada triángulo auxiliar y su cara poligonal.
- Mantener identificadores de elementos dentro de una ejecución; no equiparar identificadores entre original y resultado.
- Proporcionar split, collapse y flip triangulares, actualización local de adyacencias y validación de precondiciones. Un rechazo no debe dejar cambios parciales.
- Validar índices, duplicados, áreas degeneradas, orientación, bordes y conectividad manifold. Documentar los límites de los diagnósticos, especialmente respecto a autointersecciones.

### 4.2. OBJ y ejemplos

- Aceptar índices positivos y negativos y referencias de cara con coordenadas de textura o normales, sin duplicar vértices solo por dichas referencias.
- Conservar los polígonos originales; triangular polígonos simples cóncavos para las operaciones auxiliares.
- Informar de polígonos no planos, degenerados o no triangulables y de entradas incompatibles con cada algoritmo.
- No soldar posiciones coincidentes de forma implícita. Una futura reparación debe ser una acción explícita.
- Preparar un parche abierto irregular, una esfera irregular, un toro, un cilindro y un objeto cerrado con aristas marcadas. Añadir un ejemplo anatómico con atribución cuando la base funcione.
- Usar variantes de baja resolución para mostrar operaciones individuales y variantes mayores para evaluar rendimiento.

### 4.3. Visores

- Adaptar las ideas de layout, controles e inspección de la demo existente a dos visores 3D.
- Compartir pose de cámara, objetivo y zoom, manteniendo la relación de aspecto propia de cada panel. Evitar bucles de eventos y dobles actualizaciones por damping.
- Usar una transformación común basada en la original; no normalizar el resultado por separado ni reencuadrar al avanzar un paso.
- Dibujar superficie y aristas mediante geometrías separadas, con profundidad y desplazamiento adecuados para evitar parpadeo.
- Seleccionar vértices, aristas y caras independientemente; limpiar selecciones invalidadas por cambios de estado.
- Liberar buffers y recursos WebGL al sustituir modelos o estados.

Aceptación: importar un OBJ con quads y otro con polígonos cóncavos, ver sus aristas reales en ambos paneles, manipular cualquiera de las cámaras y seleccionar elementos sin afectar al otro visor. La geometría de la original debe permanecer intacta.

## 5. Entrega 2: restricciones, ejecución y editor

### 5.1. Restricciones geométricas

- Clasificar bordes abiertos, aristas características por ángulo diedro y esquinas o uniones de restricciones.
- Permitir proteger características y ajustar el umbral angular; los bordes abiertos siempre deben tener una política explícita.
- Para los métodos de superficie, fijar esquinas y restringir desplazamientos de bordes y características a sus curvas de referencia.
- Propagar etiquetas al dividir aristas y rechazar colapsos o flips que destruyan una característica protegida o fusionen curvas incompatibles.
- Construir consultas espaciales sobre la original para reproyección y distancia. Comprobar la orientación y la degeneración local tras recolocar vértices.

### 5.2. Contrato de ejecución

- Ejecutar el cálculo fuera del hilo de interfaz, con revisión de modelo, parámetros y código en cada petición. Ignorar resultados obsoletos.
- Proporcionar ejecutar, cancelar, reiniciar y progreso. Una ejecución fallida conservará el último resultado válido y sus parámetros visibles.
- Ejecutar código editable en aislamiento con red bloqueada, límite temporal y validación de entradas/salidas. Reutilizar el patrón de aislamiento de la demo de baricéntricas adaptándolo al nuevo contrato.
- Mantener las operaciones topológicas en el núcleo. Las funciones editables decidirán tamaños, puntuaciones y desplazamientos mediante datos documentados y resultados numéricos validados.
- Evaluar funciones por lotes o fases; evitar crear un Worker o hacer un intercambio de mensajes por cada arista.
- Registrar parámetros, revisión de código y semilla cuando haya decisiones aleatorias. La reproducción almacenada mostrará exactamente los estados calculados, incluso con código personalizado no determinista.

### 5.3. Editor y reproducción

- Ofrecer selector de función, código inicial, Apply, restauración del ejemplo y ayuda sobre el contrato. Aplicar código será explícito; editar un borrador no modificará el resultado.
- Definir snapshots con geometría, caras, restricciones, etapa, iteración, estadísticas y revisión de ejecución.
- Implementar reproducción, pausa, avance y slider por estados. No interpolar geometría entre topologías distintas.
- Limitar historial por presupuesto de memoria; combinar checkpoints y recomputación determinista cuando resulte necesario. Informar de los estados disponibles.
- Reservar pasos por operación individual para modelos pequeños y una modalidad didáctica específica.

Aceptación: cancelar un cálculo, cambiar de modelo durante una ejecución y aplicar una función inválida o que no termina sin bloquear la interfaz ni sustituir el último resultado correcto. Cargar estados anteriores debe recuperar exactamente su topología y sus métricas.

## 6. Entrega 3: remeshing isotrópico Botsch–Kobbelt

Referencia: [A Remeshing Approach to Multiresolution Modeling, sección 4](https://cg.cs.tu-dortmund.de/publications/2004-remeshing.pdf). Implementar solo su componente de remeshing.

- Separar las fases de split de aristas largas, collapse de cortas, flip para mejorar valencias y suavizado tangencial.
- Usar inicialmente los umbrales 4/3 y 4/5 de la longitud objetivo, con validaciones que eviten ciclos de división/colapso innecesarios.
- Incorporar suavizado tangencial ponderado por áreas como variante explícita de igualación de áreas de vértice.
- Añadir reproyección y restricciones como extensiones identificadas respecto a la formulación del artículo para superficies base suaves.
- Exponer longitud objetivo, iteraciones, intensidad de suavizado, variante de suavizado y controles de características. Mantener umbrales de operaciones como opciones avanzadas.
- Permitir editar función de tamaño, criterio de flip y desplazamiento de suavizado.
- Emitir estados por fase e iteración y contadores de operaciones realizadas o rechazadas.

Aceptación: mostrar split, collapse, flip y suavizado sobre ejemplos preparados para cada operación; conservar bordes y características protegidas; obtener mejoras medibles en casos de prueba apropiados sin exigir mejora monótona de todas las métricas. Comparar suavizado ordinario y ponderado por áreas.

Esta entrega completa la primera versión docente utilizable.

## 7. Entrega 4: métricas de calidad y comparación

Implementar contadores y diagnósticos básicos desde la entrega 1. Completar aquí los mapas e histogramas; añadir las métricas específicas junto con cada algoritmo posterior.

| Aspecto | Mediciones y visualización |
| --- | --- |
| Tipo de caras | Número y porcentaje de triángulos, quads y otros polígonos |
| Triángulos | Ángulo mínimo y calidad `4 * sqrt(3) * área / suma(longitudes²)`, igual a 1 para un equilátero |
| Quads | Desviación angular respecto a 90°, relación de lados, alabeo y clasificación de caras cóncavas o degeneradas |
| Valencias | Histograma y defectos respecto a referencias interiores de 6 en triangulaciones y 4 en mallas quad |
| Densidad | Distribución de longitudes, áreas de caras y áreas asociadas a vértices; desviación respecto al tamaño objetivo |
| Alineación | Error respecto al campo de direcciones y a características, donde exista una referencia válida |
| Fidelidad | Distancia muestreada en ambos sentidos entre superficies y diferencias de normales |

- Definir en documentación unidades, tolerancias, ponderación de medias y tratamiento de valores inválidos. Especificar la convención geométrica utilizada para medir quads no planos.
- Separar bordes, esquinas y singularidades topológicas de las referencias de valencia interior. Para mallas mixtas no imponer indiscriminadamente valencia 4 o 6.
- Mostrar comparaciones antes/después, métricas del elemento seleccionado, mapas de color y histogramas con escalas comunes.
- Etiquetar las distancias como estimaciones muestreadas; no presentarlas como distancia de Hausdorff exacta ni prueba de ausencia de autointersecciones.
- Cachear análisis por snapshot. Cambiar de cámara o de visualización no debe ejecutar de nuevo el algoritmo.

Aceptación: verificar medidas con geometrías analíticas sencillas, valores degenerados y mallas de referencia. Las diagonales de renderizado no deben alterar recuentos de aristas, caras o valencias poligonales.

## 8. Entrega 5: quad-dominant Lai–Kobbelt–Hu

Referencia: [An Incremental Approach to Feature Aligned Quad Dominant Remeshing](https://www.graphics.rwth-aachen.de/publication/0357/).

- Antes de codificar, traducir las etapas de remeshing del artículo a una especificación de operaciones, criterios y parámetros. Registrar cualquier simplificación docente.
- Estimar direcciones principales y construir la información de alineación, contemplando ambigüedad de signo/intercambio y zonas casi planas o umbilicales.
- Implementar la relajación incremental y las operaciones locales indicadas por el método sobre la malla triangular de trabajo.
- Extraer quads eliminando diagonales según los criterios de alineación y calidad; mantener triángulos residuales cuando no haya una unión válida.
- Aplicar la mejora posterior del remeshing y respetar restricciones de bordes y características.
- Visualizar direcciones, zonas de baja confianza, error de alineación y candidatas a eliminación.
- Exponer tamaño, iteraciones y parámetros de alineación/aceptación pertinentes a la formulación implementada. Permitir editar las puntuaciones y desplazamientos seleccionados en la especificación.

Aceptación: comprobar alineación en cilindros y superficies con direcciones conocidas, comportamiento estable en regiones planas y conservación de características. El resultado debe ser una malla poligonal válida con quads reales, no una triangulación con diagonales ocultas. No exigir un porcentaje universal de quads ni salida all-quad.

## 9. Entrega 6: dual contouring a resolución uniforme

Referencia: [Dual Contouring of Hermite Data](https://www.cs.wustl.edu/~taoju/research/dualContour.pdf). Demo simplificada de remeshing volumétrico; no reproducción completa del remesher de Blender ni de OpenVDB.

- Exigir inicialmente entradas cerradas, orientadas y compatibles con la clasificación interior/exterior. Informar de que los diagnósticos básicos no garantizan ausencia de autointersecciones.
- Construir un dominio cúbico con margen y un octree que organice consultas y celdas. Todas las celdas utilizadas para extraer tendrán la misma profundidad.
- Clasificar muestras, obtener intersecciones y normales de Hermite en aristas con cambio de signo y gestionar de forma consistente muestras sobre la superficie.
- Usar normales geométricas adecuadas para conservar aristas características; no suavizarlas indiscriminadamente entre caras que forman una arista marcada.
- Resolver el QEF por celda con tratamiento de rango deficiente y una estrategia documentada para mantener posiciones válidas dentro de la celda. Ofrecer centroide como comparación docente.
- Conectar celdas activas con orientación coherente; detectar caras degeneradas y casos ambiguos. Documentar los límites de una sola muestra o un solo vértice por celda ante geometría fina o múltiples capas.
- Exponer profundidad, regularización QEF y estrategia de colocación. Aplicar presupuestos de celdas/memoria antes de reservar estructuras grandes.
- Permitir inspeccionar celdas activas, signos, intersecciones, normales y vértices. El control de evolución mostrará etapas; cambiar profundidad generará una ejecución nueva.

Aceptación: recuperar superficies cerradas y orientación consistente en esfera, caja y cilindro; comparar QEF con centroide; verificar comportamiento en planos localmente paralelos y esquinas. Medir pérdida de detalles finos y sensibilidad a la orientación de la rejilla. No prometer conservación de topología para cualquier OBJ ni resolución de detalles inferiores a la celda.

## 10. Entrega 7: integración, rendimiento y documentación

- Medir importación, cálculo, transferencia de snapshots, análisis, memoria y renderizado por separado. Fijar límites prácticos con estas mediciones, sin prometer de antemano un tamaño máximo universal.
- Comprobar que el historial y el cambio repetido de modelos no acumulan recursos geométricos, Workers o buffers de GPU.
- Verificar sincronización con paneles de tamaños distintos, selección independiente, recuperación de errores, parámetros por demo y edición de código.
- Ejecutar pruebas significativas para operaciones topológicas, restricciones, importación, métricas, reproducción y casos conocidos de cada algoritmo. Añadir comprobaciones visuales de aristas y overlays.
- Documentar ejecución local por HTTP, arquitectura, configuración de demos, contratos del editor, métricas, restricciones de entrada y simplificaciones de los artículos.
- Añadir créditos y licencias de modelos y dependencias. Preparar instrucciones de alojamiento estático; no publicar automáticamente.
- Revisar `.gitignore` y comprobar que todos los recursos necesarios para servir la app están incluidos y que los artefactos generados quedan excluidos.

Aceptación final: las tres demos funcionan desde alojamiento estático con sus modelos compatibles, permiten experimentación con parámetros y código, mantienen la original intacta y ofrecen comparación visual y numérica reproducible mediante estados almacenados.

## 11. Orden de trabajo y control del avance

1. Infraestructura geométrica, OBJ y visores.
2. Restricciones, ejecución aislada, editor e historial.
3. Isotrópico completo y primera versión docente.
4. Comparación de calidad y fidelidad.
5. Quad-dominant incremental con alineación.
6. Dual contouring uniforme.
7. Integración, mediciones y documentación.

Al cerrar cada entrega: comprobar sus criterios de aceptación, actualizar este plan con resultados y decisiones, revisar `.gitignore` y dejar documentadas las limitaciones pendientes. Las ampliaciones de densidad adaptativa y dual contouring adaptativo requieren un alcance posterior explícito.

## Ampliación posterior: Delaunay restringida

- [x] Cuarta configuración y núcleo de refinamiento uniforme con Delaunay 3D y restricción por intersección de aristas duales de Voronoi.
- [x] Alcance acordado: superficies cerradas, orientadas y sin curvas/esquinas protegidas; sin densidad adaptativa.
- [x] Muestreo repetible, criterios de tamaño/ángulo/aproximación, prioridad editable en JS y parada explícita por criterios o presupuesto.
- [x] Historial de elección/inserción, muestras, faceta, dual, bola vacía, nuevas facetas e inspector numérico.
- [x] Validación de cierre, orientación, componentes, Euler y bolas vacías; exportación triangular y distribución sin CDN.

Construcción, simplificaciones y límites: `docs/RESTRICTED_DELAUNAY.md`. El `.gitignore` existente ya cubre informes y capturas; el bundle y sus licencias se versionan como recursos de ejecución.
