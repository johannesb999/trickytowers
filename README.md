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

Es gibt keinen Build-Schritt. Die Bibliotheken kommen über die Import-Map in
`index.html` von jsDelivr. Die Versionen dort entsprechen denen in
`package.json`, bei einem Update also beide Stellen anpassen.

## Aufbau

```
index.html                 Markup, Import-Map
styles/main.css            Layout (Hochformat gestapelt, Querformat mit Seitenspalte)
src/
  main.js                  Verdrahtung und die eine Spielschleife
  storage.js               Rekord im Browser speichern
  config.js                alle Stellschrauben: Weltgröße, Physik, Regeln, Farben
  game/
    game.js                Zustände (Attract / Spiel / Einsturz) und Spielregeln
    blocks.js              Blockformen und ihre Häufigkeit
    stage.js               Matter-Renderer, skaliert die Welt auf den Bildschirm
  input/
    controls.js            gemeinsames Eingabeformat, Zusammenführen der Quellen
    gesture-input.js       Webcam + MediaPipe
    manual-input.js        Tastatur, Knöpfe und Touch
  ui/
    hud.js                 Punktestand, Hinweise, Statusmeldungen
assets/                    Bilder, GIFs, Logo
```

Die Spielwelt hat immer dieselbe logische Größe (392 × 672). Nur die Darstellung
wird an das Fenster angepasst, sodass sich das Spiel auf Handy und Monitor
gleich anfühlt.

## Deployment

Jeder Push auf `main` baut über GitHub Actions ein nginx-Image und legt es in
der GitHub Container Registry ab (`.github/workflows/docker-ci-prod.yml`).
Lokal:

```bash
docker build -t trickytowers . && docker run --rm -p 8080:80 trickytowers
```

Außerhalb von `localhost` braucht die Kamera HTTPS.
