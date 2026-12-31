# Patalancha — documento de diseño

> **pato + avalancha.** Una bandada de patitos de goma baja por un tobogán de agua y crece hasta ser imparable. Enfrente, la Mugre.

Los anuncios enseñan un juego que luego no existe. Este sí: ese juego, jugable de verdad, libre, sin anuncios, sin compras y sin conexión.

![](img/lookdev-battle.jpg)

![](img/lookdev-landscape.jpg)

Estas imágenes no son bocetos: salen de `lookdev.html` (`npm run dev` → `/lookdev.html?shot=battle|skins|family|bosses`), con los módulos de `src/render/` que usa el juego. **Son el listón visual: el juego terminado tiene que verse igual o mejor.**

## 1. Pilares

1. **El anuncio, pero de verdad.** El nivel 1 es la escena del anuncio: fila de puertas `+1` a un lado, la horda al otro, y tú eliges cuánto apurar.
2. **Decidir, no sumar.** Una puerta `×2` contra una `+10` no es una decisión. Cada elección cuesta algo: tiempo, posición, disparos o patos.
3. **Todo revienta en espuma.** Cada acción tiene respuesta visual, sonora y táctil. Nadie sangra: la Mugre se deshace en burbujas y los patos caídos salen volando con un «¡cuac!».
4. **Nada que comprar, mirar ni enviar.** Ni una petición de red tras cargar. Todo se desbloquea jugando.

Público: de 5 a 99 años. Partidas de 40 a 75 s. Un pulgar basta.

## 2. Cómo se juega

La bandada avanza sola a 7 u/s y dispara sola. El jugador controla **tres cosas**:

| Acción | Táctil | Teclado | Mando | Ratón |
|---|---|---|---|---|
| Mover a los lados | arrastrar en cualquier punto (relativo, 1:1 con el canal) | ←/→ o A/D | stick izq. / cruceta | mover con botón pulsado |
| Formación | botones abajo a la izquierda | 1 / 2 / 3 (Q/E rota) | LB / RB | botones |
| ¡Avalancha! | botón grande abajo a la derecha | Espacio | A | botón |
| Pausa | botón arriba a la derecha | Esc / P | Start | botón |

**El unicornio elige.** La puerta que cuenta y el camino que se toma los decide un solo punto: el centro de la bandada. Ahí nada siempre el guía, un unicornio blanco con flotador azul, más grande que los patitos; si hay patosaurio, va montado en su lomo. Cuenta como uno más y no se puede perder antes que los demás. Desde 30 u antes, la puerta que se cruzaría ahora se enciende y crece, y las otras se apagan; con los carteles de los caminos, igual. Si no hay ninguna encendida, por ahí no se cruza ninguna.

### 2.1 Formaciones: la estrategia en vivo

| Formación | Forma | A favor | En contra |
|---|---|---|---|
| **Cuña** | redonda | equilibrada | — |
| **Línea** | ancho ×1,9, fondo ×0,5 | cubre el canal: más blancos a la vez, recoge más perlas | choca con todo; remolinos y cepillos hacen estragos |
| **Fila** | ancho ×0,45, fondo ×2 | cabe entre obstáculos, se mueve un 30 % más rápido, sus gotas atraviesan 1 enemigo más | si la horda llega, solo pelea la cabeza |

Cambiar tarda 0,35 s en recolocarse y tiene 0,6 s de recarga.

### 2.2 La cuenta y la fusión

- `N` es la suma de vida de la bandada. Hay cuerpos de dos tamaños: patito (1) y **patosaurio** (100), nuestro propio jefe. No hay tamaño intermedio.
- Siempre quedan entre 50 y 149 patitos: al llegar a 150, cien se funden en un patosaurio. 150 = 1 + 50, 230 = 1 + 130, 250 = 2 + 50, 460 = 4 + 60. Se cuenta de un vistazo y nunca va solo. Tope: 9.999.
- **Aparición.** Los cien patitos giran en espiral hacia un punto, «¡PLOP!», corona de agua y sale dando un salto, con un CUAC grave. La primera vez de cada partida, rótulo «¡Patosaurio!». Menos de un segundo, sin parar el juego ni perder el control; durante la fusión no se pierde ningún pato.
- **Aspecto.** Un jefe, no un pato ampliado: modelo propio, unas 4,5 veces más alto que un patito, corona, cejas decididas y pecho hinchado. Lleva siempre el aspecto elegido. Mira hacia donde vas, se bambolea con peso y deja estela ancha. Nunca tapa los números de las puertas ni los avisos del jefe enemigo.
- **Disparo.** Lanza bolas de agua en vez de gotas. Cada bola reúne el daño de varias gotas y atraviesa enemigos hasta gastarlo: el daño total de la bandada no cambia, solo cómo se ve (y hay menos gotas que dibujar).
- **Herido** pierde vida y encoge un poco. Las puertas y los golpes sueltos se llevan antes a los patitos. Si no queda ninguno y llega al 50 %, se deshace en patitos.
- Así hay como mucho 149 patitos y el rendimiento no depende de `N`.

### 2.3 Puertas (películas de jabón)

Deciden por el **centro** de la bandada. En una pareja solo cuenta una.

| Tipo | Ejemplo | Regla |
|---|---|---|
| Suma / multiplica | `+12`, `×2` | azul |
| Resta / divide | `−20`, `÷2` | roja |
| **Cargable** | `−15 → +30` | cada gota que recibe sube el número (1 por cada `per` impactos). Cambia de rojo a azul al cruzar el 0. Dispararle es no disparar a la horda |
| **Móvil** | `×3` que va y viene | sinusoide: `amp`, `period` |
| **Mejora** | 💧 cadencia +20 %, 🎯 alcance +20 %, 💥 daño +1, ➹ atravesar +1 | dorada; dura todo el nivel |
| **Oficio** | bombero, paraguas, silbato | dorada; ver abajo |
| **Arma** | manguera, globos… | morada con el dibujo del arma; ver §2.9 |

**Oficios** (máx. 3 de cada uno; van en cabeza y se distinguen por su accesorio):
- **Bombero:** cada 3 s lanza una bomba de baño pequeña (radio 2, daño 8) al grupo más denso a menos de 18 u; tarda 0,7 s en caer. Como mucho dos, que se turnan.
- **Paraguas:** absorbe 15 de daño; se regenera tras 4 s sin recibir golpes.
- **Silbato:** frena un 25 % a los enemigos a menos de 8 u (dos: 40 %, tres: 50 %).

### 2.4 Cosas en el canal

| Cosa | Regla |
|---|---|
| **Bomba de baño** | vida escrita encima. Al romperla: radio 4, daño 40 a la Mugre y **1 de cada 4 patos** dentro del radio sale volando. Encadena con otras |
| **Remolino** (sumidero) | atrae hacia su centro en 3 u; el centro (0,7 u) se traga patos |
| **Cepillo giratorio** | gira; quita 1 de vida cada 0,1 s a cada cuerpo que toca |
| **Pastilla de jabón** | bloque que tapa parte del canal; se rompe a disparos |
| **Caja de juguetes** | se rompe a disparos y suelta patos, perlas o una mejora |
| **Compuerta** | retiene a una horda hasta que la bandada llega a `openAt` |
| **Perlas** | la moneda. Se recogen al pasar |

### 2.5 ¡Avalancha!

El medidor se llena con la vida de la Mugre eliminada (base 100, +15 por cada uso). Al soltarla, una ola de espuma de lado a lado barre 30 u por delante: daño 30, empuja, revienta bombas y carga puertas. La bandada es invulnerable 1,5 s. Guardarla para el momento justo es media partida.

### 2.6 Tácticas: la estrategia antes de jugar

Se eligen antes del nivel. Primer hueco desde el nivel 3; segundo desde el 9. Todas tienen contrapartida:

