# Pinup

App para estudiantes universitarios que organiza la mesada del mes.

- Cuenta con usuario y contraseña, y un PIN de 4 números para entrar rápido.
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
