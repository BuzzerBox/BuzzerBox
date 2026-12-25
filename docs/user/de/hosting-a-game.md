# Ein Spiel leiten

## Spielleitung und Anzeigen

Jedes Gerät, das die BuzzerBox öffnet, wählt auf der ersten Seite eine Rolle:

- **Spielleitung**: dein Handy, Tablet oder Laptop. Damit startest und leitest du das Spiel, bewertest Antworten und
  verwaltest die Spiele. **Es kann immer nur ein Gerät die Spielleitung sein.**
- **Anzeige**: das, was alle sehen: die Fragen, Bilder, Videos und den Punktestand. Der Fernseher am HDMI-Anschluss der
  Box ist von selbst eine Anzeige. Es kann beliebig viele weitere Anzeigen geben, zum Beispiel einen Beamer an einem
  Laptop: Öffne dort die BuzzerBox in einem Browserfenster, wähle *Anzeige* und drücke F11 für Vollbild.

Ein Laptop kann gleichzeitig Spielleitung und Anzeige sein: nimm für jede Rolle ein eigenes Browserfenster.

**Wenn ein anderes Gerät die Spielleitung sein will**, erfährt es, dass schon eins verbunden ist, und kann die
**Steuerung übernehmen**. Ein laufendes Spiel geht dann dort mit dem aktuellen Punktestand weiter, und das erste Gerät
erfährt, dass es die Box nicht mehr steuert. So gibst du an eine zweite Spielleitung ab oder machst an einem anderen
Gerät weiter, wenn deins keinen Akku mehr hat. Hat dein eigenes Gerät nur kurz das WLAN verloren oder neu geladen,
macht es nach ein paar Sekunden von selbst weiter; die Steuerung musst du dann nicht übernehmen.

**Wenn die Verbindung im Spiel abbricht**, zeigt das betroffene Gerät drei Sekunden nach Erkennen des Ausfalls
**Verbindung zur BuzzerBox verloren** an. Auf dem Gerät der Spielleitung ist die Bedienung sofort gesperrt,
auch beim Bewerten. Wartet die Box seit drei Sekunden auf die Spielleitung, sehen die verbundenen Anzeigen
**Spiel unterbrochen** und **Warte auf die Spielleitung …**. Fällt nur eine Anzeige aus, können alle anderen
weiterspielen.

Lass die Seite offen. Sie verbindet sich von selbst wieder und zeigt die aktuelle Frage und den Punktestand.
Hast du den Tab der Spielleitung geschlossen, öffne **Spielleitung** erneut im selben Browser. Die Hinweise
verschwinden von selbst.