| Táctica | A favor | En contra |
|---|---|---|
| Madrugadores | empiezas con +10 patos | −10 % de cadencia |
| Buena puntería | +30 % de alcance | −15 % de cadencia |
| Efervescencia | bombas de baño +40 % de radio | también para tus patos |
| Interés compuesto | las puertas `+` dan +1 por cada 20 patos | las `×` dan un pato menos por cada 10 |
| Patos kamikaze | el pato que cae explota (radio 1, daño 2) | los paraguas no funcionan |
| Bien agarrados | remolinos y cepillos hacen la mitad | te mueves un 15 % más lento |
| Ola perezosa | la Avalancha hace el doble | cuesta un 50 % más |
| Imán de perlas | +50 % de perlas, radio 3 u | la Mugre tiene +10 % de vida |

### 2.7 Final de nivel, estrellas y puntuación

La bandada salta por una **cascada** a una bañera de cristal: cuantos más patos, más sube el agua hasta las marcas de 1, 2 y 3 estrellas. Es la recompensa visual: 3–5 s, saltable con un toque.

- **Estrella 1:** llegar. **2 y 3:** patos finales ≥ `stars[0]` y `stars[1]` (los calcula el script de equilibrio, §6).
- **Puntos:** vida eliminada × 10 × combo; puerta buena +50; pato superviviente ×25; explosión múltiple `5·n²` (tope 2.000). Total × dificultad (0,7 / 1 / 1,5).
- **Combo:** sube 0,1 por enemigo hasta ×5; decae a los 1,5 s sin eliminar.
- **Perlas:** las recogidas + 10 por estrella nueva + puntos / 1.000.

**Dificultad** (por perfil): **Chapoteo** (Mugre ×0,7 y siempre queda al menos un pato: imposible perder; para peques), **Normal** y **Tormenta** (×1,4).

### 2.8 Saltos y caminos

Un nivel no es una recta: a mitad de partida pasa algo grande. Dos piezas, que se combinan:

**El salto.** El canal se corta y la bandada cae, vuela o se desliza de 1,5 a 3 s hasta el siguiente tramo. Es un respiro y un espectáculo: nadie muere en el aire, se sigue controlando a los lados y hay perlas flotando que recoger. Al aterrizar, una corona de agua levanta la espuma y revienta los Pringues que hubiera a menos de 4 u. La cámara acompaña: baja detrás de los patos, se abre y vuelve a su sitio sin cortes. Cada mundo tiene el suyo:

| Mundo | Salto | Qué se ve |
|---|---|---|
| 1 Bañera | **La Gran Cascada** | el canal termina en un borde y los patos caen aleteando entre cortinas de agua |
| 2 Cocina | **La Cucharapulta** | una cuchara gigante se carga bajo la bandada y la lanza por encima de una horda, que mira hacia arriba |
| 3 Piscina | **El Tubo** | tobogán de tubo translúcido con anillos de neón; se sube por las paredes al girar |
| 4 Alcantarilla | **Las Tuberías** | remolino que se traga a la bandada y la escupe por otra boca, a chorro |

**La bifurcación.** Un islote parte el canal en dos (tres en el mundo 4). Carteles grandes, visibles 25 u antes, enseñan con dibujos lo que hay en cada lado, sin texto. Se entra por donde vaya el centro de la bandada; el islote empuja, nunca mata. Los caminos no son «bueno y malo», son distintos:

- **tranquilo o valiente:** pocas puertas y pocos enemigos, o una horda enorme con un `×3` al final;
- **de forma:** uno estrecho con cepillos (pide Fila) y otro ancho con mucha masa (pide Línea);
- **de premio:** oficio o mejora a un lado, patos al otro;
- **sorpresa** `?`: rara, siempre divertida y nunca un castigo.

Lo normal es que la bifurcación acabe en un salto: **dos cascadas, y eliges por cuál tirarte.** El camino que no se toma se ve alejarse, con su contenido, para dar ganas de repetir.

- El mapa marca con dos puntitos los caminos ya recorridos de cada nivel; la medalla «Exploradora» pide recorrerlos todos.
- En la simulación, `{ t: 'fork'; s; length; paths: Item[][]; signs: Sign[] }` y `{ t: 'leap'; s; kind }`. Solo existen los objetos del camino elegido; el otro es decorado.
- Equilibrio: el experto debe ganar por **cualquiera** de los caminos y acabar con una diferencia de patos menor del 35 % entre ellos; ninguno puede ser siempre el mejor. El cartel azul cumple lo que promete: el robot torpe nunca gana menos por él que por el naranja (24 partidas por cada lado, con un margen de 2).
- Reparto: salto en todos los niveles sin jefe, desde el 1; bifurcaciones desde el 2. En el río sin fin, las que traiga cada tramo.

### 2.9 Armas

La gotita es el disparo de siempre. Un **arma** la sustituye durante 12 s y luego se acaba. Se recogen en el canal, en puertas moradas (a menudo dos distintas, a elegir) o en cajas de juguetes, y disparan solas: ni un botón más. Solo se lleva una; coger otra la cambia, y **repetir la misma la sube a nivel 2** (más grande, +50 % de daño, y el tiempo vuelve a empezar).

Son juguetes de baño, no armas de verdad. Cada una debe reconocerse por su silueta y su sonido, y ser la mejor en algo y floja en otra cosa:

| Arma | Qué hace | Brilla contra | Floja contra |
|---|---|---|---|
| **Manguera** | chorro continuo y recto que lo atraviesa todo | Grandullones y jefes, hordas en fila | hordas anchas: hay que barrer con el dedo |
| **Globos de agua** | vuelan en arco y revientan en radio 2,2 | montones apretados, lo que hay tras una pastilla de jabón | lo que ya está encima: caen lejos |
| **Pastilla rebotona** | jabón que resbala, rebota en los bordes y tumba lo que toca, hasta 12 golpes | hordas anchas en canal estrecho | Grandullones: les hace cosquillas |
| **Pompas** | encierran bichos y se los llevan flotando; a un Grandullón lo frenan a la mitad | Costras (la pompa no nota su coraza), emergencias de cerca | jefes: no caben en una pompa |
| **Patos torpedo** | patitos de cuerda que buscan solos al más grande y explotan (radio 2) | Grandullones, puntos débiles de jefe | hordas de bichos pequeños: llegan pocos |
| **Secador** | ráfaga ancha y corta que empuja hacia atrás y despeina | ganar tiempo: frena una horda entera | matar: hace poco daño |

- **Medida del equilibrio:** en lo suyo, 1,6 veces la gotita; en lo que no, 0,7. Ninguna es siempre la mejor, y coger la que no toca no debe hacer perder el nivel.
- **El patosaurio** (§2.2) lleva la versión gigante: chorro doble, globo enorme, torpedo con corona.
- **En pantalla:** la bandada lleva el arma encima (los patitos con manguera, casco de torpedo…) y junto al contador hay un icono con un aro que se vacía. Los 2 últimos segundos parpadea.
- **Se aprenden de una en una:** globos en el nivel 2, pastilla en el 3, manguera en el 4 (justo antes del Grandullón) y pompas en el 5; el 6 deja elegir manguera o globos antes de Don Tapón. Torpedos en el 7, secador en el 8. Desde el 9 se mezclan.
- **Con la Avalancha** no compiten: esa sigue siendo el gran botón.

### 2.10 El jacuzzi y el tobogán

**El jacuzzi: descansar o disparar.** Una poza redonda de burbujas que ocupa la mitad del canal, a un lado. El pato que entra **se relaja: cierra los ojos, sube y baja con las burbujas y no dispara**. A cambio, la bandada crece mientras está dentro y el patosaurio se cura entero.

