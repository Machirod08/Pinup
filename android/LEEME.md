# Pinup para Android

App nativa que usa la misma interfaz de `../index.html` y además se conecta a los SMS del celular:

- **Los cobros se guardan solos.** Cuando llega un SMS de compra, pago o retiro, Pinup lo guarda en su módulo sin registrarlo a mano. Si la app está cerrada, el SMS queda en cola y entra apenas abres Pinup.
- **Las transferencias recibidas suben tu dinero.** Un SMS de "recibiste", abono o consignación se suma a tu dinero disponible del mes.
- **Avisa al instante.** La notificación dice en qué módulo cayó el cobro, si te pasaste del límite, si el módulo va en 80% o más, o cuánto recibiste.
- **Se pone al día al abrir.** Cada vez que entras con tu PIN, Pinup revisa la bandeja de SMS desde la última vez y guarda lo que falte, sin duplicar.

## Archivos

| Archivo | Qué hace |
|---|---|
| `app/src/main/java/co/pinup/app/MainActivity.kt` | Abre la interfaz en un WebView, pide permisos y entrega los SMS pendientes |
| `SmsReceiver.kt` | Recibe cada SMS nuevo y detecta si es un cobro o un ingreso |
| `SmsLogic.kt` | Reglas para sacar monto y comercio (las mismas de la interfaz) |
| `Notifier.kt` | Notificaciones de cobros, ingresos y límites |
| `Bridge.kt` | Funciones que la interfaz llama como `window.Android` |
| `Store.kt` | Cola de SMS y foto del presupuesto del mes |

La interfaz se copia de `../index.html` en cada compilación: si cambias la página web, la app la toma sola.

## Compilar

Con Android Studio: abre la carpeta `android` y usa **Build > Build APK(s)**.

Desde la terminal (requiere JDK 17 y Android SDK 35):

```
gradle assembleDebug
```

El APK queda en `app/build/outputs/apk/debug/app-debug.apk`. Cópialo al celular y ábrelo para instalarlo (hay que permitir "instalar apps de origen desconocido").

## Sobre Play Store

Google solo deja publicar apps con permiso de leer SMS si son la app de SMS predeterminada o caen en una excepción aprobada. Para uso personal o para repartir el APK a compañeros no hay problema; para la tienda haría falta pedir esa excepción o cambiar a leer notificaciones del banco.

## Sobre iPhone

Apple no permite que ninguna app lea los SMS. La alternativa es una automatización de Atajos que abre Pinup con el texto del SMS (`...#cobro=<texto>`); los pasos están en **Mi mesada > Conexión con tu banco**. Para eso Pinup debe estar publicado en su propia dirección web.
