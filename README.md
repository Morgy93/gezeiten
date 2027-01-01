# Gezeiten

Ego-Spiel in 3D für den Browser: Ein Forschungsschiff liegt in vier Zeiten zugleich, und die Zeiten ziehen hindurch wie Ebbe und Flut. Du hältst die Zeit an einzelnen Stellen an, kletterst über eine angehaltene Explosion und arbeitest mit deinen eigenen früheren Ichs zusammen. Auf Deutsch und Englisch, ohne Werbung.

<img src="docs/bilder/laderaum.jpg" alt="Angehaltene Explosion im Laderaum" width="400"> <img src="docs/bilder/mondschacht.jpg" alt="Eisschollen im Mondschacht" width="400">
<img src="docs/bilder/deck.jpg" alt="Das vereiste Deck unter dem Polarlicht" width="400"> <img src="docs/bilder/begegnung.jpg" alt="Das frühere Ich kommt zur Tür herein" width="400">

**[Jetzt spielen](https://morgy93.github.io/gezeiten/)**

**Umfang:** zehn Abschnitte von der Kabine bis zur Brücke, von vorn bis hinten spielbar. Im Menü lässt sich unter „Abschnitte“ jeder Raum einzeln starten.

**Browser:** Das Spiel braucht WebGPU. Das können Chrome, Edge, Safari ab Version 26 und Firefox unter Windows und auf Macs mit Apple-Chip. Kann ein Browser es nicht, sagt das Spiel Bescheid und verweist auf den Prototyp.

Beim ersten Start lädt der Browser rund 17 MB und richtet das Spiel einige Sekunden lang ein, danach geht es schneller. Auf einem schwächeren Rechner hilft es, in den Einstellungen die Grafik herunterzustellen. Am besten klingt es mit Kopfhörern, dafür gibt es in den Einstellungen Raumklang.

## Steuerung

| Aktion | Tastatur und Maus | Gamepad | Handy |
|---|---|---|---|
| Laufen | W A S D | linker Stick | links ziehen |
| Umsehen | Maus | rechter Stick | rechts ziehen |
| Rennen | Shift | L3 oder B | links weit ziehen |
| Springen | Leertaste | A | Knopf |
| Nieten schießen | linke Maustaste oder F | RT | Knopf |
| Zeit anhalten, auf der Blase: loslassen | rechte Maustaste oder Q | LT | Knopf |
| Benutzen | E | X | Knopf |
| Pause | Esc oder P | Start | Knopf |

Spielstand und Einstellungen bleiben im Browser auf dem eigenen Gerät.

## Technik

Geschrieben in TypeScript und reinem WebGPU, ohne Engine und ohne Bibliotheken im fertigen Spiel. Oberflächen, viele Gegenstände und die Geräusche stammen von echten Vorlagen, alle frei nutzbar ([Quellen](docs/QUELLEN.md)).

## Der Prototyp

Die erste Fassung mit sechs Abschnitten ist als Demo erhalten: **[Prototyp spielen](https://morgy93.github.io/gezeiten/demo/)**. Sie ist mit der Godot Engine gebaut und läuft auch ohne WebGPU. Mehr dazu in [demo/README.md](demo/README.md).

## Über dieses Repo

Hier liegt nur das gebaute Spiel. GitHub Pages liefert den Branch `main` direkt aus.