- Quien queda fuera sigue disparando, así que la formación decide: en Fila entran todos y crece más; en Línea, media bandada se baña y la otra media vigila.
- Largo de 10 a 14 u (unos 2 s). Bañarse entero da entre un 15 y un 30 % de patos, como una puerta buena, con un tope de 60. El número sube a la vista, de uno en uno y con un «plin» cada vez más agudo.
- Siempre hay algo que lo pone difícil: una horda que llega de frente, o una puerta o un arma en el otro lado. Un jacuzzi sin dilema es solo un regalo, y eso queda para justo antes de un jefe.
- A la Mugre el agua caliente la ablanda: dentro recibe el doble de daño. Un jacuzzi lleno de bichos es para disparar, no para bañarse.
- El arma no gasta su tiempo mientras se está dentro, y la Avalancha se puede soltar igual.
- Cada mundo tiene el suyo: burbujas en La Bañera, una olla que hierve a fuego lento en La Cocina, el jacuzzi de verdad con luces en La Piscina y un géiser en La Alcantarilla.
- En la llegada, si se consiguen las tres estrellas, la bañera de cristal **enciende los chorros** y los patos se quedan en remojo.

**El tobogán: bajar a otro mundo.** Una bajada larga (20–25 s) al doble de velocidad, con las paredes altas y curvas cerradas. No hay Mugre ni disparos y **no se puede perder**: es el premio. Se juega con el mismo dedo.

- Al moverse a un lado, la bandada sube por la pared. **Aros de colores** marcan la mejor trazada: cada uno da patos y perlas, y encadenarlos sin fallar sube el premio. Fallar solo corta la cadena.
- Dos o tres veces el tubo se divide y se elige boca: una con aros difíciles y dorados, otra con muchos fáciles.
- Chorros laterales que empujan, tramos de tubo cerrado con luces que pasan, y al final un salto y un planchazo que vacía media piscina.
- **Cuándo sale.** La primera vez, al vencer a Don Tapón: era el tapón, y al soltarse, todo se va por el desagüe hasta La Cocina. Después, tras cada jefe y en la **última casilla de cada rango** del viaje: el tobogán es el camino al paisaje siguiente. También puede salir, corto (6–8 s), a mitad de un recorrido.
- Premio: perlas, y plumas según los aros (de 10 a 30).
- No sustituye al salto de La Piscina (§2.8), que dura 2 s y es un respiro; este se juega.
- La simulación sigue siendo recta: las curvas y la inclinación son solo dibujo. Con movimiento reducido la cámara no se inclina y las curvas son suaves.


## 3. La Mugre

![](img/lookdev-grime.jpg)

Duerme hasta estar a 34 u; entonces avanza, y a menos de 10 u corrige hacia la bandada. **Al tocarse, vida contra vida, 1 a 1**, salvo los Pringues: hacen falta 3 para tumbar un pato, y por eso pueden venir a cientos.

| Id | Nombre | Vida | Vel. | Detalle |
|---|---|---|---|---|
| `gunk` | Pringue | 1 | 2,2 | va en masa; 1/3 de daño al tocar |
| `fluff` | Pelusa | 1 | 5 | zigzag; llega antes que los demás |
| `crust` | Costra | 12 | 1,4 | las gotas le hacen la mitad (mín. 0,5); bombas y avalancha, el doble |
| `mold` | Moho | 6 | 1,8 | al morir suelta 3 Pringues |
| `brute` | **Grandullón** | 60–900 | 1,2 | Pringue a escala 3–5 con la vida escrita. **Encoge al recibir daño** (escala ∝ ∛vida) y acelera hasta 2,4. En contacto muerde: 40 de vida por segundo, de ida y vuelta |

### Jefes

Cierran cada mundo. La bandada se detiene ante ellos y el combate es un duelo de esquivar y apuntar. Barra de vida arriba. **Todo ataque se anuncia 0,9 s antes** con una sombra o dibujo en el agua. Al bajar al 50 % cambian de fase. La muerte es la explosión más grande del mundo: cámara lenta 0,6 s, cadena de 5 bombas y lluvia de perlas. Entre ataques entran puertas y Pringues para rehacer la bandada.

| Mundo | Jefe | Ataques | Punto débil | Fase 2 |
|---|---|---|---|---|
| 1 Bañera | **Don Tapón** | *Cadenazo*: barre medio canal. *Sumidero*: remolino que arrastra (toca Fila) | la anilla, tras el cadenazo (daño ×2, 2 s) | dos remolinos a la vez |
| 2 Cocina | **Chef Grasa** | *Tapa*: bloquea los disparos del lado que cubre. *Aceitazo*: manchas que resbalan. *Tenedor*: pincha una columna | el lado sin tapa | se parte en dos mitades que se alternan |
| 3 Piscina | **Pelukraken** | *Trenzazo*: aplasta un carril de 3. *Enredo*: un ovillo que frena la bandada 2 s | la trenza clavada (deshacerla quita un 12 % de su vida) | dos trenzas: seguidas, o a la vez con pasillo en medio |
| 4 Alcantarilla | **El Gran Atasco** | *Trasto*: lata, calcetín o cepillo, que se le puede devolver. *Riada* de Pringues. *Embestida* | la boca abierta (×2) | 3 fases: pierde los trastos, se enfada y se desatasca con una Avalancha |

#### Chef Grasa (nivel 12)

Una gota de aceite de freír, enorme, dorada y brillante, con gorro de cocinero y bigote de espuma, plantada en una **sartén que flota**. En una mano, la **tapa** de una olla; en la otra, un **tenedor** de dos metros. Es presumido y se ofende con facilidad: la gracia está en lo teatral, nunca en su tamaño.

**La idea del combate: donde se le puede dar es donde cae el golpe.** Don Tapón enseña a esquivar; este enseña a elegir lado.

- **La tapa** cubre siempre medio canal. Las gotas y bombas que llegan por ese lado rebotan con un *clonc* y no hacen nada. Se la cambia de mano a ratos, avisando 0,9 s antes: la tapa tiembla y su sombra cruza el agua.
- **El tenedor** cae en una columna de 2,6 de ancho, **siempre en el lado sin tapa** y donde esté la bandada en ese momento. Fuera de la columna no toca a nadie: basta con apartarse, o ir en Fila y hacerlo por poco. Se queda **clavado 2 s**, y mientras tira de él baja la tapa: se le puede dar por los dos lados y a daño ×2.
- **La tapa se abolla.** Cada golpe que para la deja peor (se ve en tres pasos) y al final sale despedida con un gong: 2 s con las manos vacías. Así, quien no entienda la tapa también avanza.
- **Con pocos patos**, menos de 150, las puertas que entran dan 40 más. En Marejada, no.
- **El aceitazo** deja dos manchas que duran 5 s. No quitan patos: sobre ellas la bandada patina y tarda en obedecer. Nunca tapan las dos salidas a la vez.
- **Refugio.** El lado de la tapa es seguro, pero allí no se le hace nada: sirve para esperar un golpe, no para ganar.

**Fase 2 (al 50 %).** Se parte en **dos mitades**, cada una con medio bigote, que comparten la barra de vida. Se turnan: una asoma y pelea, la otra se agacha bajo la tapa. Se cambian cada 3–4 s, y antes burbujea la que va a salir. El tenedor lo tiene siempre la que asoma.

**Final.** Las dos mitades se juntan de un tirón, el gorro sale volando, la sartén da la vuelta y revienta en una lluvia de perlas y palomitas.

**Dificultad.** Media de 45–60 s de combate con un jugador atento. En Chapoteo la tapa deja pasar la mitad del daño, para que nadie se quede atascado por no entenderla. El bot torpe, en Normal, gana entre el 35 y el 50 % de las veces.

#### Pelukraken (nivel 18)

Todo el pelo que se ha perdido en la piscina, junto y con muy mal despertar: una maraña enorme de color berenjena con **mechas que brillan en rosa y turquesa**, dos ojazos asomando bajo el flequillo, horquillas amarillas, unas gafas de bucear en la frente y un **gorrito de baño con flores** que le queda diminuto. Pelea con **trenzas**. Vive pendiente de su peinado, y la gracia está en eso: se atusa entre golpe y golpe.

**La idea del combate: no le pegues a él, deshazle las trenzas.** Don Tapón enseña a esquivar, Chef Grasa a elegir lado y este a **volver a donde acaba de caer el golpe**.