**Master-PIN.** Auf einer Party könnte so jeder im WLAN der Box die Steuerung übernehmen. Damit das nicht geht, gib der
Box eine Master-PIN aus 4 bis 8 Ziffern ([*Master-PIN* in den Einstellungen der Box](box-settings-and-updates.md#die-einstellungen-der-box),
`MASTER_PIN` in `buzzerbox.txt`). Ein Gerät muss sie dann eingeben, bevor es die Spielleitung wird oder die Steuerung
übernimmt: Es zeigt **Master-PIN eingeben**. Jedes Gerät gibt sie nur einmal ein: Nach einem kurzen WLAN-Verlust oder
Neuladen kommt es von selbst wieder hinein, bis ein anderes Gerät die Steuerung übernimmt oder die Box neu startet. Das
Touch-Display der Box braucht sie nie. Nach 5 falschen PINs muss das Gerät mindestens eine Minute warten, bevor es es noch einmal
versuchen kann. Anzeigen brauchen keine PIN.

**Abmelden** (in der Werkzeugleiste auf jeder Seite außer der Spielseite) gibt die Spielleitung auf diesem Gerät ab.

## Ein Spiel starten

Die Startseite der Spielleitung hat drei Einträge:

| Eintrag | Was er tut |
|---|---|
| **Neues Spiel** | Startet ein gespeichertes Spiel ab der ersten Frage. |
| **Spiel fortsetzen** | Spielt einen Spielstand dort weiter, wo aufgehört wurde, mit seinen Teams und Punkten. |
| **Spiele verwalten** | Spiele erstellen, bearbeiten, importieren und herunterladen, siehe [Spiele erstellen](creating-games.md). |

![Die Startseite der Spielleitung](../images/master-home.png)

Spiele können auf der BuzzerBox selbst oder auf einem eingesteckten USB-Stick liegen; den Speicherort wählst du oben in
jeder Liste.

Nachdem du ein Spiel gewählt hast, bereitest du es vor:

1. **Name des Spielstands.** Unter diesem Namen wird das Spiel beim Spielen gespeichert. Er beginnt mit Datum und
   Uhrzeit.
2. **Buzzer.** Ein Spiel wird entweder mit den **analogen Buzzern** der Box (den kabelgebundenen) oder mit den
   **digitalen Buzzern** (den Funkbuzzern) gespielt, nicht mit beiden. Bei einem neuen Spiel ist noch kein Team ausgewählt.
   Jedes Team kann sich per Buzzerdruck anmelden. Du kannst es auch selbst anhaken. Die Zeile leuchtet kurz auf.
   Gib den Teamnamen ein und verlasse das Feld mit Enter. Weitere Anmeldungen unterbrechen deine Eingabe auch beim
   Spielstandnamen nicht. Ein abgewähltes Team kannst nur du wieder anhaken. Wechselst du zum vorherigen Buzzertyp
   zurück, erscheint wieder die zugehörige Liste. Beim Fortsetzen behalten die bisherigen Teams ihre Punkte und
   neue Teams beginnen bei null. Die Anmeldung endet beim Klick auf **Spiel starten** oder **Spiel fortsetzen**.
   Brichst du die Rückfrage zu fehlenden Medien ab, müssen Teams, die währenddessen gedrückt haben, erneut buzzern.
   Ein Team an einem Funkbuzzer mit Gehäusefarbe wird nach ihr benannt, etwa „Blau“. Es
   müssen mindestens zwei Teams spielen, und jedes braucht einen eigenen Namen: Solange zwei denselben haben, sind beide
   mit „Ein anderes Team hat schon diesen Namen“ markiert, und das Spiel lässt sich nicht starten. Ein Funkbuzzer, der
   ausgeschaltet ist oder schläft, ist als nicht verbunden markiert, einer mit fast leerem Akku mit einem Batteriesymbol.
   Die Anzeige zeigt die Teams, sobald du sie eintippst, in ihren Farben, so können die Spieler ihre Namen prüfen, bevor
   das Spiel beginnt. In den Show-Themes ist das Team, dessen Namen du gerade bearbeitest, hervorgehoben.
3. **Aussehen der Anzeige**:
   - **Studio**: dunkel wie im Fernsehstudio, mit Teamfarben, Effekten und einem Siegertreppchen am Ende.
   - **Tageslicht**: genauso, aber hell, für helle Räume und Beamer.
   - **Klassisch**: das schlichte Aussehen der früheren Versionen.
4. Fehlen im Spiel Medien (zum Beispiel, weil sie auf einem USB-Stick waren, der nicht eingesteckt ist), listet die
   Seite sie auf. Diese Fragen zeigen dann nichts an.
5. **Spiel starten**, oder **Spiel fortsetzen** für einen Spielstand.

![Ein Spiel vorbereiten: Spielstand, Teams an Funkbuzzern und das Aussehen der Anzeige](../images/prepare.png)

Ein neues Spiel beginnt mit einem **Begrüßungsbildschirm** mit dem Namen des Spiels, und die Buzzer sind gesperrt.
**Spiel starten** auf der Spielseite zeigt die erste Frage und gibt die Buzzer frei.

## Die Spielseite

Die Spielseite zeigt die aktuelle Frage mit ihren Antworten, die Teams mit ihren Punkten und in der Mitte einen großen
Knopf für die Buzzer.

![Die Spielseite der Spielleitung](../images/play-question.png)

### Jeopardy

Prüfe in der Vorbereitung die Medien aller Pools. **Nur ein Versuch pro Team und Kachel**
ist standardmäßig eingeschaltet. Diese Einstellung bleibt im Spielstand erhalten.

1. Bestimme auf jedem Board das erste Team. Es nennt Kategorie und Wert mündlich.
   Bei mehr als sechs Spalten oder fünf Zeilen blätterst du mit den Pfeilen für alle Anzeigen.
2. Markiere eine Kachel. Erst **Frage öffnen** zeigt sie allen. Lies die Frage vor oder
   spiele das Medium ab. Klicke dann auf **Buzzer freigeben**. Frühere Buzzes verfallen.
3. Bewerte die gesamte Antwort des ersten berechtigten Teams einmal, auch bei mehreren
   richtigen Optionen. Wer richtig antwortet, erhält den Kachelwert und wählt als Nächstes.
   Eine falsche Antwort kostet den vollen Wert. Negative Punkte sind möglich. Die übrigen
   berechtigten Teams dürfen sofort wieder buzzern.
4. Gib einen versehentlichen Buzz ohne Wertung frei. Die Taste an der Box macht dasselbe.
   Du kannst einzelne Teams oder alle entsperren. Bisherige Abzüge bleiben bestehen.
5. Falls niemand die Lösung weiß, wähle **Ohne Gewinner schließen**. Das bisherige Team
   bleibt am Zug. Mit **Lösung zeigen** kannst du auflösen. **Zurück zum Board** beendet
   die Anzeige der Frage. Korrigiere Punkte bei Bedarf auf den Teamkarten und das Wahlrecht
   auf dem Board. Verbrauchte Kacheln bleiben leer.
6. Nach der letzten Kachel bestätigst du den Rundenwechsel oder beendest das Spiel.

Das Neuladen einer Spielanzeige ändert den Ablauf nicht. Wenn die Spielleitung zurückkehrt
oder einen Spielstand lädt, bleibt ein angenommener Buzz zur Bewertung stehen.
Waren die Buzzer offen, musst du sie erneut freigeben.

### Wenn ein Team in einer klassischen Runde buzzert

1. Das erste Team, das seinen Buzzer drückt, wird **markiert**, und alle Buzzer werden **gesperrt**. Die Anzeige zeigt
   den Namen des Teams, und sein Buzzer leuchtet auf.

   ![Die Anzeige, wenn ein Team gebuzzert hat](../images/screen-buzz.jpg)

2. Bei der Spielleitung öffnet sich ein Fenster: **Wie war die Antwort?** Hat die Frage Antwortmöglichkeiten, kannst du
   zuerst die Antwort antippen, die das Team gegeben hat, damit sie auf der Anzeige grün oder rot aufleuchtet.
3. Bewerte sie:
   - **Richtig**: Das Team bekommt die Punkte der Frage, und die richtigen Antworten werden gezeigt. Die Buzzer bleiben
     bis zur nächsten Frage gesperrt.
   - **Falsch** zieht je nach Einstellung Punkte ab. Alle ungesperrten Teams dürfen wieder buzzern.
   - **Doppelt** oder **Bonus**, wenn das Spiel es erlaubt: die doppelten Punkte, oder die Punkte plus eins.
   - **Später bewerten**: schließt das Fenster. Die Buzzer bleiben gesperrt, und der große Knopf **Bewerten** öffnet es
     wieder.
   - **Ohne Wertung freigeben** vergibt keine Punkte. Alle ungesperrten Teams dürfen wieder buzzern.

![Die Antwort bewerten: Die Antwort des Teams ist gewählt, und „Richtig“ vergibt den Punkt](../images/grade-dialog.png)

**Ein Versuch pro Team.** Standardmäßig darf auch das Team, das falsch geantwortet hat, erneut buzzern.
Hast du die Sperre unter [Wertung](creating-games.md) aktiviert, setzt es nach **Falsch** für diese Frage aus.
Auf der Teamkarte erscheint beim Master und auf der Anzeige ein Schloss mit **Gesperrt**.
Wähle **Entsperren** auf der Teamkarte oder **Alle entsperren** über der Fragennavigation.
Einen Punktabzug korrigierst du separat. Antwortet gerade ein anderes Team, behält es das Wort,
auch nach **Später bewerten**. Eine Buzzerfreigabe hebt keine Teamsperre auf.

Sind alle Teams gesperrt, kannst du die Lösung zeigen, Teams entsperren oder die Frage wechseln.
Das Spiel wartet auf deine Entscheidung. Vor- und Zurückblättern hebt alle Sperren auf.
Beim Neuladen und Fortsetzen bleiben sie erhalten. An älteren Boxen kann ein gesperrter Kabelbuzzer
kurz aufleuchten. Sein Druck zählt trotzdem nicht.

**Fragen mit mehreren richtigen Antworten** (mehr als eine Antwortmöglichkeit als richtig angehakt) gehen nach einer
richtigen Antwort weiter, bis alle richtigen Antworten gefunden sind:

- Tippe die Antwort an, die das Team gegeben hat, dann **Richtig**: Das Team bekommt seine Punkte, nur diese Antwort
  leuchtet auf, und alle ungesperrten Teams dürfen wieder buzzern, auch das Team, das gerade geantwortet hat. Die
  Anzeige sagt *Es gibt noch weitere richtige Antworten*, ohne wie viele; du siehst, wie viele schon gefunden sind, zum
  Beispiel *2 von 4 Antworten gefunden*. Ist die letzte gefunden,
  bleiben die Buzzer gesperrt wie nach jeder richtigen Antwort.
- **Richtig**, ohne eine Antwort anzutippen: Das Team bekommt seine Punkte, und die Anzeige zeigt, dass die Antwort
  richtig war, aber keine der Antworten leuchtet auf. Die Buzzer bleiben gesperrt, und die Frage ist zu Ende.

Nach **Richtig** zeigt die Anzeige die richtige Antwort und den neuen Punktestand:

![Die Anzeige nach einer richtigen Antwort](../images/screen-correct.jpg)

Der große Knopf in der Mitte kann die Buzzer auch **freigeben** (**Buzzer freigeben**), ohne zu bewerten. Bevor
die Antwort bewertet ist, fragt er nach, denn die Antwort des Teams bliebe ohne Punkte. Nach **Richtig** zeigt er, dass
die Antwort des Teams gewertet ist, und gibt ohne Nachfrage frei. Das Team behält seine Punkte und alle ungesperrten Teams dürfen
wieder buzzern. An einer Box mit kabelgebundenen Buzzern macht ihr Freigabe-Taster dasselbe.

**Punkte von Hand.** Jedes Team hat Knöpfe, um einen Punkt hinzuzufügen oder abzuziehen und um die Punkte der aktuellen
Frage zu vergeben, etwa für eine Frage, die ohne Buzzer beantwortet wurde.

**Wie jeder Funkbuzzer verbunden ist.** Ein kleines Symbol in der Ecke jedes Teams an einem Funkbuzzer zeigt, wie sein
Buzzer die Box gerade erreicht: **USB**, solange er an der Box angesteckt ist und [über USB spielt](wireless-buzzers.md#über-usb-spielen),
sonst **WLAN**, und ein rotes durchgestrichenes WLAN-Symbol, solange er offline ist. Dann weck ihn mit seinem Knopf,
siehe [Wenn ein Buzzer offline ist](wireless-buzzers.md#wenn-ein-buzzer-offline-ist).

### Fragen und Antworten auf der Anzeige

- **Vorherige Frage** und **Nächste Frage** wechseln innerhalb einer Runde. Bestätige am Ende
  **Nächste Runde**, um die Runde endgültig abzuschließen. Teams und Punkte bleiben erhalten.
  Die Anzeige zeigt den Namen der nächsten Runde und den Zwischenstand. Die Buzzer bleiben
  gesperrt, auch nach einer Unterbrechung. **Runde starten** öffnet die erste klassische Frage mit freien Buzzern
  oder das Board mit gesperrten Buzzern. Nach der letzten Runde erscheint **Spiel beenden**.
- Die Frage und ihre Antworten lassen sich auf der Anzeige zeigen oder verbergen. Tippe sie an, um sie zu zeigen. Je
  nachdem, wie das Spiel erstellt wurde, beginnt eine Frage mit verborgenen Antworten oder zeigt sie erst nach ihrem
  Video, Audio oder ihrer Bildserie.
- Die Frage und ihre Antworten stehen in einem Kasten, **Frage & Antworten**.
- **Notizen**, falls die Frage welche hat, sind nur für dich; die Anzeige zeigt sie nie.
- **Nächste Frage 4/12**, der letzte Kasten nach den Notizen, zeigt eine Vorschau der nächsten Frage. Sie beginnt
  eingeklappt als eine Zeile mit dem Text der Frage; tippe sie an, um sie aufzuklappen, mit den Antworten (einem Haken
  an den richtigen) und einem kleinen Bild ihres Mediums. Nur du siehst sie, und sie merkt sich auf diesem Gerät, ob
  sie aufgeklappt ist. Auf der Begrüßung zeigt sie die erste Frage, nach der letzten Frage verschwindet sie.

![Eine Frage mit ihren Antworten auf der Anzeige](../images/screen-question2.jpg)

### Medien

Eine Frage mit Bild, Video, Audio oder Bildserie hat bei der Spielleitung ihre Mediensteuerung, in einer zweiten Zeile
des Kastens **Steuerung**, unter den Knöpfen, die Frage, Antworten und Medium auf der Anzeige zeigen oder verbergen:

- **Abspielen** und **Pausieren**, und **Von vorne** für Video und Audio. Die Medien laufen auf allen Anzeigen
  gleichzeitig.
- **Vorheriges Bild**, **Bild zeigen** und **Nächstes Bild** für eine Bildserie, und **Abschließen** nach dem letzten.
- **Vollbild** zeigt das Medium über die ganze Anzeige.
- **Ton**: die Lautstärke auf allen Anzeigen, und stumm schalten. Sie bleibt für das ganze Spiel gleich.

Zeigt eine Anzeige *Klicken, um den Ton einzuschalten*, hat ihr Browser den Ton blockiert: Klicke einmal in das Fenster
dieser Anzeige. Der Fernseher an der Box braucht das nie.

## Während des Spiels: das Menü ⋮

Die Werkzeugleiste der Spielseite zeigt, wann das Spiel zuletzt gespeichert wurde (das Wolkensymbol), und hat ein
Menü ⋮ mit:

| Eintrag | Was er tut |
|---|---|
| **Teams bearbeiten** | Teams umbenennen, oder während des Spiels hinzufügen und entfernen. Ein entferntes Team verliert seine Punkte. Wie beim Start können zwei Teams nicht denselben Namen haben. |
| **Sprache** | Deutsch oder Englisch, für die Spielleitung und alle Anzeigen. |
| **Spiel beenden** | Beendet das Spiel und zeigt den Endstand mit den Siegern. |
| **Spiel pausieren** | Geht zurück zur Startseite und behält den Spielstand, um später mit **Spiel fortsetzen** weiterzuspielen. |
| **Spiel verwerfen** | Geht zurück zur Startseite und **löscht den Spielstand**, auch wenn er schon vorher gespielt wurde. |

Jeder Eintrag fragt vorher nach.

![Das Menü der Spielseite, neben einer Frage mit Notizen](../images/play-menu.png)

## Speichern

Die BuzzerBox **speichert das Spiel automatisch**, etwa eine Sekunde nach jeder Änderung: die Teams, die Punkte, die
aktuelle Frage und was gezeigt wird. Von Hand speichern musst du nie. Das Wolkensymbol in der Werkzeugleiste sagt dir,
wann und wo zuletzt gespeichert wurde. Liegt der Spielstand auf einem USB-Stick, der abgezogen wird, meldet es, dass
das Speichern fehlgeschlagen ist, und versucht es weiter; steck den Stick wieder ein.

Das heißt:

- Lädt dein Gerät neu, ist sein Akku leer oder verliert es das WLAN, öffne die Spielleitung wieder, und das Spiel ist
  noch da.
- Verliert die Box den Strom, lässt sich das Spiel nach dem Neustart mit **Spiel fortsetzen** weiterspielen. Höchstens
  die letzte Sekunde geht verloren.
- Ein beendetes Spiel bleibt in der Liste der Spielstände, als beendet markiert.

## Nach dem Spiel

**Spiel beenden** zeigt den Endstand auf den Anzeigen. **Zur Startseite** startet das nächste Spiel. **Server
zurücksetzen** (auf der Startseite) lässt alle Geräte von vorne anfangen, zum Beispiel wenn etwas hängt.

![Der Endstand im Aussehen Studio](../images/screen-podium.png)
