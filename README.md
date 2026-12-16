# DentiApp2

Espacio de trabajo odontológico modular. Este repositorio es independiente de `AppsFrees/DentiApp`; el repositorio original debe permanecer intacto.

## Principios
- **Free First:** HTML, CSS y JavaScript, sin dependencia obligatoria de APIs, IA o servicios de pago.
- **Local-first:** los nuevos datos compartidos se guardan en IndexedDB en el dispositivo.
- **Seguridad clínica:** validar paciente y datos antes de cambios; mantener confirmación humana para acciones clínicas.
- **Compatibilidad:** los módulos heredados se conservan. No se migran ni eliminan automáticamente sus datos locales.

## Núcleo local
`core/denti-db.js` expone `window.DentiDB` con almacenes IndexedDB versionados: pacientes, citas, historias clínicas, presupuestos, ajustes y auditoría.

API inicial: `ready()`, `getAll(store)`, `get(store,id)`, `put(store,record)`, `remove(store,id)`, `findByIndex(store,index,value)`, `log(action,entity,entityId,details)`, `exportAll()` e `importAll(data)`.

Los respaldos del núcleo son independientes de los respaldos que ya generan los módulos heredados. Exporta ambos antes de borrar datos del navegador.

## Estado de integración
El panel principal y el prototipo de voz permiten navegar a los módulos existentes. La base compartida está preparada para la integración progresiva. Los datos clínicos que ya guardan los módulos heredados no se copian ni se sobrescriben automáticamente.

## Ejecución
Publica el repositorio con GitHub Pages o sírvelo desde un servidor local. Para micrófono y PWA se recomienda HTTPS o localhost. El reconocimiento de voz depende del navegador.


Specialty modules: orthodontics and cephalometry are integrated into the patient workspace navigation.


Mobile fixes (2026-12): embedded orthodontics and cephalometry report their content height to the parent workspace so the page owns vertical scrolling. The global Denti voice assistant is disabled inside embedded iframes to prevent competing microphone sessions; voice remains controlled by the main app.