- **El trenzazo.** Se marca en el agua un carril de 3 de ancho, donde esté la bandada, y a los 0,9 s cae la trenza. Se queda **clavada 2,5 s** delante de los patos, tirando y temblando. Entonces hay que volver a ese carril y dispararle: con daño suficiente **se deshace en rizos**, él chilla «¡mi peinado!» y pierde un **12 % de su vida**. Si da tiempo a que la recoja, vuelve entera.
- **La maraña** amortigua: a la cabeza se le hace la mitad de daño. Se puede ganar sin entender las trenzas, pero se tarda.
- **Se va despeinando.** Cada 12 s de pelea, y antes si se le deshacen trenzas, da un paso más: mechones de punta, el gorrito resbala, lagrimones. En cada paso la maraña amortigua menos, para que ninguna pelea se eternice.
- **El enredo.** Lanza un ovillo con su sombra redonda (radio 2,2). Si pilla el centro de la bandada, durante 2 s se mueve a un tercio de velocidad y dispara menos. **Cambiar de formación lo sacude** y lo quita al momento. No hace daño por sí solo: el peligro es lo que viene después.
- **Entre golpes** entran puertas y Pringues, como siempre; con menos de 150 patos, las puertas dan 40 más.

**La entrada.** Se va la luz un momento, como en el nivel anterior. En lo oscuro se abren dos ojos bajo el agua, burbujas, y al volver la luz ya está ahí, con el gorrito puesto y saludando como una estrella.

**Fase 2 (al 50 %).** El gorrito sale disparado y el pelo se le pone de punta, como en un concierto. Las trenzas van de dos en dos y se alternan dos jugadas:
- **seguidas:** la segunda se marca donde hayas huido;
- **a la vez,** una a cada lado, con un pasillo de 2,8 en medio: es el momento de la Fila. Las dos quedan clavadas y se puede elegir cuál deshacer.

Un ovillo sale a veces justo antes, nunca durante.

**Final.** Se le deshacen todas las trenzas a la vez, da vueltas, desaparece en una nube gigante de espuma de champú y horquillas… y de la espuma sale flotando un pompón limpio, esponjoso y con un lazo, encantado de la vida. Lluvia de perlas.

**Dificultad.** De 50 a 65 s con un jugador atento. En Chapoteo las trenzas aguantan clavadas 4 s y la cabeza recibe el daño entero. El bot torpe, en Normal, gana entre el 30 y el 45 %. Quien deshace trenzas tiene que acabar bastante antes que quien solo dispara a la cabeza: se mide.

**Imagen.** Es lo más grande de la escena más oscura: se lee por sus mechas y por un borde de luz, no por el relleno. Tiene que costar como Chef Grasa. Las trenzas que no pelean se mecen a los lados, fuera del canal. Con «menos movimiento», sin temblores y con un fundido en vez del apagón.

**Antes de llegar,** el nivel repasa el mundo: puertas que se mueven, un remolino que empuja, un estrechamiento corto y, justo antes, elegir entre manguera y torpedos.

#### El Gran Atasco (nivel 24)

El culpable de todo. Una mole de Mugre **encajada en la boca de una tubería gigante**, con todo lo que se ha perdido por un desagüe pegado encima: latas, calcetines sin pareja, cepillos de dientes, tapones, un reloj de buzo, un patito de cuerda. No es malo: es un **coleccionista que no suelta nada**. «Lo que cae aquí es mío.» Cejas de estropajo, corona hecha con una lata y una boca enorme.

**La idea del combate: devuélvele sus cosas.** Don Tapón enseña a esquivar, Chef Grasa a elegir lado, Pelukraken a volver a donde cayó el golpe, y este, a **usar lo que te tira**.

- **El trasto.** Se arranca uno del cuerpo y lo lanza: sombra en el agua y, a los 0,9 s, cae. Se queda **flotando 5 s** delante de los patos y se le puede disparar. Con daño suficiente **sale rebotado, le da en la boca y le quita un 8 % de su vida** («¡mi lata!»). Si se hunde sin que nadie se lo devuelva, lo recoge y se lo vuelve a poner. Un aro en el agua cuenta lo que le queda. Cada trasto estorba a su manera:
  - **la lata** rueda despacio hacia la bandada por un carril de 2,6; de frente, tumba patos;
  - **el calcetín** cae estirado y tapa medio canal: para los disparos de ese lado;
  - **el cepillo** gira en su sitio, como los del nivel 9.
- **Los trastos que lleva encima son su armadura:** mientras tenga, el cuerpo recibe algo más de la mitad del daño (55 %). Se ve cuántos quedan. La Avalancha le hace daño, pero no devuelve trastos.
- **La riada.** Hincha los carrillos 0,9 s y suelta un chorro de Pringues por una calle durante 3 s. Con **la boca abierta recibe el doble**, pero el chorro para las gotas que van de frente: hay que darle desde el lado.
- **Entre golpes** entran puertas y Pringues, como siempre, aunque es tacaño: la buena da poco y la otra empieza muy en rojo. Con menos de 150 patos, dan 40 más.
- **Se planta más lejos** que los otros jefes, para que quede agua donde caigan sus cosas, y la cámara se aparta un poco. Si el patosaurio tapa un trasto, se vuelve medio transparente.

**Fase 2 (al 55 %): el enfado.** Se le caen los trastos que quedaran, no lanza más y se pone al rojo frambuesa. Ya no hay armadura, y aparece **la embestida:** se suelta de la tubería, la sombra cubre todo el canal menos un hueco de 2,8 (izquierda, centro o derecha) y a los 1,2 s pasa como un tren. Es el momento de la Fila. Al volver a su sitio se queda mareado 2 s, con estrellitas y la boca abierta.

**Fase 3 (al 20 %): ¡Patalancha!** La tubería cruje, el agua empuja por detrás y él se agarra al borde con uñas y dientes, sin atacar. El medidor de la Avalancha **se llena solo en 3 s** y el botón late: la ola lo desatasca de una vez. A quien no la suelte le sirven los disparos, aunque tarda más. El juego se acaba con el gesto que le da nombre. En la barra de vida, dos marcas: el enfado y el agarre.

**Final.** Sale disparado como el corcho de una botella, la tubería revienta en un géiser lima que se vuelve agua clara, y detrás aparecen **cientos de patitos perdidos** con sus farolillos. Él cae en un barquito de papel, pequeño y con su lata, y le dan un pato. Se lo queda. Le encanta.

**Después, la vuelta a casa.** El tobogán de este jefe va **hacia arriba**: el géiser devuelve a todos a La Bañera. La primera vez, al acabar, una escena corta que se puede saltar: la bañera de cristal del nivel 1, limpia, con sol, todos los patos dentro y el tuyo en medio. «La bañera está limpia. De momento.» Debajo, los créditos (quién lo ha hecho, las fuentes, el código) y dos botones: *Seguir el viaje* y *El río sin fin*.

**Dificultad.** De 60 a 75 s con un jugador atento. En Chapoteo los trastos flotan 8 s, no hay armadura, se agarra ya al 40 % y la ola sale sola 2 s después de llenarse: se gana hasta sin tocar la pantalla. El bot torpe, en Normal, gana entre el 25 y el 40 %. Quien devuelve trastos acaba al menos un 25 % antes que quien solo dispara: se mide.

**Antes de llegar,** el nivel pasa revista: una bifurcación de tres, un géiser y, a elegir, dos armas cualesquiera.

## 4. Mundos, niveles y modos

Cada mundo es un `WorldLook` (cielo, niebla, sol, agua, mar, bordes) más su decorado. Mismo código, ambiente muy distinto.

| | Mundo | Ambiente | Agua / borde | Decorado |
|---|---|---|---|---|
| 1 | **La Bañera** | mañana luminosa | turquesa / flotador blanco y rojo | jabones, botes, esponjas, flotadores, montes de espuma |
| 2 | **La Cocina** | atardecer cálido de cobre | verde menta jabonosa / limón y blanco | torres de platos, tazas, limones, estropajos, cucharones |
| 3 | **La Piscina** | noche de neón | azul eléctrico que brilla / cian y magenta emisivos | flamencos y rosquillas hinchables, palmeras, guirnaldas de luces |
| 4 | **La Alcantarilla** | caramelo tóxico, nunca feo | esmeralda oscura, y lima que brilla fuera / tubo de cobre | tuberías con chorros, setas que brillan, patitos perdidos, ojos que parpadean |

