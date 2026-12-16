# Pinup

App para estudiantes universitarios que organiza la mesada del mes.

- Inicio de sesión con Google o con correo y contraseña (WorkOS AuthKit), y un PIN de 4 números para entrar rápido.
- Los datos de cada usuario se guardan en Supabase: se ven igual en cualquier dispositivo.
- Cinco módulos con un monto cada uno: Estudios, Transporte, Comida, Fiesta y Personal. Lo no asignado queda como ahorro.
- Los cobros que llegan por SMS del banco se guardan solos en su módulo (app Android); las transferencias recibidas se suman al dinero disponible.
- Gastos en efectivo y la mesada se ingresan a mano; los gastos fijos apartan su dinero.
- Avisa antes de pasarte del límite de un módulo.

## Estructura

| Ruta | Qué es |
|---|---|
| `index.html` | La app web completa (es lo que publica Vercel) |
| `android/` | App nativa Android que lee los SMS (ver `android/LEEME.md`) |
| `pantallas/` | Capturas de la creación de cuenta y PIN |

## iPhone

Apple no deja leer SMS. Con la app publicada en Vercel, una automatización de Atajos puede abrir `https://<tu-dominio>/#cobro=<texto del SMS>` y Pinup lo guarda solo. Los pasos están en la app, en Mi mesada > Conexión con tu banco.

## Cuentas y base de datos

| Pieza | Dónde | Qué hace |
|---|---|---|
| WorkOS AuthKit (Staging) | `client_01M9X1CDBJC7QM1CMS8A07C8TJ` | Página de inicio de sesión con Google o correo y contraseña |
| Supabase, proyecto `pinup` | tablas `profiles`, `login_events` y `user_docs`; vista `usuarios_inscritos` | Usuarios inscritos, historial de inicios de sesión y sus datos (mesada, movimientos, fijos, PIN cifrado) |
| Supabase Edge Function `pinup-api` | `supabase/functions/pinup-api` | Verifica el token de WorkOS y lee o escribe solo los datos de ese usuario |

Las tablas tienen RLS activo y ningún permiso para el navegador: solo la función (con la llave de servicio) puede tocarlas. El inicio de sesión en la nube funciona en `https://pinup-three.vercel.app` y en `http://localhost:5178`; en cualquier otra dirección Pinup usa la cuenta local de antes.
