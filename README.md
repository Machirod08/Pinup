# Pinup

App para estudiantes universitarios que organiza la mesada del mes.

- Inicio de sesión con Google o con correo y contraseña (WorkOS AuthKit), y un PIN de 4 números para entrar rápido.
- Los datos de cada usuario se guardan en Supabase: se ven igual en cualquier dispositivo.
- Módulos de gasto con un monto cada uno. Arrancan con cinco (Estudios, Transporte, Comida, Fiesta y Personal), pero el usuario los puede renombrar, cambiarles color e ícono, quitarlos (sus gastos pasan a otro módulo) o agregar los suyos, hasta 12. Se guardan dentro de su configuración (`cfg.mods`). Lo no asignado queda como ahorro.
- Pestaña Recibos: con la cámara del celular o subiendo una captura, Pinup lee el monto, el lugar y la fecha (el texto se lee dentro del dispositivo con Tesseract; la imagen no se guarda ni se envía). Después de cada foto se elige a qué sección pertenece y el gasto se suma al instante.
- También se pueden ingresar a mano los gastos y la mesada; los gastos fijos apartan su dinero.
- Avisa antes de pasarte del límite de un módulo.

## Estructura

| Ruta | Qué es |
|---|---|
| `index.html` | La app web completa (es lo que publica Vercel) |
| `android/` | App nativa Android (envoltorio antiguo que leía SMS; la web ya no usa esa conexión) |
| `pantallas/` | Capturas de la creación de cuenta y PIN |

## Cuentas y base de datos

| Pieza | Dónde | Qué hace |
|---|---|---|
| WorkOS AuthKit (Staging) | `client_01M9X1CDBJC7QM1CMS8A07C8TJ` | Página de inicio de sesión con Google o correo y contraseña |
| Supabase, proyecto `pinup` | tablas `profiles`, `login_events` y `user_docs`; vista `usuarios_inscritos` | Usuarios inscritos, historial de inicios de sesión y sus datos (mesada, movimientos, fijos, PIN cifrado) |
| Supabase Edge Function `pinup-api` | `supabase/functions/pinup-api` | Verifica el token de WorkOS y lee o escribe solo los datos de ese usuario |

Las tablas tienen RLS activo y ningún permiso para el navegador: solo la función (con la llave de servicio) puede tocarlas. El inicio de sesión en la nube funciona en `https://pinup-three.vercel.app` y en `http://localhost:5178`; en cualquier otra dirección Pinup usa la cuenta local de antes.

## Mapa de la zona y bolsillo

- **Universidades:** Los Andes, Javeriana, La Sabana, El Rosario, El Bosque y Externado. Cada usuario elige la suya al entrar (se guarda en `profiles.university`).
- **Zona habilitada:** por ahora el mapa solo funciona para Los Andes: todos los lugares a 1,5 km o menos de la glorieta de la Calle 19 con Carrera 3 (590 para comer, 160 parqueaderos y 5 gasolineras). Las demás universidades ven «Pendiente para pronta habilitación». Para habilitar otra, se agrega su punto y radio en `MAPZ` (index.html) y sus lugares en la tabla `places`.
- **Precios de referencia:** gasolina con el precio del Ministerio de Minas para Bogotá (columna `price_ref`, se actualiza cada mes) y el tope de parqueaderos del Decreto 026 de 2026 ($230/min carro, $161/min moto). La comida usa lo que reportan los estudiantes.
- **Comentarios:** cada estudiante puede dejar estrellas, precio y un comentario de hasta 240 caracteres (`place_reviews.comment`); se muestran sin nombre. Cada lugar enlaza a sus reseñas en Google Maps (solo enlace: Pinup no copia datos de Google).
- **Mapa:** restaurantes, gasolineras y parqueaderos cerca de cada universidad (893 lugares de OpenStreetMap, en `supabase/seed/places.json` y la tabla `places`). Se ordenan por cercanía, mejor precio o mejor calidad, y se filtran por descuento o tarjeta de sellos.
- **Precios y calidad:** los reportan los estudiantes (`place_reviews`, vista `place_stats`). El dueño puede fijar un precio de referencia (`price_ref`), un descuento (`discount`) y sus días (`discount_days`) desde el Table Editor de Supabase.
- **Bolsillo:** tarjetas de sellos (`loyalty_cards`, `loyalty_events`). Un sello por día y tienda; con 10 sellos, un pedido gratis. Solo se sella con el PIN de la tienda, que se guarda cifrado (PBKDF2) y que nunca va en la app. Tras 5 PIN errados la tarjeta se bloquea 15 minutos.
- **Librerías incluidas:** el inicio de sesión (authkit-js 0.20.5) y el mapa (Leaflet 1.9.4) vienen en `vendor/` (licencias en `vendor/LICENSES.txt`), así la app no depende de que un CDN abra. Si fallan, se usa jsDelivr como respaldo.
- **Si alguien no puede entrar:** la pantalla de entrada avisa cuando Pinup se abre dentro de otra app (la app de Google, WhatsApp, Instagram, la app de Claude), donde Google puede bloquear el inicio de sesión, con botones para copiar el link o abrirlo en Safari o Chrome. Muestra «Reintentar» y «Entrar de nuevo» si algo se queda cargando, y cada llamada a la nube se reintenta 2 veces si el internet se cae un momento (menos los sellos).
- **PIN:** se pide al volver a abrir Pinup con la sesión guardada. Justo después de entrar con Google o con correo no se pide otra vez. «¿Olvidaste tu PIN o no eres tú?» cierra la sesión; al volver a entrar se crea un PIN nuevo, y si la página se recarga antes de terminarlo, lo vuelve a pedir.

Datos de lugares © colaboradores de OpenStreetMap (licencia ODbL).