**6 niveles por mundo = 24.** Cada nivel presenta una idea y el siguiente la combina:

| N.º | Idea nueva | | N.º | Idea nueva |
|---|---|---|---|---|
| 1 | el anuncio: `+1` contra la horda tras la compuerta | | 13 | puertas móviles |
| 2 | bombas de baño | | 14 | silbato |
| 3 | parejas de puertas; primera táctica | | 15 | remolinos encadenados |
| 4 | Grandullón | | 16 | dos Grandullones y poco sitio |
| 5 | formaciones: remolinos | | 17 | el apagón: se va la luz y solo iluminan bombas, puertas y bandada |
| 6 | **Don Tapón** | | 18 | **Pelukraken** |
| 7 | Costras: las gotas no bastan | | 19 | Moho |
| 8 | puertas cargables | | 20 | laberinto de jabón |
| 9 | cepillos; segunda táctica | | 21 | la marea: más de 1.200 seguidos |
| 10 | bombero | | 22 | puertas malas que hay que convertir |
| 11 | Pelusas | | 23 | «Todo a la vez» |
| 12 | **Chef Grasa** | | 24 | **El Gran Atasco** |

**Otros modos:** **La ola del día** (§4.2) y **El río sin fin** (§4.3).

#### La Piscina

De noche, en la fiesta de un hotel. El canal cruza una piscina enorme y todo lo que se ve brilla: es el mundo más oscuro y el más colorido. **Lo importante siempre es lo más luminoso:** patos, Mugre y puertas se leen antes que el decorado, que se queda en siluetas con un borde de luz.

- **Agua:** azul eléctrico con focos sumergidos que laten despacio; el canal, un tono más claro que el mar. Reflejos alargados de cian y magenta.
- **Bordes:** corcho de calles de natación, en cian y magenta que se encienden por tramos cuando pasa la bandada.
- **Decorado:** flamencos y rosquillas hinchables, colchonetas, palmeras con bombillas, guirnaldas de luces cruzando de lado a lado, vasos con sombrilla, un trampolín, y al fondo la silueta del hotel con ventanas que se encienden y se apagan. Luna grande y pocas estrellas.
- **Pieza grande del cambio de canal: El Tubo** (§2.8), de plástico translúcido con anillos de neón que se encienden al paso.
- **Nada de luces de verdad:** todo es color que brilla. Tiene que costar lo mismo que La Cocina.
- **Destellos:** ninguno pasa de tres por segundo, y con «menos movimiento» no late nada.

#### La Alcantarilla

El sitio al que va a parar todo lo que se cuela por un desagüe, y de donde sale la Mugre. Tendría que dar repelús y resulta que es precioso: una **catedral de ladrillo morado** con tuberías de cobre como tubos de órgano, setas que alumbran y cascadas de un verde imposible. Es una tienda de caramelos a oscuras. Nada de desperdicios, bichos ni nada que huela.

- **Agua:** el canal, **esmeralda oscura y limpia**, porque sobre lima no se verían los patos. El lima fosforito es para lo de fuera: el mar, los chorros, la espuma y los brillos. Prueba obligada: en una captura en gris, patos, Mugre, puertas y agua se distinguen.
- **Bordes:** tubo de cobre con abrazaderas y, de vez en cuando, una válvula roja que gira al pasar.
- **Decorado:** arcos que se pierden en la niebla, tuberías que escupen chorros lima, setas grandes que se encienden cuando se acerca la bandada, ojos que parpadean en la boca de los tubos y se esconden, barquitos de papel, y arriba una rejilla por la que entra un rayo de sol.
- **Los patitos perdidos.** En repisas y barquitos hay patos sueltos, con un farolillo: son los que se fueron por el desagüe en todos los baños del mundo. Saludan al pasar. Son decorado, no se recogen: **quien los devuelve a casa es quien gana al jefe.**
- **Pieza grande del cambio de canal: Las Tuberías** (§2.8). El canal acaba en un remolino de cobre; los patos entran girando, se los ve pasar disparados por un tubo de cristal que hace un rizo en el aire, y salen por la boca de enfrente a chorro, de tres en tres: *pop, pop, pop*. A los lados se ven pasar otras bocas tapadas. Como en todos los saltos, se controla y hay perlas.
- **El jacuzzi de aquí es un géiser:** borbotea, y cuando los patos llevan un segundo dentro los levanta un palmo en una columna de espuma. Mismas reglas.
- **El Moho se viste para este mundo:** cuerpo morado, como el resto de la Mugre, y tres sombreros de seta coral con lunares blancos. En verde no se vería sobre esta agua.
- **Nada de luces de verdad**, y tiene que costar lo mismo que La Piscina.

**La bifurcación de tres.** Dos islotes y tres bocas: izquierda, centro y derecha. Azul es tranquilo y naranja, valiente, como siempre; la tercera es **morada con un `?`** y no enseña nada. Lo que hay dentro es fijo en cada nivel, raro y siempre divertido: una lluvia de perlas, un arma de nivel 2, un géiser enorme, una horda llena de bombas. Nunca un castigo, y nunca lo que más patos da: como mucho, lo mismo que la azul. El sitio de cada una cambia de un nivel a otro.

**Los niveles.** Cada uno enseña una cosa y el 23 las junta:

| N.º | Nombre | La idea | Qué se aprende |
|---|---|---|---|
| 19 | **Moho** | cada Moho que cae suelta 3 Pringues | matarlo lejos, o de golpe con una bomba. Si se lo lleva una pompa, no suelta nada (solo aquí: en los recorridos ya publicados sí los suelta, y no se tocan) |
| 20 | **El laberinto de jabón** | paredes de pastillas con huecos que hacen zigzag | elegir por dónde romper: abrir camino cuesta disparos, rodear cuesta tiempo. Los globos pasan por encima |
| 21 | **La marea** | más de 1.200 bichos en oleadas seguidas, sin hueco entre una y otra | guardar la Avalancha y el arma para la segunda mitad. Nunca más de 700 a la vez en pantalla |
| 22 | **Del revés** | casi todas las puertas empiezan en rojo | dispararles o disparar a la horda. Convertir una da más que ninguna azul del mundo |
| 23 | **Todo a la vez** | bifurcación de tres, bombero, silbato, puertas que se mueven, remolinos y dos Grandullones | lo aprendido en 22 niveles. Es el más difícil sin jefe |
| 24 | **El Gran Atasco** | | |

### 4.1 Fantasmas y retos

**El fantasma.** Al repetir un nivel o un recorrido, tu mejor partida baja a tu lado: una bandada medio transparente que va por donde fuiste, cambia de formación cuando cambiaste y lleva encima su número de patos. En la preparación se puede elegir el de otro perfil del dispositivo, o ninguno.

- Gana quien llega con **más patos**; si empatan, quien tenga más puntos. Al final se ven las dos cuentas, y si ganas, el fantasma saluda y se deshace en burbujas.
- En una bifurcación puede irse por el otro camino, y se le ve alejarse: otra razón para repetir.
- Antes del jefe se desvanece: ahí ya hay bastante que mirar. Solo se comparan los patos del final.
- No estorba: pálido, por debajo de la Mugre y de los carteles, sin tapar el número propio y sin tocar nada.
- Es barato de dibujar: un máximo de 40 patitos del modelo más sencillo, sin sombra y en una sola llamada. El patosaurio, una silueta.

**El reto por enlace.** En el resultado, un botón **«Retar»** crea un enlace con la partida dentro y lo comparte (o lo copia). Quien lo abre ve «A ver si superas 447 patos» y juega ese mismo recorrido, con la misma dificultad y las mismas tácticas (aunque aún no las tenga), contra el fantasma. Puede jugar sin perfil y, si lo iguala o lo supera, devolver el reto.

