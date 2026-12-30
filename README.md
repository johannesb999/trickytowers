# Tricky Towers

Ein Stapelspiel im Browser: Blöcke fallen von oben, und du steuerst sie mit
der Hand vor der Webcam. Ziel ist der höchste Turm.

Die Physik läuft mit [Matter.js](https://brm.io/matter-js/), die Hand- und
Gestenerkennung mit
[MediaPipe Gesture Recognizer](https://ai.google.dev/edge/mediapipe/solutions/vision/gesture_recognizer).

## Steuerung

| Geste        | Touch                  | Taste                 | Wirkung                       |
| ------------ | ---------------------- | --------------------- | ----------------------------- |
| Hand zeigen  | „Spielen“ oder tippen  | beliebige Spieltaste  | Runde starten                 |
| Hand seitlich | ziehen, `‹` `›`       | `←` `→` / `A` `D`     | Block verschieben             |
| Faust ballen | tippen, Drehen-Knopf   | `↑` / `W` / Leertaste | Block um 90° drehen           |
| Daumen runter | nach unten wischen, Fallen-Knopf | `↓` / `S`   | Block schneller fallen lassen |

Die Runde endet, wenn der Turm den oberen Rand erreicht oder niemand mehr
spielt (vor der Kamera nach 7 Sekunden, sonst nach 20). Der Rekord bleibt im
Browser gespeichert.

Am Rechner startet die Kamera von selbst, so läuft auch die Installation im
Schaufenster. Auf Touch-Geräten startet sie erst über „Mit Handgesten spielen“,
weil die Handerkennung mehrere Megabyte lädt.

## Lokal starten

Die Seite nutzt ES-Module und die Kamera, deshalb muss sie über einen
Webserver laufen, nicht per `file://`. `localhost` gilt als sicherer Kontext,
dort ist die Kamera auch ohne HTTPS erlaubt.

```bash
npm start
```

Danach <http://localhost:5501> öffnen. Die VS-Code-Erweiterung Live Server
funktioniert genauso.

Es gibt keinen Build-Schritt. Die Bibliotheken kommen von jsDelivr: Matter.js
über die Import-Map in `index.html`, MediaPipe über `src/config.js`. Die Versionen dort entsprechen denen in
`package.json`, bei einem Update also beide Stellen anpassen.

## Aufbau

```
index.html                 Markup, Import-Map
styles/main.css            Tokens und Layout
src/
  main.js                  Verdrahtung und die eine Spielschleife
  storage.js               Rekord im Browser speichern
  config.js                alle Stellschrauben: Weltgröße, Physik, Regeln, Farben
  game/
    game.js                Zustände (Attract / Spiel / Einsturz) und Spielregeln
    blocks.js              Blockformen und ihre Häufigkeit
    stage.js               zeichnet die Welt über das ganze Fenster
    decor.js               farbige Quadrate um den Titel
  input/
    controls.js            gemeinsames Eingabeformat, Zusammenführen der Quellen
    gesture-input.js       Webcam, Ergebnisse der Handerkennung
    glide.js               Gleichmäßige Bewegung zwischen zwei Kamerabildern
    hand-worker.js         Handerkennung neben dem Spiel, damit nichts ruckelt
    hand-recognizer.js     MediaPipe laden und aufrufen
    manual-input.js        Tastatur, Knöpfe und Touch
  ui/
    hud.js                 Punktestand, Hinweise, Statusmeldungen
    diagnostics.js         Messwerte im Spiel, mit ?werte in der Adresse
assets/                    Bilder, GIFs, Logo
```

Das Spiel füllt immer das ganze Fenster, ein sichtbares Spielfeld gibt es nicht.
Die Bahn, in der die Blöcke fallen, ist auf jedem Gerät gleich breit (392
Einheiten) und liegt in der Mitte. `stage.js` zeigt drumherum so viel leeren
Raum, wie das Fenster hergibt. Auf hohen Bildschirmen passt deshalb ein höherer
Turm. Ein Punkt der Höhe entspricht 30 Einheiten und wird als Meter angezeigt.

## Deployment

Jeder Push auf `main` baut über GitHub Actions ein nginx-Image und legt es in
der GitHub Container Registry ab (`.github/workflows/docker-ci-prod.yml`).
Lokal:

```bash
docker build -t trickytowers . && docker run --rm -p 8080:80 trickytowers
```

Beim Bauen wandern `src` und `styles` in einen Ordner, der nach ihrem Inhalt
benannt ist. So lädt der Browser nach einem Release nie alte und neue Dateien
gemischt.

Außerhalb von `localhost` braucht die Kamera HTTPS.
