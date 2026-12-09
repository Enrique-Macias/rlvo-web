# RLVO — Share Links Fase D: asociaciones web de STAGING

Informe único de implementación y procedimiento para autorización. Fecha: 2026-12-08.
Estado al cierre local: implementación y validación local. El 2026-12-08 el propietario
autorizó commits, push, PR, merge sujeto a controles y despliegue exclusivo de STAGING
condicionado al preflight. Las aplicaciones Access nuevas las creará el CTO después.
La evidencia operativa posterior se entrega por separado de este registro local.

## Base, alcance y contraste con el handoff

Handoff leído completo: `relevo-share-links-d/docs/share-links-fase-d-handoff-rlvo-web.md`,
preparado por Claude Code el 2026-12-08. Se contrastó con el código de `rlvo-web` en
`origin/main`, actualizado mediante fetch: `e1bdb9d743463f3cb51dbbae8e069e04c273ab2b`.

- Rama: `feature/share-links-fase-d-associations`.
- Worktree: `/private/tmp/rlvo-web-share-links-fase-d`.
- El worktree principal de `rlvo-web` conserva sus cambios preexistentes de CI.
- No se modificó el repositorio móvil ni otros worktrees. Se leyó la referencia exacta
  [Expo SDK 57](https://docs.expo.dev/versions/v57.0.0/) antes de escribir código.
- No se consultaron cuentas de Cloudflare ni Supabase, no se cambiaron Access, PROD,
  flags remotos ni secretos y no se consumió Cloudflare Images.

El Worker vigente solo admitía `/p`, `/u` y una lista de assets. Se añadió la asociación
antes de `isSharePath`, con coincidencia literal del pathname, sin decodificar ni
normalizar rutas por cuenta del handler. El parser de tokens no cambió.

La plantilla privada anterior no tenía identidades ni `SHARE_OG_ENABLED` explícito.
Ahora contiene únicamente las identidades aprobadas para STAGING y OG `"false"`.
La base cerrada `wrangler.share-links.staging.jsonc` conserva `SHARE_LINKS_ENABLED=false`,
endpoint vacío y workers.dev desactivado. No se deben desplegar esas bases cerradas
para esta operación.

La documentación previa registra un despliegue desde la entrada OG con una sesión
vencida y posiblemente un binding `IMAGES` inactivo. Por ello, además de actualizar la
plantilla V1, esta fase prepara un materializador de despliegue desde un inventario
privado revisado: conserva bindings y variables existentes, incluidos `IMAGES` y la URL
OG si existen. No introduce una sesión OG ni modifica los flags existentes.
El estado remoto actual sigue **sin verificar**, por la restricción de trabajo local.

## Comportamiento implementado

Solo `worker/staging.ts` sirve:

- `/.well-known/apple-app-site-association`.
- `/.well-known/assetlinks.json`.

`GET`: 200, JSON compacto por `JSON.stringify`, `Content-Type: application/json`,
`Cache-Control: public, max-age=300`, cabeceras de seguridad de `headers()`.
`HEAD`: mismo estado y cabeceras del documento, cuerpo vacío.
Otros métodos: `generic(405)`, `Allow: GET, HEAD`, `no-store`.
No hay redirects, cookies, variación por cabeceras del visitante, acceso a assets,
peticiones de preview, logs de configuración ni llamadas a Images.

Las variantes con barra final, mayúsculas, escapes porcentuales, extensiones añadidas,
subrutas y cualquier otro well-known devuelven 404 en GET/HEAD. El rechazo sucede antes
de Static Assets. Se conserva el 405 existente para métodos no autorizados.
Las URL que una capa anterior ya haya normalizado no se pueden reconstruir desde
`Request.url`; la comprobación de rutas codificadas se ejecutó también en workerd.

AASA exacto:

```json
{"applinks":{"details":[{"appIDs":["37A8UMU294.mx.com.rlvo.app"],"components":[{"/":"/p/??????????????????????","comment":"publicacion"},{"/":"/u/??????????????????????","comment":"perfil"}]}]}}
```

Digital Asset Links exacto:

```json
[{"relation":["delegate_permission/common.handle_all_urls"],"target":{"namespace":"android_app","package_name":"mx.com.rlvo.app","sha256_cert_fingerprints":["7B:54:EB:A2:2F:B4:0F:96:F8:77:21:50:40:8E:D8:52:1C:29:61:4D:E7:B3:E5:42:3E:BF:69:C5:92:66:63:8C"]}}]
```

Cada patrón AASA tiene exactamente 22 signos `?`; el Worker sigue imponiendo además
el alfabeto `[A-Za-z0-9_-]`. No se añadieron `webcredentials` ni `appclips`.

### Configuración y cierre por defecto

- `SHARE_LINKS_IOS_APP_IDS`: lista por comas; Team ID de diez caracteres en mayúsculas y
  el formato del handoff. Se conserva orden y se eliminan duplicados.
- `SHARE_LINKS_ANDROID_PACKAGE`: paquete con segmentos válidos, sin espacios.
- `SHARE_LINKS_ANDROID_SHA256`: lista por comas, 32 pares hexadecimales en mayúsculas,
  orden conservado y sin duplicados.
- Se permiten espacios alrededor de elementos de listas; entradas vacías, elementos
  inválidos y saltos de línea cierran el archivo completo.
- Se rechaza expresamente la huella pública completa de depuración de React Native,
  tanto sola como dentro de una lista.
- Ausencia, vacío o invalidez: 404 para el documento afectado; el otro sigue funcionando.
- Ambos exigen `SHARE_LINKS_ENABLED === 'true'`, ambiente `staging` y origen STAGING exacto.
  No dependen del endpoint ni del secreto de preview.

La validación de listas admite identidades sintácticamente válidas para cumplir el
contrato de múltiples elementos. Las pruebas usan valores adicionales sintéticos.
Los materializadores de despliegue sellan **exclusivamente** las identidades aprobadas
arriba: no admiten otras huellas, identidades ni defaults para esta entrega.

W1 y el sitio PROD no sirven estos archivos. La fábrica OG reutiliza el router STAGING;
se añadió un opt-out de módulo para que esa entrada tampoco publique asociaciones.
OG sigue cerrado en la entrada normal incluso si alguien suministra `SHARE_OG_ENABLED=true`.

## Archivos de la entrega

Implementación:

- `worker/associations.ts` (nuevo): validación independiente y respuestas HTTP.
- `worker/staging.ts`: despacho de las dos rutas antes de `/p` y `/u`.
- `worker/config.ts`: tipos de las tres variables nuevas.
- `worker/og-staging.ts`: exclusión explícita de asociaciones en la entrada OG.
- `wrangler.share-links.staging.private.template.jsonc`: identidades STAGING y OG apagado.

Preparación y validación:

- `scripts/share-links/check-staging-private-target.mjs`: plantilla sellada actualizada,
  rechazo de overrides OG y auditoría reutilizable del inventario de ocho assets.
- `scripts/share-links/prepare-associations-staging.mjs` (nuevo): configuración privada
  derivada del inventario existente, con cuenta y endpoint fijados por hash; no despliega.
- `scripts/share-links/verify-associations-http.mjs` (nuevo): 25 controles anónimos posteriores.
- `scripts/share-links/test-associations-negative.mjs` (nuevo): mutación aislada del Team ID.
- `package.json`: incluye el nuevo control negativo en `ci:worker`.

Pruebas:

- Nuevos: `tests/share-links/associations.test.mjs`, `associations-runtime.test.mjs`,
  `associations-http-verifier.test.mjs`, `associations-deploy.test.mjs`.
- Actualizados: `tests/share-links/staging-private-target.test.mjs`,
  `tests/share-links/config-integrity.test.mjs`, `tests/ci-worker-gates.test.mjs`.

Documentación: este informe, enlaces desde `README.md` y
`docs/SHARE_LINKS_PREDEPLOY_CHECKLIST.md`, y actualización del estado de plantilla en ese checklist.
No cambiaron dependencias, lockfile, HTML, estilos, plantilla compartida, fuentes,
assets de marca, políticas legales, parser, handler de publicaciones/perfiles ni PROD.

## Verificaciones locales y evidencia

Entorno: macOS arm64, Node 22.21.1, npm 10.9.4, Wrangler 4.160.1.
Se usó una copia independiente de las dependencias ya instaladas del mismo proyecto;
no se ejecutó `npm ci` ni el job completo `ci:web` en esta fase.

- Las diez pruebas del contrato pasan: bytes exactos, GET/HEAD, 405, rutas vecinas,
  cierre por defecto, listas, separación de entradas, independencia de headers/backend
  y rechazo de la huella pública de depuración.
- El control negativo quita la longitud/formato del Team ID en una copia temporal:
  pasan 9 pruebas y falla **exactamente D6**. Las fuentes originales se conservan.
- Pruebas HTTP en workerd sobre entrada sellada: GET/HEAD, métodos y rutas, independencia
  por archivo; regresiones 200/404/503 y HEAD para publicación y perfil.
- Verificador posterior probado sin red: caso correcto y siete controles de exposición,
  redirect, cookie, identidad alterada o destino falso de Access.
- Materializador: conservación exacta de variables, flags y binding inactivo; rechazo de
  cuenta/endpoint/ambiente equivocados, secretos en vars, cambios de identidad, rutas,
  hooks, servicios y opciones desconocidas. Archivo 0600, sin sobrescritura, y detección
  de drift en configuración/assets. `--check` no modifica el archivo.
- `npm run check:worker`: PASS.
- `npm run check`: PASS, 0 errores, 0 advertencias, 0 hints.
- `npm run build`: PASS, auditorías de enlaces internos, marca y artefactos legales incluidas.
  Advertencia preexistente: 23 marcadores jurídicos `POR CONFIRMAR` en borradores noindex.
- `node tests/share-links/staging-visual.mjs`: PASS, 8 escenarios (p/u a
  360/390/768/1280 px), sin overflow, foco visible, axe con 0 violations e incomplete,
  sin cookies, errores CSP ni requests externos. Chromium 1248 ya instalado.
- Wrangler `deploy --dry-run` de la configuración STAGING cerrada: PASS; solo bundling local,
  sin despliegue. La configuración derivada del inventario real requiere otro dry-run
  antes de autorizar la operación alojada.

Resultados agregados finales: `npm run ci:worker` **728/728 PASS**, más **14/14**
controles negativos detectados (9 OG, 4 sesión STAGING y 1 Team ID).
`npm run test:ci`: **238/238 PASS**. `git diff --check`: PASS.
Las pruebas de controles CI crean commits solo en repositorios temporales de fixtures;
no existe ningún commit nuevo en la rama de esta entrega.

Evidencia local fuera de Git:

- `/private/tmp/rlvo-web-fase-d-worker-final.log`.
- `/private/tmp/rlvo-web-fase-d-ci.log`.
- `/private/tmp/rlvo-web-fase-d-build.log`, `rlvo-web-fase-d-check.log`.
- `/private/tmp/rlvo-web-fase-d-dry-run.log`, `rlvo-web-fase-d-visual.log`.
- `qa/share-links-w2/visual.json` y ocho capturas en este worktree (ignorados por Git).

El primer intento HTTP falló por `listen EPERM` del sandbox y se repitió con permisos
para loopback. La primera prueba visual no encontró Chromium en la caché por defecto;
se repitió con la instalación exacta existente, sin descargar navegadores.
Las pruebas usan respuestas y datos sintéticos; no contactan backend ni Images reales.

## Procedimiento preparado: propietario, tras autorización

Estos pasos **no se ejecutaron** contra servicios alojados. No constituyen autorización.
La revisión administrativa de Access y el inventario remoto no se pueden sustituir por
pruebas locales ni por el verificador HTTP.

### 1. Preparar la operación y el inventario privado

1. Revisar esta entrega; commit/PR/merge y autorización temporal de controles críticos
   de CI son pasos posteriores separados. No se debilitó la política CI existente.
   Antes del despliegue, usar un SHA aprobado, checks requeridos en verde y worktree limpio.
2. Autorizar una ventana exclusiva para `rlvo-share-links-staging` y las dos aplicaciones
   Access descritas abajo. Registrar versión y deployment actuales para rollback.
3. Con la cuenta correcta, revisar el inventario vigente sin leer valores de secretos:
   cuenta con SHA-256 `36da4df1ff8cc46833e102c0f192ea896c2259575bbe60ff013404d30bdca4fc`,
   Worker existente, Access sobre todo el host, lista completa de excepciones, rutas y
   dominios vacíos, workers.dev activo, previews y observability apagados.
4. Confirmar valores efectivos: `SHARE_LINKS_ENABLED=true`, `SHARE_LINKS_ENV=staging`,
   origen aprobado y `SHARE_OG_ENABLED=false`. No cambiar flags para pasar un guard.
   Confirmar secreto `SHARE_PREVIEW_KEY_CURRENT` por nombre; no recrearlo ni transportarlo.
5. Guardar fuera de Git, con permiso 0600, un JSON de configuración Wrangler que represente
   **ese inventario**, sin secretos. No es la respuesta cruda de la API de Cloudflare.
   Debe incluir `name`, `account_id`, `main` actual, `compatibility_date`, `workers_dev`,
   `preview_urls`, `observability`, `assets`, `vars` y, solo si existe, `images`.
   Para `assets`, conservar ASSETS, `not_found_handling:none`,
   `html_handling:drop-trailing-slash` y `run_worker_first:true`.
   Las vars requeridas son `SHARE_LINKS_ENABLED`, `SHARE_LINKS_ENV`,
   `SHARE_LINKS_PUBLIC_ORIGIN`, `SHARE_PREVIEW_URL` y `SHARE_OG_ENABLED`. Se admiten
   además las tres identidades si ya existen y `SHARE_OG_SOURCE_URL` si existe; nunca claves de preview/OG en vars.
   Si la entrada actual es una sesión `entry.ts`, se registra ese main, sin reutilizarla.
   Si hay IMAGES, registrar `{"binding":"IMAGES"}` (o su opción local `remote:false`).
   Ante cualquier otra propiedad/binding/variable, detenerse y revisar el contrato.
6. Revisar que la copia representa el remoto y el estado no cambió antes de publicar.
   Una copia local antigua no prueba la vigencia del inventario.

### 2. Generar y revisar la configuración concreta

Desde el worktree aprobado, con Node 22.21.1, npm 10.9.4 y dependencias desde lock:

```sh
npm run build
node scripts/share-links/prepare-staging-assets.mjs
node --experimental-strip-types scripts/share-links/prepare-associations-staging.mjs /RUTA/PRIVADA/staging-current.json
node --experimental-strip-types scripts/share-links/prepare-associations-staging.mjs --check /RUTA/PRIVADA/staging-current.json
```

La salida ignorada y 0600 es
`.wrangler/share-links-associations-deploy/wrangler.jsonc`.
Solo cambia main a `../../worker/staging.ts`, ajusta la ruta del paquete ASSETS revisado
y añade las tres identidades aprobadas. Preserva cuenta, flags, endpoints, ingreso,
previews, observability y binding IMAGES existente. No añade IMAGES si no estaba.
No conserva un manifiesto OG de sesión en el bundle.
No sobreescribe una salida preexistente: usar un worktree nuevo para otra operación.

Los pins de cuenta y endpoint de la CLI están compilados. Los parámetros sintéticos
solo se usan mediante imports de módulo en pruebas; no son opciones de CLI ni bindings.
La salida informa `LOCAL_ONLY`, `hostedPreflight:REQUIRED_NOT_PERFORMED` y
`deploymentAuthorized:false`. No imprime cuenta, endpoint ni secretos.

No usar el materializador V1 anterior como configuración final si el inventario conserva
bindings/vars OG: su plantilla mínima los retiraría. No usar `--keep-vars` ni overrides.

Revisar el diff concreto frente al inventario y crear el bundle:

```sh
WRANGLER_SEND_METRICS=false WRANGLER_SEND_ERROR_REPORTS=false ./node_modules/.bin/wrangler deploy --dry-run --config .wrangler/share-links-associations-deploy/wrangler.jsonc --outdir .wrangler/share-links-associations-deploy/bundle
```

El [dry-run de Wrangler](https://developers.cloudflare.com/workers/wrangler/commands/#deploy)
compila sin publicar. Revisar que la entrada es `staging.ts`, que no hay secretos,
fixtures de sesión, imports de tests ni rutas de máquina dentro del código compilado.
La configuración privada sí contiene rutas relativas y metadatos de cuenta/backend;
no adjuntarla al informe ni incorporarla a Git.

### 3. Desplegar primero, conservar Access y después abrir solo los archivos

Una vez aprobados SHA, configuración, inventario, bundle y rollback:

```sh
node --experimental-strip-types scripts/share-links/prepare-associations-staging.mjs --check /RUTA/PRIVADA/staging-current.json
./node_modules/.bin/wrangler deploy --config .wrangler/share-links-associations-deploy/wrangler.jsonc
```

No ejecutar `secret put`, crear Worker, activar OG ni tocar PROD.
Registrar versión/deployment nuevos y comparar el inventario efectivo con el anterior.
Access debe seguir protegiendo el host. Un fallo o resultado ambiguo detiene la operación;
no repetir el deploy por suposición.

### 4. Cloudflare Access: instrucciones exactas

En Cloudflare One → Access controls → Applications → Add an application → Self-hosted,
crear **dos aplicaciones nuevas**, una por archivo. Conservar `rlvo-share-links-staging`
y sus políticas como aplicación protectora del host completo.

Aplicación iOS:

- Nombre: `rlvo-staging-association-ios`.
- Public hostname completo:
  `rlvo-share-links-staging.enriquemaciaslpz.workers.dev`.
- Path: `/.well-known/apple-app-site-association`.
- Destino final mostrado:
  `rlvo-share-links-staging.enriquemaciaslpz.workers.dev/.well-known/apple-app-site-association`.
- Política nueva: `bypass-rlvo-staging-association-ios`.
- Action: **Bypass**. Include → **Everyone**. Sin Require, Exclude ni identidad.

Aplicación Android:

- Nombre: `rlvo-staging-association-android`.
- Mismo hostname.
- Path: `/.well-known/assetlinks.json`.
- Destino final mostrado:
  `rlvo-share-links-staging.enriquemaciaslpz.workers.dev/.well-known/assetlinks.json`.
- Política nueva: `bypass-rlvo-staging-association-android`.
- Action: **Bypass**. Include → **Everyone**. Sin Require, Exclude ni identidad.

Si el panel separa subdominio/dominio/path, verificar el destino completo renderizado
antes de guardar. Sin asteriscos, sin barra final y sin scheme en el campo de hostname.
La sesión no participa en Bypass; no añadir una regla de identidad ni reutilizar
`bypass-fixture-og7d`. No cambiar aplicaciones de fixtures existentes durante esta fase.

La documentación de [rutas de Access](https://developers.cloudflare.com/cloudflare-one/access-controls/policies/app-paths/)
indica que la ruta más específica prevalece sobre la aplicación padre. Una ruta también
alcanza subrutas por herencia: el Worker las rechaza con 404. Access por sí solo no ofrece
una garantía de coincidencia exclusivamente con un archivo.
El patrón [Bypass con Include Everyone](https://developers.cloudflare.com/cloudflare-one/access-controls/policies/#bypass)
no exige identidad.

Revisar administrativamente que las únicas excepciones **nuevas** son esos dos destinos:
ningún bypass de `/.well-known/*`, `/p/*`, `/u/*`, hostname completo o comodines de dominio.
Inventariar también todas las excepciones previas. La matriz HTTP demuestra ejemplos de
no exposición, pero un 404 no demuestra que Access esté aplicado: podría ser el Worker
rechazando una ruta bajo un bypass demasiado amplio.

### 5. Verificación posterior y criterio de aceptación

Sin cookies, service token, Authorization ni login, y sin seguir redirects:

```sh
node scripts/share-links/verify-associations-http.mjs
```

El verificador fija el hostname de STAGING y rechaza argumentos/hosts alternativos.
Comprueba 25 peticiones: cuerpos exactos GET, HEAD y cabeceras, POST/PUT/DELETE 405,
subrutas 404, rutas vecinas sin contenido público y protección Access en raíz, robots,
favicon, publicación y perfil sintéticos. Esas rutas protegidas deben responder 302 a
un host `*.cloudflareaccess.com` con ruta de login Access; una respuesta directa es fallo.
Los dos archivos no deben llevar `Location`, `Set-Cookie` ni `Vary`.
No se ha ejecutado este comando contra STAGING en esta fase.

Además, con la sesión Access del propietario, validar `/p` y `/u` con los tokens sintéticos
aprobados: comportamiento previo, HEAD, `no-store`, `noindex` y sin cookies del Worker.
OG revisionado sigue 404; las páginas conservan la imagen de marca.
Las cookies de la capa Access en páginas protegidas se distinguen de las del Worker;
los documentos públicos de asociación deben quedar completamente libres de cookies.

Cuando se autoricen las comprobaciones de terceros:

```sh
H=https://rlvo-share-links-staging.enriquemaciaslpz.workers.dev
curl --fail-with-body -sS "https://app-site-association.cdn-apple.com/a/v1/rlvo-share-links-staging.enriquemaciaslpz.workers.dev"
curl --fail-with-body -sS "https://digitalassetlinks.googleapis.com/v1/statements:list?source.web.site=$H&relation=delegate_permission/common.handle_all_urls"
```

Comparar identidad y contenido de Apple; Google debe devolver relación, paquete y huella
aprobados sin errores de obtención. No seguir redirecciones para disimular problemas.
La CDN de Apple puede conservar contenido anterior. Estas consultas no prueban por sí
solas la apertura desde un dispositivo.
Validación móvil pendiente: build iOS con firma válida, entitlements y build Android
release firmado con el keystore privado. No leer ni mover el keystore o su contraseña
para desplegar estos archivos. Actualización del propietario (2026-12-08): iPhone 14 Plus con Release STAGING
instalada, certificado Apple Development vigente, perfil regenerado y Associated Domains;
Redmi 12 con APK Release firmado por el keystore privado STAGING. Ambas apps arrancan.
Las identidades permanecen vigentes y OG desactivado. La apertura HTTPS real sigue pendiente.

### 6. Rollback y cierre

Ante exposición, cambio de flags o error de asociación: retirar únicamente las dos nuevas
aplicaciones/políticas Bypass y confirmar que el host vuelve a exigir Access. Restaurar
la versión/configuración previa inventariada si el nuevo Worker es la causa; no desplegar
la base cerrada como rollback automático porque altera flag e ingreso. El rollback requiere
la autorización de la ventana y se comprueba de nuevo por inventario y HTTP.

No tocar `bypass-fixture-og7d`, PROD, DNS, Supabase ni secretos. Eliminar material privado
de la sesión solo al terminar la operación y según decisión del propietario. Conservar
versión, fecha y evidencia sanitizada; documentar el estado efectivo final.

## Límites de esta entrega

La implementación queda lista para revisión y autorización del procedimiento. No se
materializó un inventario real ni se aprobó una configuración remota por inferencia.
Access real, CDN Apple, Digital Asset Links de Google y apertura móvil quedan pendientes
de la ejecución autorizada del propietario. Los 23 pendientes jurídicos preexistentes
no se modificaron; este cambio no autoriza publicación pública de Share Links ni PROD.