- **Sin servidor.** Los datos van detrás de la `#`, que el navegador no manda a ningún sitio. Máximo 2.000 caracteres.
- **Sin datos personales.** Nunca se usa el nombre del perfil: al mandarlo se puede escribir un apodo de hasta 16 letras y, si se deja vacío, es «Un pato misterioso».
- **Lo que llega en un enlace no es de fiar:** se valida campo a campo y con topes, y el apodo se pinta siempre como texto. Un enlace roto lleva al inicio con un aviso amable.
- Un reto no da plumas ni insignias por la partida del otro; la tuya cuenta como cualquiera.

**Cómo se guarda.** Se graba **lo que se vio**, no lo que se pulsó: cada 2 u de canal, la posición lateral, el número de patos y la formación. Son menos de 1 KB por partida. Repetir las pulsaciones no serviría: `Math.sin` y compañía no dan lo mismo en todos los navegadores, y cualquier retoque del juego estropearía las partidas viejas. Junto a la grabación va una huella del nivel: si el nivel ha cambiado, se compite solo contra el número y se dice.

Se guarda la mejor partida de cada nivel por perfil, y las de los diez últimos recorridos.

### 4.2 La ola del día

Cada día, un recorrido igual para todo el mundo y con dos tácticas puestas. Es una razón para volver un rato, no una obligación.

- **Qué toca.** Sale de la fecha del aparato: uno de los 21 primeros recorridos aprobados del rango del día (así no cambia cuando crezca la lista) y una pareja de tácticas. La semana va de menos a más: lunes, Patito; domingo, el más difícil. La dificultad es siempre Normal.
- **Tácticas puestas.** Las mismas para todos, se tengan o no: es una forma de probarlas. La tarjeta dice lo que dan y lo que quitan.
- **Intentos.** Todos los que se quiera. Se guarda la mejor partida del día y se corre contra su fantasma. Cuenta quien llega con más patos.
- **Premio.** La primera victoria del día da 60 perlas y 40 plumas; las demás, lo normal.
- **Sin castigos.** No hay racha que se pierda, ni avisos, ni cuentas atrás. Solo un calendario del mes con una pegatina de pato en los días superados.
- **Retar** funciona igual: el enlace ya lleva el recorrido y las tácticas.
- Se abre al llegar al nivel 3, cuando se abren las tácticas.
- Todo ocurre en el aparato: no hay clasificación ni servidor. Cambiar la fecha solo cambia qué recorrido sale, y no rompe nada.

### 4.3 El río sin fin

¿Cuántos patos puedes poner a salvo antes de que la Mugre te pare? Es el modo de récord: una sola partida, cada vez más difícil, que siempre acaba.

- **Tramos y esclusas.** El río es una cadena de tramos de unos 45 s. Al final de cada uno hay una **esclusa**: los patos que llegan **se quedan a salvo** en la orilla y suman al marcador, y sale un grupo nuevo de voluntarios, los que pida el tramo siguiente (de 30 al principio a 20 más adelante). Así cada tramo vuelve a empezar con pocos y a crecer, que es lo divertido.
- **Lo salvado no se pierde nunca.** Si la bandada cae, se pierden solo los de ese tramo. El récord son los **patos a salvo**; al lado, los tramos superados.
- **Una mejora por esclusa.** Antes de salir, se elige entre dos botones dorados: cadencia, alcance, daño, atravesar u oficio. Son botones y no puertas en el agua para poder leerlos con calma y sin puntería. **Duran todo el río y se acumulan**: cada partida acaba con una bandada distinta. Nunca salen dos iguales, ni una que ya no pueda subir más.
- **Dificultad.** Los tramos son los recorridos ya aprobados: dos de cada rango, del Huevo a la Leyenda, sin repetir tema seguido; después, siempre los de Leyenda. **Cada quinto tramo es un jefe** de los que ya se hayan vencido.
- **La Mugre se endurece desde el tercer tramo:** no salen más bichos (el móvil no podría con ellos), sino que **cada uno aguanta más**. Se ve: pasa de violeta a granate y de ahí a casi negra con brillo dorado, y la esclusa avisa.
- **Medida con los robots** (con mejoras elegidas al azar): el torpe cae hacia el cuarto tramo; el experto, entre el 12 y el 20, y ninguno pasa del 30. En Chapoteo la bandada nunca se acaba, así que allí el río tiene un final: el tramo 10, con fiesta.
- **La esclusa.** Es el respiro: 4 s sin peligro. Las compuertas se cierran detrás, los patos salvados saltan a la orilla y saludan mientras el marcador sube, el agua se levanta con espuma y las compuertas de delante se abren a **otro paisaje**. Esa espuma tapa el cambio de tramo: no se puede ver un parón.
- **Tu marca.** Al pasar el récord propio, una boya con tu pato sale en la esclusa, pita y lo dice, una vez.
- **Se puede dejar a medias.** Al cruzar una esclusa se guarda el río. Si se cierra el juego o llaman por teléfono, el botón dice «Seguir el río · tramo 6». Solo uno por perfil, y sin caducidad.
- **Premio.** Las perlas recogidas y 15 plumas por tramo superado, al acabar; si se empieza otro río con uno a medias, se paga antes el viejo. Cuentan para las insignias que miran la partida (Escoba, Patosaurio, Dominó…), no para las de ganar. Los patos a salvo no dan plumas, para que nadie tenga que repetir el principio.
- Se abre al vencer a Don Tapón. No lleva fantasma, ni reto por enlace, ni estrellas.

### Formato de nivel

```ts
interface Level { id: number; world: 1|2|3|4; start: number; length: number; stars: [number, number]; seed: number; items: Item[]; boss?: BossId; dark?: boolean }
type Item =
  | { t: 'gate'; s: number; x: number; w: number; op: Op; pair?: number; charge?: { per: number; max: number }; move?: { amp: number; period: number } }
  | { t: 'horde'; s: number; x: number; w: number; n: number; kind: GrimeKind; mix?: Partial<Record<GrimeKind, number>>; door?: { openAt: number } }
  | { t: 'brute'; s: number; x: number; hp: number }
  | { t: 'bomb' | 'soap' | 'box'; s: number; x: number; hp: number; prize?: Prize }
  | { t: 'drain' | 'brush'; s: number; x: number; r?: number }
  | { t: 'pearls'; s: number; x: number; n: number; path: 'line' | 'wave' | 'arc' };
```
`s` es la distancia recorrida; el mundo 3D usa `z = −s`. Hay ayudas (`gateRow`, `gatePair`…) para escribir niveles cortos.

## 5. Progreso y personalización

- **Perfiles:** hasta 6 por dispositivo (nombre, pato, dificultad, progreso, ajustes). Pantalla «¿Quién juega?» al abrir si hay más de uno.
- **Aspectos** (12, solo estéticos): clásico (gratis), pirata, ninja, astronauta, vikingo, mago, chef, punki, flamenco, robot, unicornio y disco. De 60 a 600 perlas. La bandada lleva 1 de cada 5 patos disfrazado y la capitana siempre.
- **Estelas** (5): agua, arcoíris, confeti, lava y neón: cambian gotas y estela.
- **Récords:** por nivel, río y ola del día, comparando los perfiles del dispositivo.
- **Viaje, rangos e insignias:** ver §5.1.
- **Guardado:** `localStorage`, clave `patalancha`, `{ v: 1, active, profiles[] }`. Migraciones por versión; si el JSON está corrupto se aparta a `patalancha.corrupt` y se empieza de cero avisando. Exportar e importar a archivo `.json` (validado campo a campo). `navigator.storage.persist()` tras el primer nivel superado.

### 5.1 El viaje

El viaje es **tu evolución**: juegas, ganas plumas y tu pato avanza por un camino larguísimo que cambia de paisaje. No hace falta elegir nada: un botón grande de **Jugar** te da siempre la partida que toca. El camino es la pantalla principal del progreso; los niveles sueltos viven en una lista aparte.

**La pantalla**
- Ocupa todo, sin tarjeta blanca. El camino es un canal de agua que serpentea hacia arriba con **casillas flotantes numeradas**; tu pato está en la suya, con tu nombre y tu aspecto. Se recorre con el dedo, la rueda o las flechas, y se abre donde estás.
- **Abajo, siempre a mano:** tus plumas, la barra hasta la casilla siguiente con su número, el botón **Jugar** y, a su lado, el de **Niveles**.
- **Arriba:** rango y casilla.
- A los lados del canal, **estatuas grandes de patos y jefes en el material del rango** (goma, bronce, plata, oro, cristal…), brillando, junto a los objetos del mundo. Son retratos de los modelos del propio juego, hechos al vuelo una vez y guardados en memoria: nada de imágenes en el repositorio.
- El paisaje siguiente **asoma por arriba** para que apetezca llegar.
- De vez en cuando la capitana dice una frase corta en un bocadillo: un truco útil o una broma, nunca un reproche ni una prisa.

**Rangos y casillas.** Ocho rangos de diez casillas, cada uno con paisaje propio. Los cuatro mundos (§4) ponen dos cada uno, de día y de noche:

| Rango | Paisaje | Plumas por casilla |
|---|---|---|
| **Huevo** | La Bañera, de mañana | 30 |
| **Patito** | La Bañera, a la luz de las velas | 50 |
| **Bronce** | La Cocina, al atardecer | 75 |
| **Plata** | La Cocina, de noche con el fuego encendido | 100 |
| **Oro** | La Piscina, a pleno sol | 130 |
| **Cristal** | La Piscina, noche de neón | 165 |
| **Campeón** | La Alcantarilla | 200 |
| **Leyenda** | sobre las nubes de espuma; casillas sin fin | 250 |

**El pato evoluciona** con el rango: el Huevo asoma la cabeza por la cáscara, el Patito es de goma, los metales brillan, el Cristal se transparenta y la Leyenda lleva corona y estela. Se ve en el camino y en el marco del menú. Al volver de ganar, el pato nada hasta su casilla nueva delante de ti mientras se llena la barra; subir de rango tiene una escena corta y saltable: la figura vieja se rompe en burbujas y sale la nueva.

**De dónde salen las plumas**

| Se consigue | Plumas |
|---|---|
| ganar una partida | 20 + 10 por estrella |
| ganar otra vez un nivel elegido en la lista | la mitad (lo que propone Jugar paga siempre entero) |
| perder habiendo pasado de la mitad | 5 |
| camino nuevo / jefe vencido por primera vez | 25 / 100 |
| insignia de bronce / plata / oro | 40 / 80 / 150 |

Una partida buena en el rango Huevo es una casilla o más; en Campeón hacen falta unas cuantas. Nunca se baja.

**Qué partida toca.** Jugar abre el siguiente nivel de la lista que no se haya superado. Cuando no quedan, da un **recorrido**: un nivel generado de 40–50 s, distinto cada vez y con la dificultad del rango. Así el viaje no se acaba. Los recorridos usan todas las piezas (puertas, caminos, saltos, armas, bichos) y sus semillas se comprueban antes con los robots: solo se ofrecen las que el experto gana y cumplen el equilibrio. Hay siete temas (la gran marea, jardín de bombas, pesos pesados, pasos estrechos, elige tu juguete, noche de baño y cataratas) y 21 recorridos aprobados por rango, sin repetir tema dos veces seguidas y cada tema con su propio final. El que se pierde vuelve a salir hasta superarlo. Un recorrido aprobado no cambia nunca: los enlaces y los fantasmas apuntan a él; lo nuevo va en una versión aparte del generador.

Desde el rango Cristal se alternan con los de **La Piscina**: 14 más por rango, con cuatro temas propios (puertas que se mueven, remolinos, el tubo y el silbato). En los perfiles que ya existían, la alternancia empieza después del recorrido que tenían pendiente, así que a nadie se le cambia. Sus semillas viven en un tramo de números aparte, y cada mundo nuevo tendrá el suyo.

**Niveles.** Lista por mundos con número, nombre, estrellas y caminos hechos, para repetir el que se quiera. Cada mundo tiene dos cofres: con 9 estrellas, perlas; con 15, además un aspecto o una estela. Lo que aún no existe aparece una sola vez: «Próximamente» y la silueta del mundo.

**Insignias.** Dieciséis, cada una en bronce, plata y oro. En la **vitrina** se ven todas, también las que faltan, con lo que piden y cuánto llevas:

| Insignia | Bronce / plata / oro |
|---|---|
| Viajera | 1 / 25 / 150 partidas ganadas |
| Constelación | 6 / 30 / 72 estrellas |
| Exploradora | 4 / 16 / todos los caminos |
| Valiente | ganar por 2 / 8 / todos los caminos naranjas |
| Cazajefes | 1 / 2 / 4 jefes vencidos |
| Sin mojarse | ganar perdiendo como mucho 10 / 3 / 0 patos |
| Por los pelos | ganar con 10 / 3 / 1 patos o menos (en Chapoteo no cuenta: allí siempre queda uno) |
| Patosaurio | llegar a 150 / 300 / 600 patos |
| Dominó | 3 / 5 / 8 bombas en cadena |
| Surfista | 100 / 200 / 350 bichos con una avalancha |
| Escoba | 1.000 / 10.000 / 100.000 bichos en total |
| Imparable | 5 / 15 / 30 s seguidos con el combo al máximo |
| Cambiaformas | ganar 1 / 10 / 30 veces usando las tres formaciones |
| Perlera | 200 / 1.500 / 6.000 perlas recogidas en total |
| Estilista | 2 / 6 / 12 aspectos |
| Tormenta | 1 / 6 / 24 niveles ganados en Tormenta |

- Al ganar una insignia, sale en la pantalla de resultado (como mucho tres, la mejor primero). En plena partida solo un aviso pequeño arriba, que no tape nada.
- El jugador elige hasta tres para lucirlas junto a su nombre en el menú.
- Se calculan mirando los sucesos de la partida, sin tocar la simulación: un observador, como el del sonido.

**Reglas de la casa:** nada caduca, nada se pierde y nada presiona. Sin rachas que se rompan, sin contadores de tiempo, sin avisos para que vuelvas y sin nada que se pague. Todo queda en el dispositivo, por perfil.

**Guardado:** formato 3. La migración reconoce lo ya jugado (niveles, estrellas, caminos, aspectos): quien actualiza estrena el viaje con sus plumas e insignias ya puestas, y se lo cuenta una sola vez.

**Más adelante:** una rama de **retos** en cada mundo (el mismo nivel con una regla distinta: solo en Fila, sin Avalancha, con una sola arma), cada uno con su insignia.

## 6. Arquitectura

```
src/sim/      Reglas puras: sin DOM, sin three, sin Math.random ni Date. Paso fijo de 60 Hz, semilla propia.
src/levels/   Datos de los 24 niveles, generador del río.
src/render/   Lee el estado y los eventos de la simulación y los dibuja. Nunca decide nada.
src/audio/    Sonidos y música sintetizados con WebAudio. Cero archivos.
src/ui/       DOM + CSS encima del lienzo. Sin framework.
src/store/    Perfiles y guardado.   src/i18n/  es, en.   src/app.ts  Une todo.
```

- **Simulación:** `step(state, input)`; `state.events` es una cola tipada (`kill`, `gate`, `blast`, `merge`, `duckLost`, `bossAttack`…) que consumen render, audio y vibración. Enemigos y gotas en `Float32Array` con lista de libres (1.500 y 600) y rejilla espacial de 1 u. Sin asignar memoria en cada paso.
- **Render:** interpola entre dos pasos. La parada de impacto (40–60 ms) y la cámara lenta alteran cuántos pasos se dan por fotograma, nunca el paso.
- **Dependencias en producción:** `three` y las dos fuentes. Nada más. Texto de la interfaz en `Baloo 2`, títulos y números en `Lilita One` (OFL).
- **PWA:** manifiesto, iconos generados desde el propio pato (192, 512, *maskable*, apple-touch), service worker propio con lista de precarga generada en la compilación; navegación con red primero y caché de respaldo, recursos con hash desde caché. Aviso «Hay versión nueva» sin recargar en mitad de una partida. Rutas relativas: funciona en `usuario.github.io/patalancha/`.
- **CSP** en `index.html`: `default-src 'self'`, sin orígenes externos ni `unsafe-eval`.

### Equilibrio comprobado por robots

`npm run balance` juega cada nivel sin gráficos con tres robots: **experto** (mira 25 u por delante, elige la mejor puerta, esquiva y guarda la avalancha), **torpe** (elige al azar) y **quieto**. Forma parte de las pruebas:

- el experto gana los 24 niveles en Normal sin tácticas;
- el quieto no gana ninguno a partir del 3;
- los primeros niveles perdonan: el torpe gana siempre el 1, y al menos 4 de 5 veces el 2 y 3 de 5 el 3;
- **hay marea**: hordas de 250 Pringues o más desde el nivel 1, y nunca más de 3 s sin nada que hacer en pantalla;
- a partir del 7, el torpe pierde o acaba con menos del 60 % de los patos del experto (**elegir importa**);
- duración entre 40 y 75 s (jefes, hasta 110 s);
- estrellas: `stars[0]` = 45 % y `stars[1]` = 80 % de los patos finales del experto (92 % en los niveles 4 y 5: la tercera hay que ganársela).

## 7. Imagen

Dirección: **juguete brillante a la luz de la mañana.** Goma pulida, agua con cuerpo, colores limpios. Los módulos de `src/render/` ya lo resuelven: usarlos, no sustituirlos.

- `sculpt.ts` modela con campos de distancia (formas que se funden) y hornea la oclusión en el color. Todo modelo nuevo se hace así: **ni esferas pegadas ni cajas grises**.
- `WaterField` guarda espuma y tinte: las estelas perduran y **las bombas de baño tiñen el agua**. Es la firma visual del juego.
- Contraste fijo: patos amarillos, bueno azul, malo rojo, Mugre morada, premio dorado. Bueno y malo se distinguen también por signo e icono, no solo por color.
- Los rivales miran a cámara; los patos van de espaldas, así que de vez en cuando uno se gira a mirarte, y todos lo hacen al ganar.

**Jugosidad obligatoria:** estirar y aplastar al nadar, saltar y recibir; enemigos despedidos dando vueltas en las explosiones; números que saltan al cruzar puertas; el contador late al cambiar; temblor de cámara por trauma²; destello blanco al recibir daño; puertas que revientan en pompas; la bandada se inclina al girar; la cámara se abre cuando `N` crece.

**Calidad adaptable:** baja / media / alta / automática. Automática arranca según el dispositivo y mide: si el p95 de 2 s pasa de 20 ms baja primero la resolución (hasta 0,75×) y después el nivel. Presupuesto con 700 enemigos: 60 fps en alta con Intel UHD a 412×915×2 y en media con un móvil de gama media; menos de 80 llamadas de dibujo; JavaScript inicial por debajo de 350 KB comprimido. Los jefes tardan hasta 1,3 s en esculpirse, así que se generan en un *worker* o durante la carga del nivel, nunca en mitad de la partida.

**Lo que cuesta un fotograma** (en alta, a 714 × 1302: entre 110.000 y 270.000 triángulos y unas 60 llamadas de dibujo). Se aligera solo **lo que se dibuja**, nunca lo que pasa: los niveles, los fantasmas y los retos dan lo mismo en cualquier aparato.

- **Detalle según el tamaño en pantalla** (`lod.ts`): cada pato y cada Mugre pasa por modelos de unos 1.600, 450, 200 y 80 triángulos según los píxeles que ocupa. El más pequeño hace también las sombras.
- **De lejos, menos y más grandes** (`thin.ts`): a más de 44 unidades una multitud se dibuja con el 60 % de sus cuerpos, agrandados para cubrir lo mismo; a menos de 36 están todos. Si son pocos no se quita ninguno, porque se echaría en falta. En los caminos no elegidos, un tercio.
- **Solo lo que hay:** las partículas se dibujan hasta la última viva, cada tramo del canal lo que mide, y el decorado lo que entra en cámara.
- **Efectos a su tamaño:** el brillo se calcula a un cuarto de resolución, el mapa de sombras tiene la forma del terreno que cubre y las explosiones iluminan por vértice, sin luces de verdad.
- **Nada se compila al empezar un nivel:** carteles, islotes, etiquetas y bloques se guardan y se vuelven a usar, y lo que estrena cada mundo se esculpe en el *worker* y se dibuja una vez, a trozos y sin que se vea, mientras se está en el menú.
- **Nada se fabrica en plena partida:** compuertas, jacuzzis y jefes están montados antes de empezar; los dibujos de las puertas se pintan de uno en uno mucho antes de que asomen, y los números se componen con cifras ya pintadas (`numbers.ts`), porque una puerta que sube a disparos cambia de número en cada fotograma.

## 8. Sonido

Todo sintetizado. **Cuac** (diente de sierra con dos formantes que caen, tono al azar ±15 %, máx. 6 voces), **plop** de la Mugre (sube de tono con el combo, en pentatónica), **puerta** (arpegio hacia arriba o hacia abajo), **bomba** (golpe grave, ruido filtrado y efervescencia), **fusión**, **perla** y **avalancha**. Música generativa por mundo (marimba y ukelele, bajo y percusión) con capas que entran según la intensidad. Volúmenes de música y efectos por separado; se calla al ocultar la pestaña. Vibración donde exista.

## 9. Interfaz

Botones gordos «hinchables» con borde inferior y rebote al pulsar; mínimo 48 px; respeta los márgenes seguros. Detrás del menú nada tu bandada en 3D, en vivo.

Pantallas: ¿Quién juega? · Inicio (Jugar, Río, Ola del día, Armario, Récords, Ajustes) · Mapa (los 24 niveles a lo largo de un canal que serpentea) · Preparación (tácticas y récord) · **HUD** (contador grande sobre la bandada, avance, puntos y combo, formación, avalancha, pausa) · Pausa · Resultado (estrellas, puntos que cuentan, perlas, «Siguiente») · Armario con el pato girando · Récords · Ajustes · Acerca de.

- Vertical: HUD arriba y abajo. Apaisado y PC: a los lados, nunca tapando el canal.
- El tutorial son tres carteles dentro del nivel 1 y uno por cada elemento nuevo. Nada de ventanas.
- Accesibilidad: foco visible y menús por teclado, `prefers-reduced-motion` (sin temblor, destellos ni cámara lenta), textos con contraste AA, `aria-live` para resultados.
- Idiomas: español e inglés, según el navegador; se puede cambiar. Ningún texto fuera de `src/i18n/`.

## 10. Fases

| Fase | Contenido | Se acepta cuando |
|---|---|---|
| **1. Jugable** | simulación, render del juego, controles, HUD, niveles 1–5, robots | se juega de principio a fin en móvil, tableta y PC; pruebas y equilibrio en verde; se ve como el look-dev |
| **2. Completo** | perfiles, guardado, todas las pantallas, aspectos, estelas, tácticas, sonido, i18n, PWA | sin conexión funciona entero; instalar y actualizar comprobados |
| **3. Mundos** | saltos y bifurcaciones, mundos 2–4, jefes, 24 niveles, río, ola del día, viaje con rangos e insignias | el script de equilibrio pasa en los 24 |
| **4. Pulido** | rendimiento, accesibilidad, README, licencia, CI y publicación en GitHub Pages | presupuesto de §7 cumplido; prueba de humo en navegador en CI |

## 11. Fuera de alcance

Multijugador en directo, cuentas, clasificación en línea, servidor, telemetría de los jugadores y pagos. (`npm run field` mide en los dispositivos propios durante el desarrollo; no se compila en la versión pública.) No es que falten: es que no van.
