/* Flyby in German.
 *
 * Why this file works the way it does: the game writes its English text in
 * hundreds of places and builds many sentences out of parts. So German is not
 * woven into the game. This file watches the page, and whenever the game puts
 * English text on it, swaps in the German. English is the fallback: a sentence
 * this file does not know simply stays in English, and nothing breaks.
 *
 * To add or fix German: whole sentences go in WORDS, sentences with a number
 * or a name in them go in RULES. FlybyLang.missed() lists every English text
 * seen on the page that found no German (open the game with ?lang=de, play,
 * then call it in the console).
 *
 * The spelling is Swiss (ss, never the sharp s) and the guillemets are Swiss.
 * The language is picked from the phone's own language, can be set with
 * ?lang=de or ?lang=en, and is kept. The button in "How to play" switches it.
 */
(function (root) {
  'use strict';
  var KEY = 'flyby.lang', lang = 'en', m = /[?&]lang=(de|en)\b/.exec(root.location.search);
  try {
    if (m) root.localStorage.setItem(KEY, m[1]);
    lang = root.localStorage.getItem(KEY) || ((root.navigator.language || '').toLowerCase().indexOf('de') === 0 ? 'de' : 'en');
  } catch (e) { if (m) lang = m[1]; }
  var missed = {};
  root.FlybyLang = {
    lang: lang,
    set: function (l) { try { root.localStorage.setItem(KEY, l); } catch (e) { /* private mode: the choice lasts until reload */ } var q = root.location.search.replace(/[?&]lang=[a-z]*/g, '').replace(/^[?&]/, ''); root.location.replace(root.location.pathname + '?' + (q ? q + '&' : '') + 'lang=' + l); },
    missed: function () { return Object.keys(missed); }
  };
  var btn = document.getElementById('btn-lang');
  if (btn) {
    btn.textContent = lang === 'de' ? 'EN' : 'DE'; btn.setAttribute('aria-label', lang === 'de' ? 'English' : 'Deutsch'); btn.hidden = false;
    btn.addEventListener('click', function () { root.FlybyLang.set(lang === 'de' ? 'en' : 'de'); });
  }
  if (lang !== 'de') return;
  document.documentElement.lang = 'de';

  // ---------- Whole sentences ----------
  var WORDS = {
    // the level screen
    'The sky ahead. Drag to turn the rocket.': 'Der Himmel vor dir. Ziehe, um die Rakete zu drehen.',
    'Launches spent at each system': 'Verbrauchte Versuche pro Level',
    'Game': 'Spiel', 'How to fly': 'So fliegst du', 'Home': 'Startseite', 'Sound': 'Ton', 'Sound on': 'Ton an', 'Sound off': 'Ton aus',
    'Burn': 'Schub', 'launches left': 'Versuche übrig', 'Attempt': 'Versuch', '. Open My rocket to change how it looks.': '. Öffne «Meine Rakete», um ihr Aussehen zu ändern.',
    'Launch': 'Start', 'In flight': 'Im Flug', 'Hold to speed up.': 'Halten zum Vorspulen.',
    'One moment, this level is still being built.': 'Einen Moment, das Level wird noch gebaut.',
    'A new day has begun. Here are 8 new levels.': 'Ein neuer Tag hat begonnen. Hier sind 8 neue Level.',
    'Your badges took you here.': 'Deine Abzeichen haben dich hierhergebracht.', 'Fly it now': 'Jetzt fliegen', '✓ Flying now': '✓ Fliegt jetzt', 'Back': 'Zurück',
    'Next level': 'Weiter', 'Today’s result': 'Ergebnis von heute', 'Mission report': 'Missionsbericht',
    'Done for today': 'Für heute geschafft', 'No tries used yet.': 'Noch keine Versuche verbraucht.',
    'Fly through the ring.': 'Flieg durch den Ring.', 'Fly through both rings in one go.': 'Flieg in einem Zug durch beide Ringe.', 'Fly through all three rings in one go.': 'Flieg in einem Zug durch alle drei Ringe.',
    'Fly through all four rings in one go.': 'Flieg in einem Zug durch alle vier Ringe.',
    'Missed the ring.': 'Ring verfehlt.', 'Try again.': 'Nochmal.', 'First try!': 'Auf Anhieb!', 'All 8 levels done!': 'Alle 8 Level geschafft!',
    'Black hole. It pulls hard.': 'Schwarzes Loch. Es zieht stark.',
    'Warp gates. In one, out the other.': 'Warp-Tore. Ins eine rein, aus dem anderen raus.',
    'Pulsar. It pushes you away.': 'Pulsar. Er stösst dich weg.',
    'Dust. It slows you down.': 'Staub. Er bremst dich.',
    'Solar wind. It blows you along the streaks.': 'Sonnenwind. Er bläst dich den Streifen entlang.',
    'Gas giant. You crash in its rings.': 'Gasriese. In seinen Ringen stürzt du ab.',
    'Last level.': 'Letztes Level.',
    'Drag until the dotted line goes through the ring.': 'Zieh mit dem Finger, bis die gepunktete Linie durch den Ring geht.',
    'Privacy': 'Datenschutz',
    'Slide to set how hard the boosters burn.': 'Schiebe, um den Schub der Booster einzustellen.',
    'Press Launch.': 'Drücke Start.',
    'The mark on the slider is the right power. Now find the aim.': 'Die Marke am Regler ist der richtige Schub. Jetzt noch zielen.',
    'The mark on the slider shows the right power.': 'Die Marke am Regler zeigt den richtigen Schub.',
    'No tries left today. The dotted line shows one way to do it.': 'Heute keine Versuche mehr. Die gepunktete Linie zeigt einen Weg.',
    'No tries left today.': 'Heute keine Versuche mehr.', 'No tries left today': 'Keine Versuche mehr', 'The dotted line shows one way to do it.': 'Die gepunktete Linie zeigt einen Weg.',
    'You made it, but that was your last try today.': 'Geschafft, aber das war dein letzter Versuch heute.',
    'Drifted off.': 'Abgetrieben.', 'Out of fuel.': 'Treibstoff leer.', 'Into the black hole.': 'Ins Schwarze Loch.', 'Crashed in the giant’s rings.': 'Absturz in den Riesen-Ringen.', 'Crashed.': 'Abgestürzt.',
    'Last try today.': 'Letzter Versuch heute.',
    'Let go to launch.': 'Loslassen zum Starten.', 'Let go here to cancel.': 'Hier loslassen zum Abbrechen.',
    // home
    'How to play': 'So spielst du', 'Play': 'Spielen', 'Keep playing': 'Weiterspielen', 'See today’s result': 'Ergebnis von heute',
    'My rocket': 'Meine Rakete', 'Ranking': 'Rangliste', 'Space facts': 'Weltraum-Fakten',
    '8 new levels today': 'Heute 8 neue Level', '8 new levels are ready': '8 neue Level bereit',
    'Yesterday is over. Today is a new set.': 'Gestern ist vorbei. Heute gibt es neue Level.',
    'Done for today!': 'Für heute geschafft!', 'Today mixes everything.': 'Heute ist alles gemischt.',
    'This week’s prize:': 'Preis der Woche:', 'It ends tonight.': 'Heute ist der letzte Tag.',
    'Every day you play lights a real constellation. A first try turns its stars red.': 'Jeder Tag bringt ein echtes Sternbild zum Leuchten. Beim ersten Versuch werden seine Sterne rot.',
    'Every day you play lights a real constellation. Your first one comes when today’s levels are done.': 'Jeder Tag bringt ein echtes Sternbild zum Leuchten. Das erste kommt, wenn die Level von heute fertig sind.',
    'You have all 88. From now on every day brings one of them back, so stars that aren’t red yet get another chance.': 'Du hast alle 88. Ab jetzt bringt jeder Tag eines davon zurück, und Sterne, die noch nicht rot sind, bekommen eine neue Chance.',
    'Stars of the constellations: Hipparcos catalogue, from d3-celestial by Olaf Frohn.': 'Sterne der Sternbilder: Hipparcos-Katalog, aus d3-celestial von Olaf Frohn.',
    'Fly this day again': 'Diesen Tag nochmal fliegen', 'Back to the Logbook': 'Zurück zum Logbuch', 'Your winning flights of that day, joined into one line.': 'Deine geschafften Flüge von diesem Tag, zu einer Linie verbunden.',
    'Tap to skip': 'Überspringen', 'You flew this today': 'Das bist du heute geflogen', 'All on the first try.': 'Alle auf Anhieb.',
    'Tomorrow mixes everything.': 'Morgen ist alles gemischt.', 'Next': 'Weiter', 'Watch again': 'Nochmal ansehen', 'Your winning flights today, joined into one line.': 'Deine geschafften Flüge von heute, zu einer Linie verbunden.', 'test day': 'Testtag',
    // result
    'Close': 'Schliessen', 'Back home': 'Nach Hause', 'Send to a friend': 'An Freunde schicken', 'Copied. Now paste it into a chat.': 'Kopiert. Jetzt in einen Chat einfügen.', 'Your name in the ranking': 'Dein Name in der Rangliste',
    'Join the ranking': 'In die Rangliste', 'Join': 'Mitmachen', 'Save': 'Speichern', 'Try again': 'Nochmal', 'Change name': 'Namen ändern', 'Another name': 'Anderer Name',
    'Only this name, your tries and a random number for this phone are sent. No account, no email.': 'Gesendet werden nur dieser Name, deine Versuche und eine Zufallszahl für dieses Handy. Kein Konto, keine E-Mail.',
    'You get a badge for every level you finish in 3 tries or fewer. Gold means first try.': 'Ein Abzeichen für jedes Level in höchstens 3 Versuchen. Gold: auf Anhieb.',
    'You get a badge for every level you finish in 3 tries or fewer.': 'Ein Abzeichen für jedes Level in höchstens 3 Versuchen.',
    'Days in a row': 'Tage in Folge', 'Most in a row': 'Längste Folge', 'Fewest tries': 'Bestwert', 'Days played': 'Tage gespielt', 'Days finished': 'Tage geschafft',
    'A new run is waiting.': 'Neue Level warten.',
    'FIRST TRY': '1. VERSUCH', 'TRIES': 'VERSUCHE', 'LINK LOST': 'KEIN SIGNAL', 'MISSION': 'MISSION', 'COMPLETE': 'ERFÜLLT', 'OUT OF': 'KEINE', 'PROBES': 'VERSUCHE',
    'The ranking did not accept this result.': 'Die Rangliste nimmt dieses Ergebnis nicht an.',
    'The ranking can’t be reached right now.': 'Die Rangliste ist gerade nicht erreichbar.',
    'Sending your run…': 'Wird gesendet …', 'Loading the ranking…': 'Rangliste wird geladen …',
    // ranking
    'Which board': 'Welche Rangliste', 'Today': 'Heute', 'This week': 'Diese Woche',
    'This week, most points first': 'Diese Woche, meiste Punkte zuerst', 'Today, fewest tries first': 'Heute, wenigste Versuche zuerst',
    'Nobody has finished a run this week yet.': 'Diese Woche ist noch niemand fertig geworden.', 'Nobody has finished today’s run yet.': 'Heute ist noch niemand fertig geworden.',
    'The week runs Monday to Sunday.': 'Die Woche läuft von Montag bis Sonntag.',
    'Fewest tries first. Players who ran out of tries come after.': 'Wenigste Versuche zuerst. Wer keine Versuche mehr hatte, kommt danach.',
    // space facts
    'All space facts': 'Alle Fakten', 'More on Wikipedia': 'Mehr auf Wikipedia (englisch)',
    'Every space fact you find gives your rocket a new part.': 'Jeder gefundene Fakt gibt deiner Rakete ein neues Teil.',
    'Every space fact gives your rocket a new part. Finish a chapter of six and you get a paint, a card to keep and free lessons from NASA to go deeper.': 'Jeder Fakt gibt deiner Rakete ein neues Teil. Sechs Fakten sind ein Kapitel. Für jedes fertige Kapitel bekommst du einen Lack, eine Karte zum Behalten und kostenlose Lektionen der NASA zum Weiterlesen.',
    'Why this game exists': 'Warum es dieses Spiel gibt',
    'The first schooling I ever had was NASA schooling in Indonesia, when I was six. And then, as a kid, I sat in a planetarium, looked up at the sky and was amazed about our world.': 'Mein allererster Unterricht war NASA-Unterricht in Indonesien, da war ich sechs. Und dann sass ich als Kind in einem Planetarium, schaute in den Himmel hinauf und staunte über unsere Welt.',
    'Today I work in the dental industry, which is far from space. But one night it dawned on me how little we still know about our own body, our brain and even our seas. So I let an AI come up with an app I might like, and then I started to poke at it, and it became this game.': 'Heute arbeite ich in der Dentalbranche, und die ist weit weg vom Weltraum. Aber eines Abends wurde mir klar, wie wenig wir noch über unseren eigenen Körper, unser Gehirn und sogar unsere Meere wissen. Also liess ich eine KI eine App vorschlagen, die mir gefallen könnte, und dann fing ich an, daran herumzuprobieren, und daraus wurde dieses Spiel.',
    'I think it can make people curious about space, and that is why it exists.': 'Ich glaube, es kann Menschen neugierig auf den Weltraum machen, und darum gibt es dieses Spiel.',
    'Sean': 'Sean',
    'Photos in the Logbook: NASA and its partners, named beside each photo, and the EHT Collaboration (CC BY 4.0). Using them does not mean that NASA or anyone else named here stands behind this game.': 'Fotos im Logbuch: NASA und ihre Partner, jeweils beim Foto genannt, und EHT Collaboration (CC BY 4.0). Dass sie hier gezeigt werden, heisst nicht, dass die NASA oder sonst jemand von ihnen hinter diesem Spiel steht.',
    'Card and lessons': 'Karte und Lektionen',
    'NASA/JPL': 'NASA/JPL', 'NASA/JPL/Space Science Institute': 'NASA/JPL/Space Science Institute', 'NASA/GSFC/SDO': 'NASA/GSFC/SDO',
    'EHT Collaboration': 'EHT Collaboration', 'NASA/JPL-Caltech': 'NASA/JPL-Caltech',
    'All six space facts of this chapter, found in Moonerang.': 'Alle sechs Weltraum-Fakten dieses Kapitels, gefunden in Moonerang.',
    'Voyager 1 lifts off, 5 September 1977': 'Voyager 1 hebt ab, 5. September 1977',
    'Jupiter with its moons Io and Europa, seen by Voyager 1 in 1979': 'Jupiter mit seinen Monden Io und Europa, 1979 von Voyager 1 gesehen',
    'Saturn, seen by Cassini in 2004': 'Saturn, 2004 von Cassini gesehen',
    'The Sun, seen by the Solar Dynamics Observatory in 2010': 'Die Sonne, 2010 vom Solar Dynamics Observatory gesehen',
    'The first picture of a black hole, in the galaxy M87, 2019': 'Das erste Bild eines Schwarzen Lochs, in der Galaxie M87, 2019',
    'The Andromeda galaxy, 2.5 million light-years away': 'Die Andromedagalaxie, 2,5 Millionen Lichtjahre entfernt',
    'Go deeper': 'Weiterlesen', 'Finishing this chapter opens these free lessons from NASA and ESA. The NASA pages are in English.': 'Mit diesem Kapitel hast du diese kostenlosen Lektionen von NASA und ESA freigeschaltet. Die Seiten der NASA sind auf Englisch.',
    'Voyager, the mission (NASA)': 'Voyager, die Mission (NASA)', 'Apollo 13 (NASA)': 'Apollo 13 (NASA)', 'A gravity assist primer (NASA)': 'Einführung ins Swing-by (NASA)',
    'Basics of space flight: trajectories (NASA)': 'Grundlagen der Raumfahrt: Flugbahnen (NASA)', 'Cassini, the mission (NASA)': 'Cassini, die Mission (NASA)',
    'The planets (NASA)': 'Die Planeten (NASA)', 'The Moon (NASA)': 'Der Mond (NASA)', 'The solar system for children (NASA Space Place)': 'Das Sonnensystem für Kinder (NASA Space Place)',
    'The Sun (NASA)': 'Die Sonne (NASA)', 'Comets (NASA)': 'Kometen (NASA)', 'Comets for children (NASA Space Place)': 'Kometen für Kinder (NASA Space Place)',
    'Black holes (NASA)': 'Schwarze Löcher (NASA)', 'Black holes for children (NASA Space Place)': 'Schwarze Löcher für Kinder (NASA Space Place)', 'Neutron stars and pulsars (NASA)': 'Neutronensterne und Pulsare (NASA)',
    'What is gravity? (NASA Space Place)': 'Was ist Schwerkraft? (NASA Space Place)', 'What is a light-year? (NASA Space Place)': 'Was ist ein Lichtjahr? (NASA Space Place)', 'Galaxies (NASA)': 'Galaxien (NASA)',
    'ESA Kids': 'ESA Kids', 'ESA Kids (Deutsch)': 'ESA Kids (Deutsch)',
    'Ships and probes': 'Schiffe und Sonden', 'Flybys': 'Vorbeiflüge', 'Planets and moons': 'Planeten und Monde', 'Around the Sun': 'Rund um die Sonne',
    'Strange things': 'Seltsame Dinge', 'Gravity and distance': 'Schwerkraft und Entfernung', 'Chapter complete': 'Kapitel geschafft',
    'Your card for finishing this chapter. Save it, share it or print it.': 'Deine Karte für dieses Kapitel. Du kannst sie speichern, teilen oder drucken.',
    'Save the card': 'Karte speichern',
    'Your flying so far': 'Deine Flüge bisher', 'Install the app': 'App installieren',
    '✓ On your rocket': '✓ An deiner Rakete', 'Put it on my rocket': 'An meine Rakete',
    'You have them all.': 'Du hast alle.', 'Tap a fact you’ve found to read it.': 'Gefundene Fakten: antippen und lesen.',
    'Finish all 8 levels': 'Schaffe alle 8 Level', 'Finish more days': 'Schaffe mehr Tage',
    'Today: all 8 levels done.': 'Heute: alle 8 Level geschafft.',
    'You did this eight times today: fly close past a world and let its pull bend your path. Real spacecraft travel the same way.': 'Das hast du heute achtmal gemacht: dicht an einer Welt vorbeifliegen und dir von ihrer Anziehung die Bahn biegen lassen. Echte Raumsonden reisen genauso.',
    'The black holes on your chart pull far harder than they look. So do the real ones.': 'Die Schwarzen Löcher auf deiner Karte ziehen viel stärker an, als sie aussehen. Die echten auch.',
    'The pulsars that pushed your probe around are based on real stars.': 'Die Pulsare, die deine Rakete herumgestossen haben, gibt es als echte Sterne.',
    'Your probe is chasing Voyager 1 into very empty space. This gives a sense of the distances.': 'Deine Rakete folgt Voyager 1 in einen sehr leeren Raum. Das gibt ein Gefühl für die Entfernungen.',
    'The solar wind and dust that knocked your probe about are real.': 'Sonnenwind und Staub, die deine Rakete herumschubsten, sind echt.',
    'Everything on your chart moved because of gravity. This is the same pull, closer to home.': 'Alles auf deiner Karte hat sich wegen der Schwerkraft bewegt. Das hier ist dieselbe Anziehung, näher bei uns.',
    'In, slower': 'Rein, langsamer', 'Out, faster': 'Raus, schneller',
    // my rocket
    'What to change': 'Was ändern', 'Body': 'Rumpf', 'Paint': 'Lack', 'Boosters': 'Booster', 'Trail': 'Spur', 'Effects': 'Effekte',
    'Weekly prizes': 'Wochenpreise', 'Be in the top 10 on Sunday and that week’s paint is yours.': 'Sei am Sonntag in den Top 10, und der Lack der Woche gehört dir.',
    'When you fly through a ring': 'Wenn du durch einen Ring fliegst', 'When you finish a level': 'Wenn du ein Level schaffst',
    'You win new parts by finding space facts and by reaching places. They don’t change how the rocket flies.': 'Neue Teile bekommst du, indem du Weltraum-Fakten findest und Orte erreichst. Sie ändern nicht, wie die Rakete fliegt.',
    'The supporter set is two paint jobs, a pair of boosters and a trail, for anyone who would like to chip in.': 'Das Unterstützer-Set hat zwei Lacke, ein Paar Booster und eine Spur, für alle, die etwas beitragen möchten.',
    'Get the supporter set': 'Unterstützer-Set holen', 'Thank you. The supporter set is ready under My rocket.': 'Danke. Das Unterstützer-Set liegt unter «Meine Rakete» bereit.',
    'Finish 1 more day': 'Schaffe noch 1 Tag', 'Reach the Moon': 'Erreiche den Mond', 'Reach Mars': 'Erreiche den Mars', 'Reach Jupiter': 'Erreiche Jupiter', 'Reach Ceres': 'Erreiche Ceres', 'Reach Io': 'Erreiche Io', 'Reach Saturn': 'Erreiche Saturn',
    'Reach Europa': 'Erreiche Europa', ': for reaching Europa.': ': für die Ankunft auf Europa.', 'Reach Titan': 'Erreiche Titan', ': for reaching Titan.': ': für die Ankunft auf Titan.', 'Reach Uranus': 'Erreiche den Uranus', ': for reaching Uranus.': ': für die Ankunft am Uranus.', 'Reach Neptune': 'Erreiche den Neptun', ': for reaching Neptune.': ': für die Ankunft am Neptun.', 'Reach Pluto': 'Erreiche Pluto', ': for reaching Pluto.': ': für die Ankunft auf Pluto.', 'Reach the edge': 'Erreiche den Rand', ': for reaching the edge.': ': für die Ankunft am Rand.',
    ': yours from before.': ': von früher.',
    ': for reaching the Moon.': ': für die Ankunft am Mond.', ': for reaching Mars.': ': für die Ankunft am Mars.', ': for reaching Jupiter.': ': für die Ankunft am Jupiter.', ': for reaching Ceres.': ': für die Ankunft auf Ceres.', ': for reaching Io.': ': für die Ankunft auf Io.', ': for reaching Saturn.': ': für die Ankunft am Saturn.',
    ': the rocket on its own.': ': die Rakete allein.', 'See the real one': 'Das Original ansehen', 'You have this rocket.': 'Du hast diese Rakete.',
    'You get it for reaching the Moon.': 'Du bekommst sie für die Ankunft am Mond.', 'You get it for reaching Mars.': 'Du bekommst sie für die Ankunft am Mars.', 'You get it for reaching Ceres.': 'Du bekommst sie für die Ankunft auf Ceres.', 'You get it for reaching Jupiter.': 'Du bekommst sie für die Ankunft am Jupiter.', 'You get it for reaching Io.': 'Du bekommst sie für die Ankunft auf Io.', 'You get it for reaching Saturn.': 'Du bekommst sie für die Ankunft am Saturn.', 'You get it for reaching Uranus.': 'Du bekommst sie für die Ankunft am Uranus.', 'You get it for reaching Pluto.': 'Du bekommst sie für die Ankunft auf Pluto.',
    'A Saturn V before its first flight, November 1967': 'Eine Saturn V vor ihrem ersten Flug, November 1967', 'The Apollo 9 lander over Earth, March 1969': 'Die Mondfähre von Apollo 9 über der Erde, März 1969', 'The rocket with Freedom 7 lifts off, 5 May 1961': 'Die Rakete mit Freedom 7 hebt ab, 5. Mai 1961',
    'A NASA drawing of the X-15, 1961': 'Eine NASA-Zeichnung der X-15, 1961', 'Apollo 17 over the Moon, December 1972': 'Apollo 17 über dem Mond, Dezember 1972', 'On its way to the launch pad, March 2022': 'Auf dem Weg zur Startrampe, März 2022', 'Endeavour near the space station, February 2010': 'Endeavour bei der Raumstation, Februar 2010',
    'The Saturn V took people to the Moon from 1968 to 1972. It was 111 metres tall and flew 13 times.': 'Die Saturn V brachte von 1968 bis 1972 Menschen zum Mond. Sie war 111 Meter hoch und flog 13 Mal.',
    'Six of these landed on the Moon between 1969 and 1972, each with two people on board.': 'Sechs davon landeten zwischen 1969 und 1972 auf dem Mond, jede mit zwei Menschen an Bord.',
    'On 5 May 1961 a Redstone took Alan Shepard into space, the first American up there. The flight lasted 15 minutes.': 'Am 5. Mai 1961 brachte eine Redstone Alan Shepard ins All, als ersten Menschen aus den USA. Der Flug dauerte 15 Minuten.',
    'In 1967 the X-15 flew at 7,274 kilometres an hour. It was dropped from under the wing of a bomber and flew for about ten minutes.': 'Die X-15 flog 1967 mit 7274 Kilometern pro Stunde. Sie wurde unter dem Flügel eines Bombers abgeworfen und flog etwa zehn Minuten.',
    'Three people lived in the cone at the front on their way to the Moon. Only the cone came back to Earth.': 'Auf dem Weg zum Mond lebten drei Menschen vorne im Kegel. Nur der Kegel kam zurück zur Erde.',
    'It flew for the first time in November 2022 and sent a capsule around the Moon and back, with nobody on board.': 'Sie flog im November 2022 zum ersten Mal und schickte eine Kapsel um den Mond und zurück, ohne Menschen an Bord.',
    'The Space Shuttle took off like a rocket and came home like a plane. It flew 135 times between 1981 and 2011, four of them with the Swiss astronaut Claude Nicollier on board.': 'Das Space Shuttle startete wie eine Rakete und kam zurück wie ein Flugzeug. Es flog zwischen 1981 und 2011 135 Mal, vier Mal davon mit dem Schweizer Astronauten Claude Nicollier an Bord.',
    ': for finding all 36 space facts.': ': für alle 36 Weltraum-Fakten.', ': a present.': ': ein Geschenk.',
    'In use': 'Aktiv', '✓ In use': '✓ Aktiv', 'Use it now': 'Jetzt nutzen', 'Flying now': 'Fliegt jetzt', 'Tap to use it': 'Antippen', 'Tap to fly it': 'Antippen',
    ': its space fact is one you haven’t found yet.': ': Den Fakt dazu hast du noch nicht gefunden.',
    ': a weekly prize.': ': ein Wochenpreis.', ': from the supporter set.': ': aus dem Unterstützer-Set.', 'Read it': 'Lesen',
    'Supporter set': 'Unterstützer-Set', 'Top 10 in its week.': 'Top 10 in seiner Woche.',
    'Finish all 8 levels in a day.': 'Schaffe alle 8 Level an einem Tag.', 'Clear three days.': 'Schaffe drei Tage.', 'Clear four days.': 'Schaffe vier Tage.', 'Fly on five different days.': 'Flieg an fünf verschiedenen Tagen.',
    // how to play
    'Fly your rocket through every ring. There are 8 new levels every day.': 'Flieg deine Rakete durch jeden Ring. Jeden Tag gibt es 8 neue Level.',
    'Aim, burn, launch': 'Zielen, Schub, Start', 'Drag to turn the rocket. Slide for a harder burn. Press Launch.': 'Ziehe, um die Rakete zu drehen. Schiebe für mehr Schub. Drücke Start.',
    'Fly through every ring': 'Flieg durch jeden Ring', 'Planets bend your path. Use them.': 'Planeten biegen deine Bahn. Nutze sie.',
    'Fly through every ring.': 'Flieg durch jeden Ring.', 'A daily gravity puzzle': 'Ein tägliches Schwerkraft-Rätsel', '3 levels to try': '3 Level zum Ausprobieren', 'All 3 levels done!': 'Alle 3 Level geschafft!',
    'No tries left': 'Keine Versuche mehr', 'New game': 'Neues Spiel', 'The full game has 8 new levels every day.': 'Das ganze Spiel hat jeden Tag 8 neue Level.',
    'That was the short round for this stand.': 'Das war die kurze Runde für diesen Stand.', 'The full game has 8 new levels every day and real space facts to collect, and it is free.': 'Das ganze Spiel hat jeden Tag 8 neue Level und echte Weltraum-Fakten zum Sammeln, und es ist kostenlos.',
    'Scan the code with your phone to play at home.': 'Scanne den Code mit deinem Handy und spiel zu Hause weiter.', 'moonerang.seandunne.ch': 'moonerang.seandunne.ch',
    'QR code that opens moonerang.seandunne.ch': 'QR-Code, der moonerang.seandunne.ch öffnet',
    'Flyby is now called Moonerang. Your progress came along.': 'Flyby heisst jetzt Moonerang. Dein Fortschritt ist mitgekommen.', 'Aim past the planet and let it bend your path.': 'Ziel am Planeten vorbei und lass ihn deine Bahn biegen.', 'Planets bend your path.': 'Planeten biegen deine Bahn.',
    'A miss stays on screen': 'Ein Fehlversuch bleibt sichtbar', 'And the dotted line gets longer, so you see more of the path.': 'Und die gepunktete Linie wird länger, so siehst du mehr von der Bahn.',
    'Three misses, one hint': 'Drei Fehlversuche, ein Tipp', 'A mark on the slider shows a burn that works.': 'Eine Marke am Regler zeigt einen Schub, der funktioniert.',
    'The boosters only fire at launch. After that the rocket has no engine. Planets pull on it and bend its path. The closer it passes, the sharper the turn. Real spacecraft steer this way.': 'Die Booster zünden nur beim Start. Danach hat die Rakete keinen Antrieb. Planeten ziehen sie an und biegen ihre Bahn. Je näher sie vorbeifliegt, desto enger die Kurve. Echte Raumsonden steuern so.',
    'You get 32 tries a day for all 8 levels.': 'Du hast 32 Versuche pro Tag für alle 8 Level.',
    'Hit a planet and that try is over.': 'Triffst du einen Planeten, ist der Versuch vorbei.',
    'From level 4 you meet black holes, pulsars, warp gates, dust, solar wind and gas giants.': 'Ab Level 4 triffst du auf Schwarze Löcher, Pulsare, Warp-Tore, Staub, Sonnenwind und Gasriesen.',
    'Tap the small rocket at the bottom to change how yours looks.': 'Tippe unten auf die kleine Rakete, um ihr Aussehen zu ändern.',
    'When you finish, you can put your result in the ranking. The game gives you a random name. Only that name, your tries and a random number that stands for this phone are sent.': 'Wenn du fertig bist, kannst du dein Ergebnis in die Rangliste stellen. Das Spiel gibt dir einen zufälligen Namen. Gesendet werden nur dieser Name, deine Versuche und eine Zufallszahl, die für dieses Handy steht.',
    'Keyboard: left and right aim, up and down set power, Shift for bigger steps, Space launches.': 'Tastatur: links und rechts zielen, hoch und runter für den Schub, Umschalt für grössere Schritte, Leertaste startet.',
    'To keep Moonerang on your home screen: tap Share, then Add to Home Screen.': 'So bleibt Moonerang auf deinem Home-Bildschirm: Tippe auf Teilen, dann auf «Zum Home-Bildschirm».',
    'Moonerang rocket set. Hours of quiet fun. Made by DunneWorks.': 'Moonerang, das Raketen-Set. Stunden stiller Freude. Von DunneWorks.',
    'Watch the opening': 'Vorspann ansehen', 'Got it': 'Alles klar',
    'Moonerang': 'Moonerang', 'Voyager 1': 'Voyager 1',
    // the trip and the album
    'Logbook': 'Logbuch', 'My trip': 'Reise', 'My sky': 'Himmel', 'Pages of the logbook': 'Seiten des Logbuchs', 'Every badge is fuel. Fuel takes your rocket to real places, out to where Voyager 1 flies.': 'Jedes Abzeichen ist Treibstoff. Er bringt deine Rakete an echte Orte, bis hinaus zu Voyager 1.',
    // the ending and the trips after it
    'Past the edge, there is almost nothing.': 'Hinter dem Rand ist fast nichts mehr.',
    'But something out here is still calling home.': 'Aber etwas hier draussen funkt noch nach Hause.',
    'Voyager 1. Flying since 1977.': 'Voyager 1. Unterwegs seit 1977.',
    'You caught up with Voyager\u00A01.': 'Du hast Voyager\u00A01 eingeholt.',
    'Nothing people have made is farther from home.': 'Nichts, was Menschen gebaut haben, ist weiter weg von zu Hause.',
    'A new paint for your rocket.': 'Ein neuer Lack für deine Rakete.',
    'Fly to each place again for a better rim.': 'Flieg jeden Ort noch einmal an, für einen besseren Rand.',
    'Keep flying': 'Weiterfliegen',
    'On a later trip, a better rim replaces the old one. A worse one changes nothing.': 'Auf einer späteren Reise ersetzt ein besserer Rand den alten. Ein schlechterer ändert nichts.',
    'You found Voyager 1': 'Du hast Voyager 1 gefunden', 'Past the edge: Voyager 1': 'Hinter dem Rand: Voyager 1',
    'Tap to watch again.': 'Antippen und nochmal ansehen.', 'Reach all 12 places to find it.': 'Erreiche alle 12 Orte, dann findest du sie.',
    'Find Voyager 1.': 'Finde Voyager 1.', ': for finding Voyager 1.': ': fürs Finden von Voyager 1.',
    'A level in 3 tries or fewer gives a badge.': 'Ein Level in höchstens 3 Versuchen gibt ein Abzeichen.',
    'You have reached all 12 places.': 'Du hast alle 12 Orte erreicht.', 'All 12 places reached': 'Alle 12 Orte erreicht', 'Open your logbook': 'Öffne dein Logbuch',
    'Tap a place to see it up close.': 'Tippe auf einen Ort und sieh ihn dir aus der Nähe an.',
    'Seen by Galileo, 1992': 'Gesehen von Galileo, 1992', 'Seen by Viking 1': 'Gesehen von Viking 1', 'Seen by Dawn, 2015': 'Gesehen von Dawn, 2015',
    'Put together from pictures by Cassini, 2000': 'Aus Bildern von Cassini zusammengesetzt, 2000', 'Seen by Galileo, 1999': 'Gesehen von Galileo, 1999', 'Seen by Galileo in the 1990s': 'Gesehen von Galileo in den 1990ern',
    'Seen by Cassini, 2008': 'Gesehen von Cassini, 2008', 'Seen by Cassini': 'Gesehen von Cassini', 'Seen by Voyager 2, 1986': 'Gesehen von Voyager 2, 1986',
    'Seen by Voyager 2, 1989. The blue is stronger than in reality.': 'Gesehen von Voyager 2, 1989. Das Blau ist kräftiger als in Wirklichkeit.', 'Seen by New Horizons, 2015': 'Gesehen von New Horizons, 2015', 'Voyager 1, drawn by an artist': 'Voyager 1, künstlerische Darstellung',
    'Your first stop is the Moon. It takes 4 badges.': 'Dein erster Halt ist der Mond. Dafür brauchst du 4 Abzeichen.',
    'The rim shows how you flew there. Gold: two thirds of the badges on the way were first tries. Silver: one third. Bronze: fewer.': 'Der Rand zeigt, wie du hingeflogen bist. Gold: zwei Drittel der Abzeichen unterwegs auf Anhieb. Silber: ein Drittel. Bronze: weniger.',
    'You got there with a bronze rim.': 'Du bist mit Bronzerand angekommen.', 'You got there with a silver rim.': 'Du bist mit Silberrand angekommen.', 'You got there with a gold rim.': 'Du bist mit Goldrand angekommen.',
    'Bronze': 'Bronze', 'Silver': 'Silber', 'Gold': 'Gold',
    'Station guest': 'Gast der Station', 'A badge for guests of the station. You cannot earn it by playing.': 'Ein Abzeichen für Gäste der Station. Im Spiel kannst du es nicht verdienen.',
    'New space fact.': 'Neuer Fakt.',
    'Special badge collected!': 'Sonderabzeichen gesammelt!', 'You already have this badge.': 'Dieses Abzeichen hast du schon.', 'This badge code is not known.': 'Diesen Abzeichen-Code gibt es nicht.',
    'The Moon': 'Der Mond', 'Mars': 'Mars', 'Ceres': 'Ceres', 'Io': 'Io', 'Europa': 'Europa', 'Saturn': 'Saturn', 'Titan': 'Titan', 'Uranus': 'Uranus', 'Pluto': 'Pluto', 'The edge': 'Der Rand',
    'The Moon is 384,400 kilometres away on average. The Apollo crews took three days to get there.': 'Der Mond ist im Schnitt 384 400 Kilometer entfernt. Die Apollo-Crews brauchten drei Tage bis dorthin.',
    'At its closest, Mars is about 55 million kilometres away. A trip takes about seven months.': 'Wenn der Mars am nächsten ist, sind es etwa 55 Millionen Kilometer. Eine Reise dauert rund sieben Monate.',
    'Ceres is the largest thing in the asteroid belt, about 940 kilometres across. The Dawn probe went into orbit around it in 2015.': 'Ceres ist das Grösste im Asteroidengürtel, etwa 940 Kilometer breit. Die Sonde Dawn schwenkte 2015 in eine Umlaufbahn um sie ein.',
    'Jupiter is 318 times as heavy as Earth. That is more than twice all the other planets put together.': 'Jupiter ist 318-mal so schwer wie die Erde. Das ist mehr als doppelt so viel wie alle anderen Planeten zusammen.',
    'Io has more than 400 active volcanoes. Nothing else in the solar system erupts as much.': 'Io hat mehr als 400 aktive Vulkane. Nichts im Sonnensystem bricht so oft aus.',
    'Under Europa’s shell of ice there is very likely a salt-water ocean, with about twice as much water as all of Earth’s seas.': 'Unter Europas Eispanzer liegt sehr wahrscheinlich ein Salzwasser-Ozean, mit etwa doppelt so viel Wasser wie in allen Meeren der Erde.',
    'Saturn’s main rings are about 270,000 kilometres across. In many places they are only about ten metres thick.': 'Saturns Hauptringe sind etwa 270 000 Kilometer breit. An vielen Stellen sind sie nur rund zehn Meter dick.',
    'Titan is the only moon with thick air, and it has lakes of liquid methane. The Huygens probe landed there in January 2005.': 'Titan ist der einzige Mond mit dichter Luft, und er hat Seen aus flüssigem Methan. Die Sonde Huygens landete dort im Januar 2005.',
    'Uranus lies on its side, tipped over by 98 degrees. One trip round the Sun takes it 84 years.': 'Uranus liegt auf der Seite, um 98 Grad gekippt. Für eine Runde um die Sonne braucht er 84 Jahre.',
    'Neptune has the fastest winds in the solar system, about 2,000 kilometres an hour.': 'Neptun hat die schnellsten Winde im Sonnensystem, etwa 2000 Kilometer pro Stunde.',
    'Pluto has a pale heart about 1,600 kilometres across. Its western half is a plain of nitrogen ice. New Horizons photographed it in July 2015.': 'Pluto hat ein helles Herz, etwa 1600 Kilometer breit. Seine westliche Hälfte ist eine Ebene aus Stickstoff-Eis. New Horizons fotografierte es im Juli 2015.',
    'About 18 billion kilometres out, the wind from the Sun gives way to the gas between the stars. Voyager 1 crossed that line in August 2012.': 'Etwa 18 Milliarden Kilometer draussen weicht der Wind der Sonne dem Gas zwischen den Sternen. Voyager 1 überquerte diese Grenze im August 2012.',
    'This game flies upright.': 'Dieses Spiel fliegt hochkant.', 'Turn your phone.': 'Dreh dein Handy.'
  };

  // Names of rocket parts.
  var NAMES = {
    'Factory': 'Werkslack', 'Sunday best': 'Sonntagsstaat', 'Grand Tour': 'Grand Tour', 'Test pilot': 'Testpilot', 'Night flight': 'Nachtflug', 'Sunbeam': 'Sonnenstrahl',
    'Pale blue': 'Blassblau', 'Little green': 'Kleines Grün', 'Venus': 'Venus', 'Pioneer': 'Pioneer', 'Shadow': 'Schatten', 'Heat shield': 'Hitzeschild', 'Solar wind': 'Sonnenwind',
    'Far side': 'Rückseite', 'Gold mirror': 'Goldspiegel', 'Moon dust': 'Mondstaub', 'Neptune': 'Neptun', 'Jupiter': 'Jupiter', 'Eclipse': 'Finsternis', 'Comet tail': 'Kometenschweif',
    'Mercury': 'Merkur', 'Deep space': 'Tiefes All', 'Polar': 'Polar', 'Halley': 'Halley', 'Brass band': 'Blaskapelle', 'Hot rod': 'Hot Rod',
    'Apollo': 'Apollo', 'Mariner': 'Mariner', 'Saturn': 'Saturn', 'Corona': 'Korona', 'Wormhole': 'Wurmloch', 'Andromeda': 'Andromeda',
    'Golden record': 'Goldene Platte', 'Nebula': 'Nebel', 'Ice comet': 'Eiskomet', 'Ember': 'Glut', 'Orchid': 'Orchidee', 'Aurora': 'Polarlicht', 'High tide': 'Flut',
    'Twin': 'Zwilling', 'Darts': 'Pfeile', 'Heavy lifters': 'Schwerlaster', 'Gold tanks': 'Goldtanks', 'Four-pack': 'Viererpack', 'Long tanks': 'Lange Tanks', 'Titans': 'Titanen', 'Whitewalls': 'Weisswand',
    'Line': 'Linie', 'Breadcrumbs': 'Brotkrumen', 'Comet': 'Komet', 'Morse': 'Morse', 'Beads': 'Perlen', 'Ribbon': 'Band',
    'Ripple': 'Welle', 'Starburst': 'Sternenregen', 'Confetti': 'Konfetti', 'Stardust': 'Sternenstaub', 'Hoops': 'Reifen', 'Pulsar': 'Pulsar', 'Storm': 'Sturm', 'Fireworks': 'Feuerwerk', 'Blue dots': 'Blaue Punkte', 'Rainbow': 'Regenbogen', 'Light speed': 'Lichttempo',
    'Classic': 'Klassik', 'Needle': 'Nadel', 'Capsule': 'Kapsel', 'Saturn V': 'Saturn V', 'Moon lander': 'Mondfähre', 'Redstone': 'Redstone', 'X-15': 'X-15', 'Apollo capsule': 'Apollo-Kapsel', 'SLS': 'SLS', 'Space Shuttle': 'Space Shuttle', 'None': 'Keine'
  };
  var KIND = { 'paint': 'Lack', 'boosters': 'Booster', 'trail': 'Spur', 'ring effect': 'Ring-Effekt', 'finish effect': 'Ziel-Effekt', 'body': 'Rumpf' };
  var KINDS = '(paint|boosters|trail|ring effect|finish effect|body)';
  var THING = { 'a black hole': 'ein Schwarzes Loch', 'warp gates': 'Warp-Tore', 'a pulsar': 'ein Pulsar', 'a dust cloud': 'eine Staubwolke', 'a solar wind': 'ein Sonnenwind', 'a gas giant': 'ein Gasriese' };
  var DAYOF = { 'black hole': 'Schwarzes-Loch', 'pulsar': 'Pulsar', 'warp gate': 'Warp-Tor', 'dust cloud': 'Staub', 'solar wind': 'Sonnenwind', 'gas giant': 'Gasriesen' };
  var DAYS_OF = '(black hole|pulsar|warp gate|dust cloud|solar wind|gas giant)';
  var WD = { Sun: 'So.', Mon: 'Mo.', Tue: 'Di.', Wed: 'Mi.', Thu: 'Do.', Fri: 'Fr.', Sat: 'Sa.' };
  var MO = { Jan: 'Jan.', Feb: 'Feb.', Mar: 'März', Apr: 'Apr.', May: 'Mai', Jun: 'Juni', Jul: 'Juli', Aug: 'Aug.', Sep: 'Sept.', Oct: 'Okt.', Nov: 'Nov.', Dec: 'Dez.' };
  var WHEN = { today: 'heute', tomorrow: 'morgen', soon: 'bald', Sunday: 'Sonntag', Monday: 'Montag', Tuesday: 'Dienstag', Wednesday: 'Mittwoch', Thursday: 'Donnerstag', Friday: 'Freitag', Saturday: 'Samstag' };
  var DATE = '(Sun|Mon|Tue|Wed|Thu|Fri|Sat) (\\d+) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)';

  var REACHED = { 'the Moon': 'den Mond', 'Mars': 'den Mars', 'Jupiter': 'den Jupiter', 'Saturn': 'den Saturn', 'Uranus': 'den Uranus', 'Neptune': 'den Neptun', 'the edge of the Sun’s reach': 'den Rand des Sonnenwinds' };
  function badges(n) { return n + ' Abzeichen'; }
  function name(s) { return NAMES[s] || WORDS[s] || s; }
  function tries(n) { return n + (+n === 1 ? ' Versuch' : ' Versuche'); }
  function triesIn(n) { return n + (+n === 1 ? ' Versuch' : ' Versuchen'); }
  function part(s) { var x = new RegExp('^(.+) ' + KINDS + '$').exec(s); return x ? KIND[x[2]] + ' «' + name(x[1]) + '»' : name(s); }
  function parts(s) { return s.split(', ').map(part).join(', '); }
  function names(s) { return s.split(', ').map(name).join(', '); }
  function date(w, d, mo) { return WD[w] + ', ' + d + '. ' + MO[mo]; }
  function when(s) { var x = /^in (\d+) days$/.exec(s); return x ? 'in ' + x[1] + ' Tagen' : (WHEN[s] || s); }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  // ---------- Sentences with a number or a name in them ----------
  var RULES = [
    [/^Photo: (.+)$/, function (x) { return 'Foto: ' + x[1]; }],
    [/^Card: (.+?)\. (.+)\.$/, function (x) { return 'Karte: ' + name(x[1]) + '. ' + name(x[2]) + '.'; }],
    [/^(\d+) of (\d+) found\. Finish the chapter for the (.+) paint\.$/, function (x) { return x[1] + ' von ' + x[2] + ' gefunden. Für das fertige Kapitel gibt es den Lack «' + name(x[3]) + '».'; }],
    [/^All (\d+) found\. You got the (.+) paint, a card to keep and lessons to go deeper\.$/, function (x) { return 'Alle ' + x[1] + ' gefunden. Du hast den Lack «' + name(x[2]) + '», eine Karte zum Behalten und Lektionen zum Weiterlesen.'; }],
    [/^Chapter finished: (.+)$/, function (x) { return 'Kapitel geschafft: ' + name(x[1]); }],
    [/^Your rocket got the (.+) paint\. Tap for your card\.$/, function (x) { return 'Deine Rakete hat den Lack «' + name(x[1]) + '» bekommen. Antippen für deine Karte.'; }],
    [/^Finish the chapter “(.+)” in Space facts\.$/, function (x) { return 'Schaffe bei den Weltraum-Fakten das Kapitel «' + name(x[1]) + '».'; }],
    [/^: for finishing the chapter “(.+)”\.$/, function (x) { return ': für das Kapitel «' + name(x[1]) + '».'; }],
    [/^Chapter (\d+) of (\d+)$/, function (x) { return 'Kapitel ' + x[1] + ' von ' + x[2]; }],
    [/^Card: chapter complete, (.+)$/, function (x) { return 'Karte: Kapitel geschafft, ' + name(x[1]); }],
    [/^Level (\d+) of (\d+)$/, function (x) { return 'Level ' + x[1] + ' von ' + x[2]; }],
    [/^LEVEL (\d+)$/, function (x) { return 'LEVEL ' + x[1]; }],
    [/^(\d+) of (\d+)$/, function (x) { return x[1] + ' von ' + x[2]; }],
    [/^(\d+) of (\d+) facts$/, function (x) { return x[1] + ' von ' + x[2] + ' Fakten'; }],
    [/^(\d+) new$/, function (x) { return x[1] + ' neu'; }],
    [/^Done in (\d+) tries\.$/, function (x) { return 'Geschafft in ' + triesIn(x[1]) + '.'; }],
    [/^(A black hole|Warp gates|A pulsar|A dust cloud|A solar wind|A gas giant) and (a black hole|warp gates|a pulsar|a dust cloud|a solar wind|a gas giant)\.$/, function (x) { return cap(THING[x[1].toLowerCase()]) + ' und ' + THING[x[2]] + '.'; }],
    [/^(\d) of (\d) rings\.$/, function (x) { return x[1] + ' von ' + x[2] + ' Ringen.'; }],
    [/^(\d+) tries left today\.$/, function (x) { return 'Noch ' + x[1] + ' Versuche heute.'; }],
    [/^Tries used\. (.+)\.$/, function (x) { return 'Verbrauchte Versuche. ' + x[1].replace(/level/g, 'Level') + '.'; }],
    // the trip
    [/^Next stop: ([^.]+)(\.?)$/, function (x) { return 'Nächster Halt: ' + (WORDS[x[1]] || NAMES[x[1]] || x[1]) + x[2]; }],
    [/^Trip (\d+)$/, function (x) { return 'Reise ' + x[1]; }],
    [/^Trip (\d+)\.$/, function (x) { return 'Reise ' + x[1] + '.'; }],
    [/^Trip (\d+) has started\.$/, function (x) { return 'Reise ' + x[1] + ' hat begonnen.'; }],
    [new RegExp('^Found on ' + DATE + '\\.$'), function (x) { return ('Gefunden am ' + date(x[1], x[2], x[3]) + '.').replace('..', '.'); }],
    [/^(\d+) more badges?\.$/, function (x) { return 'Noch ' + badges(x[1]) + '.'; }],
    [/^(\d+) more$/, function (x) { return 'noch ' + x[1]; }],
    [/^(\d+) badges? today\.$/, function (x) { return 'Heute ' + badges(x[1]) + '.'; }],
    [/^(\d+) of (\d+) badges$/, function (x) { return x[1] + ' von ' + badges(x[2]); }],
    [/^You reached (.+)!$/, function (x) { return 'Du hast ' + (REACHED[x[1]] || x[1]) + ' erreicht!'; }],
    [/^Your next stop\. (\d+) more badges?\.$/, function (x) { return 'Dein nächster Halt. Noch ' + badges(x[1]) + '.'; }],
    [/^It takes (\d+) badges in all\. You have (\d+)\.$/, function (x) { return 'Braucht insgesamt ' + badges(x[1]) + '. Du hast ' + x[2] + '.'; }],
    [new RegExp('^Collected on ' + DATE + '\\.$'), function (x) { return ('Gesammelt am ' + date(x[1], x[2], x[3]) + '.').replace('..', '.'); }],
    // dates and the day line
    [/^Day (\d+)$/, function (x) { return 'Tag ' + x[1]; }],
    [new RegExp('^You flew this on ' + DATE + '$'), function (x) { return 'Das bist du am ' + date(x[1], x[2], x[3]) + ' geflogen'; }],
    [/^(\d+) of 88$/, function (x) { return x[1] + ' von 88'; }],
    [new RegExp('^' + DATE + '$'), function (x) { return date(x[1], x[2], x[3]); }],
    [new RegExp('^' + DATE + ' to ' + DATE + '$'), function (x) { return date(x[1], x[2], x[3]) + ' bis ' + date(x[4], x[5], x[6]); }],
    [/^(\d+) pilots?$/, function (x) { return x[1] + (+x[1] === 1 ? ' Pilot' : ' Piloten'); }],
    // home
    [new RegExp('^Today is a ' + DAYS_OF + ' day\\.$'), function (x) { return 'Heute ist ' + DAYOF[x[1]] + '-Tag.'; }],
    [new RegExp('^Tomorrow is a ' + DAYS_OF + ' day\\.$'), function (x) { return 'Morgen ist ' + DAYOF[x[1]] + '-Tag.'; }],
    [/^(\d+) levels?, (\d+) tr(?:y|ies)\.$/, function (x) { return x[1] + ' Level, ' + tries(x[2]) + '.'; }],
    [/^Level (\d+) took (\d+) of them\.$/, function (x) { return 'Level ' + x[1] + ' brauchte ' + x[2] + ' davon.'; }],
    [/^You’ve played (\d+) days in a row\.$/, function (x) { return x[1] + ' Tage in Folge gespielt.'; }],
    [/^Your best: (\d+) tr(?:y|ies)\.$/, function (x) { return 'Dein Bestwert: ' + tries(x[1]) + '.'; }],
    [/^You finished all 8 levels in (\d+) tr(?:y|ies)\.$/, function (x) { return 'Alle 8 Level in ' + triesIn(x[1]) + ' geschafft.'; }],
    [/^You got to level (\d+) of (\d+)\.$/, function (x) { return 'Bis Level ' + x[1] + ' von ' + x[2] + ' gekommen.'; }],
    [/^New levels in (?:(\d+) h )?(\d+) min\.$/, function (x) { return 'Neue Level in ' + (x[1] ? x[1] + ' h ' : '') + x[2] + ' min.'; }],
    [/^New space fact: (.+) \((.+)\)$/, function (x) { return 'Neuer Fakt: ' + tr(x[1]) + ' (' + part(x[2]) + ')'; }],
    [/^(\d+) new space facts, and (\d+) new parts for your rocket$/, function (x) { return x[1] + ' neue Fakten und ' + x[2] + ' neue Teile für deine Rakete'; }],
    [/^New for your rocket: (.+?)(?: and (\d+) more)?\.?$/, function (x) { return 'Neu für deine Rakete: ' + names(x[1]) + (x[2] ? ' und ' + x[2] + ' weitere' : '') + (/\.$/.test(x[0]) ? '.' : ''); }],
    [/^You’re (\d+)(?:st|nd|rd|th)$/, function (x) { return 'Platz ' + x[1]; }],
    [/^the (.+) paint$/, function (x) { return 'Lack «' + name(x[1]) + '»'; }],
    [/^the (.+) paint\. You already have it\.$/, function (x) { return 'der Lack «' + name(x[1]) + '». Du hast ihn schon.'; }],
    [/^you’re (\d+)(?:st|nd|rd|th)\. Stay in the top 10 until Sunday and win the (.+) paint\. (.+)$/, function (x) { return 'Platz ' + x[1] + '. Bleib bis Sonntag in den Top 10 und gewinne den Lack «' + name(x[2]) + '». ' + tr(x[3]); }],
    [/^be in the top 10 on Sunday and win the (.+) paint\. (.+)$/, function (x) { return 'Die Top 10 am Sonntag gewinnen den Lack «' + name(x[1]) + '». ' + tr(x[2]); }],
    [/^(\d+) days? left\.$/, function (x) { return 'Noch ' + x[1] + (+x[1] === 1 ? ' Tag.' : ' Tage.'); }],
    [/^You finished (\d+)(?:st|nd|rd|th) last week\. The (.+) paint is yours\.$/, function (x) { return 'Du warst letzte Woche auf Platz ' + x[1] + '. Der Lack «' + name(x[2]) + '» gehört dir.'; }],
    // result
    [/^All 8 levels in (\d+) tr(?:y|ies)$/, function (x) { return '8 Level in ' + triesIn(x[1]); }],
    [/^All 3 levels in (\d+) tr(?:y|ies)$/, function (x) { return '3 Level in ' + triesIn(x[1]); }],
    [/^A new game starts in (\d+) s\.$/, function (x) { return 'Ein neues Spiel startet in ' + x[1] + ' s.'; }],
    [/^No tries left at level (\d+)$/, function (x) { return 'Bei Level ' + x[1] + ' war Schluss'; }],
    [/^Tries used at each level: (.*?)( \(no tries left at the last one\))?$/, function (x) { return 'Versuche pro Level: ' + x[1] + (x[2] ? ' (beim letzten keine Versuche mehr)' : ''); }],
    [/^Badges\. Tries used at each level: (.*)\.$/, function (x) { return 'Abzeichen. Versuche pro Level: ' + x[1] + '.'; }],
    [/^You ran out of tries at level (\d+)\.$/, function (x) { return 'Bei Level ' + x[1] + ' hattest du keine Versuche mehr.'; }],
    [/^New space fact: (.+)\. Your rocket got the (.+)\.$/, function (x) { return 'Neuer Fakt: ' + tr(x[1]) + '. Deine Rakete bekommt: ' + part(x[2]) + '.'; }],
    [/^You found (\d+) space facts today\. Your rocket got: (.+)\.$/, function (x) { return 'Heute ' + x[1] + ' Fakten gefunden. Deine Rakete bekommt: ' + parts(x[2]) + '.'; }],
    [/^Your rocket got: (.+)\.$/, function (x) { return 'Deine Rakete bekommt: ' + parts(x[1]) + '.'; }],
    [/^Next run in (\d\d:\d\d:\d\d)$/, function (x) { return 'Neue Level in ' + x[1]; }],
    [/^(\d+)(?:st|nd|rd|th) of (\d+) today(?:, (\d+)(?:st|nd|rd|th) this week)?$/, function (x) { return 'Platz ' + x[1] + ' von ' + x[2] + ' heute' + (x[3] ? ', Platz ' + x[3] + ' diese Woche' : ''); }],
    [/^Each day you finish gives you (\d+) points, minus the tries you used\.$/, function (x) { return 'Jeder geschaffte Tag gibt dir ' + x[1] + ' Punkte, minus deine Versuche.'; }],
    // space facts
    [/^You’ve found (\d+) of (\d+)$/, function (x) { return x[1] + ' von ' + x[2] + ' gefunden'; }],
    [/^Gives the (.+)$/, function (x) { return 'Gibt: ' + part(x[1]); }],
    [new RegExp('^Finish a ' + DAYS_OF + ' day \\((.+)\\)$'), function (x) { return 'Am ' + DAYOF[x[1]] + '-Tag (' + when(x[2]) + ')'; }],
    [/^Today: 8 levels, (\d+) tries\. Not started\.$/, function (x) { return 'Heute: 8 Level, ' + x[1] + ' Versuche. Noch nicht begonnen.'; }],
    [/^Today: no tries left at level (\d+)\. New levels at midnight\.$/, function (x) { return 'Heute: keine Versuche mehr bei Level ' + x[1] + '. Neue Level um Mitternacht.'; }],
    [/^Today: on level (\d+) of (\d+)\.$/, function (x) { return 'Heute: bei Level ' + x[1] + ' von ' + x[2] + '.'; }],
    // how a part is earned
    [/^You get it for all 36 space facts\. You have (\d+)\.$/, function (x) { return 'Du bekommst es für alle 36 Weltraum-Fakten. Du hast ' + x[1] + '.'; }],
    [/^In about (\d+) days$/, function (x) { return 'In etwa ' + x[1] + ' Tagen'; }],
    [/^(\d+) of 36 space facts$/, function (x) { return x[1] + ' von 36 Fakten'; }],
    [/^Finish all 8, (\d+) days in a row\.$/, function (x) { return 'Schaffe alle 8, ' + x[1] + ' Tage in Folge.'; }],
    [/^Finish all 8 on (\d+) days\.$/, function (x) { return 'Schaffe alle 8 an ' + x[1] + ' Tagen.'; }],
    [/^Finish all 8 in (\d+) tries or fewer\.$/, function (x) { return 'Schaffe alle 8 in höchstens ' + x[1] + ' Versuchen.'; }],
    [/^Play on (\d+) days\.$/, function (x) { return 'Spiele an ' + x[1] + ' Tagen.'; }],
    // my rocket
    [/^: from the space fact “(.+)”\.$/, function (x) { return ': aus dem Weltraum-Fakt «' + tr(x[1]) + '».'; }],
    [new RegExp('^: the ' + KINDS + ' you start with\\.$'), function (x) { return ': ' + KIND[x[1]] + ' vom Start.'; }],
    [new RegExp('^(.+) ' + KINDS + '$'), function (x) { return NAMES[x[1]] ? KIND[x[2]] + ' «' + NAMES[x[1]] + '»' : null; }]
  ];

  // The 36 space facts, in the order of stories.js: title, then text.
  var FACTS = [
    ['Der blassblaue Punkt', 'Am 14. Februar 1990 drehte Voyager 1 ihre Kamera um und fotografierte aus sechs Milliarden Kilometern Entfernung unser Zuhause. Die Erde füllte weniger als ein einziges Pixel. Kurz darauf wurde die Kamera für immer abgeschaltet.'],
    ['Die Grand Tour', 'Etwa alle 175 Jahre stehen die äusseren Planeten so, dass eine Sonde von einem zum nächsten schwingen kann. Voyager 2 startete 1977 und flog auf dieser Linie an Jupiter, Saturn, Uranus und Neptun vorbei. Die letzten beiden hat seither nichts anderes besucht.'],
    ['Geliehener Schwung', 'Im Februar 1974 flog Mariner 10 dicht an der Venus vorbei und liess den Planeten ihre Bahn nach innen zum Merkur biegen. Sie war die erste Raumsonde, die die Schwerkraft eines Planeten nutzte, um einen anderen zu erreichen.'],
    ['Der lange Weg nach Hause', 'Als im April 1970 auf Apollo 13 ein Sauerstofftank platzte, gab es kein Umkehren. Die Crew flog weiter, schwang hinter die Rückseite des Mondes und liess sich von seiner Schwerkraft zurück zur Erde lenken.'],
    ['Sagittarius A*', 'Im Zentrum unserer Galaxie, 27 000 Lichtjahre entfernt, sitzt ein Schwarzes Loch mit der Masse von vier Millionen Sonnen. Wir kennen es durch die Sterne, die es umkreisen. Einer von ihnen braucht für eine Runde sechzehn Jahre.'],
    ['Ein Bild vom Nichts', 'Im April 2019 zeigten Radioteleskope rund um die Welt, zusammengeschaltet zu einer Schüssel so gross wie die Erde, zum ersten Mal den Schatten eines Schwarzen Lochs. Es liegt in der Galaxie M87, 55 Millionen Lichtjahre entfernt.'],
    ['Kleine grüne Männchen', 'Im Jahr 1967 entdeckte Jocelyn Bell Burnell einen Radiopuls, der alle 1,3 Sekunden eintraf, zu regelmässig, um natürlich zu wirken. Eine Zeit lang hiess er LGM-1, für «little green men». Es war ein rotierender toter Stern: der erste Pulsar.'],
    ['Der schnellste Kreisel', 'Ein Pulsar dreht sich 716-mal pro Sekunde, schneller als ein Küchenmixer. Er ist ein Stern, schwerer als die Sonne, zusammengepresst zu einer Kugel von nur zwanzig bis dreissig Kilometern Durchmesser.'],
    ['Die Sonne berühren', 'Am 24. Dezember 2024 flog die Parker Solar Probe sechs Millionen Kilometer über der Sonnenoberfläche vorbei, mit rund 690 000 Kilometern pro Stunde. Sie brauchte sieben Vorbeiflüge an der Venus, um genug Tempo zu verlieren und so nah heranzufallen.'],
    ['Wo der Sonnenwind endet', 'Im August 2012, achtzehn Milliarden Kilometer entfernt, überquerte Voyager 1 die Grenze, an der der Wind der Sonne dem dünnen Gas zwischen den Sternen weicht. Sie war das erste von Menschen gebaute Ding, das hinausflog.'],
    ['Ein Lichttag', 'Im November 2026 war Voyager 1 als erste Sonde einen ganzen Lichttag von der Erde entfernt. Ein Funkbefehl, der mit Lichtgeschwindigkeit reist, braucht jetzt einen Tag bis dorthin. Die Antwort braucht einen weiteren Tag zurück.'],
    ['Vier Schubser bis Saturn', 'Cassini war zu schwer, um direkt zum Saturn zu fliegen. Sie flog zweimal an der Venus vorbei, dann an der Erde, dann am Jupiter, wurde jedes Mal schneller und kam 2004 an. Sie blieb dreizehn Jahre.'],
    ['Zehn Jahre Verfolgung', 'Rosetta verliess die Erde 2004, um einen Kometen einzuholen. Sie brauchte drei Vorbeiflüge an der Erde, einen am Mars und zehn Jahre, um so schnell zu sein wie der Komet. Im November 2014 setzte ihr Landegerät auf der Oberfläche auf.'],
    ['Drei Jahre gespart', 'Im Jahr 2007 flog New Horizons am Jupiter vorbei und war danach vier Kilometer pro Sekunde schneller. Dieser eine Vorbeiflug verkürzte die Reise zum Pluto um drei Jahre. Sie kam im Juli 2015 an.'],
    ['Die Rückseite', 'Niemand hatte die Rückseite des Mondes gesehen, bis Luna 3 im Oktober 1959 hinter ihm vorbeiflog und die ersten Fotos machte. Die Schwerkraft des Mondes bog die Bahn der Sonde zurück zur Erde.'],
    ['Ein Parkplatz', 'Anderthalb Millionen Kilometer von der Erde entfernt, auf der Seite, die von der Sonne wegzeigt, wirken die Anziehung von Sonne und Erde so zusammen, dass eine Sonde das ganze Jahr mit unserem Planeten Schritt halten kann. Von dort beobachtet das James-Webb-Teleskop.'],
    ['Der nächste Stern', 'Nach der Sonne ist Proxima Centauri der nächste Stern, 4,2 Lichtjahre entfernt. Mit dem Tempo von Voyager 1 würde die Reise etwa 74 000 Jahre dauern.'],
    ['Andromeda', 'In einer dunklen Nacht siehst du die Andromedagalaxie ohne Teleskop. Ihr Licht ist vor 2,5 Millionen Jahren aufgebrochen, lange bevor es Menschen gab, die nach oben schauten.'],
    ['Der Mond geht', 'Der Mond entfernt sich jedes Jahr etwa 3,8 Zentimeter von der Erde. Wir wissen das, weil Apollo-Crews Spiegel auf seiner Oberfläche zurückliessen. Wir schicken noch heute Laserstrahlen dorthin, und die Spiegel werfen sie zurück.'],
    ['Ein langsamer Tag', 'Die Venus braucht 243 Erdtage für eine Drehung und 225 für eine Runde um die Sonne. Eine volle Drehung dauert also länger als ihr Jahr. Und sie dreht sich rückwärts.'],
    ['Ein Jahr alt', 'Neptun wurde 1846 entdeckt. Er braucht so lange um die Sonne, dass er seine erste volle Runde seit damals erst 2011 beendet hat.'],
    ['Leicht wie Wasser', 'Saturn ist der einzige Planet, der weniger dicht ist als Wasser. In einem Ozean, der gross genug wäre, würde er schwimmen.'],
    ['Der Anteil der Sonne', 'Die Sonne enthält 99,86 Prozent der gesamten Masse des Sonnensystems. Das meiste vom Rest ist Jupiter. Alles andere, die Erde eingeschlossen, ist ein Rundungsfehler.'],
    ['Der Balancepunkt', 'Jupiter kreist nicht ganz um die Sonne. Beide kreisen um einen gemeinsamen Punkt, der knapp über der Sonnenoberfläche liegt. Deshalb wackelt die Sonne, während Jupiter seine Runde dreht.'],
    ['Immer noch im Fall', 'Auf der Raumstation ist die Schwerkraft etwa neun Zehntel so stark wie am Boden. Die Crew schwebt, weil sie die ganze Zeit fällt, rund um die Erde, einmal alle neunzig Minuten.'],
    ['Eine Sonne, klein wie ein Dorf', 'Würde man die Sonne zu einem Schwarzen Loch zusammenpressen, wäre es etwa sechs Kilometer breit. Die Erde würde nicht hineingezogen. Sie bliebe auf derselben Bahn, im Dunkeln.'],
    ['Wurmlöcher, auf dem Papier', 'Im Jahr 1935 zeigten Einstein und Nathan Rosen, dass die Gleichungen der Schwerkraft eine Brücke zwischen zwei weit entfernten Orten erlauben. Gesehen hat noch niemand eine. Die Warp-Tore in diesem Spiel sind von dieser Seite geliehen.'],
    ['Ein Geständnis', 'Ein echter Pulsar ist der Kern eines toten Sterns und zieht alles in seiner Nähe heftig an. Die in diesem Spiel stossen stattdessen ab, weil das ein besseres Rätsel ergibt.'],
    ['Staub von anderswo', 'Jedes Jahr sinken Tausende Tonnen Staub von Kometen und Asteroiden auf die Erde. Die meisten Körner sind zu klein, um sie zu sehen. Ein wenig davon liegt auf deinem Dach.'],
    ['Wohin der Schweif zeigt', 'Der Gasschweif eines Kometen zieht nicht hinter ihm her. Der Wind der Sonne, etwa 400 Kilometer pro Sekunde schnell, drückt den Schweif gerade von der Sonne weg, egal wohin der Komet fliegt.'],
    ['Bremsen für Merkur', 'Zur Sonne hin zu fallen ist leicht. Dort anzuhalten ist schwer. BepiColombo brauchte neun Vorbeiflüge, einen an der Erde, zwei an der Venus und sechs am Merkur selbst, um genug abzubremsen. Im November 2026 schwenkte sie in die Umlaufbahn ein, acht Jahre nach dem Start.'],
    ['Leere', 'Zwischen den Galaxien gibt es im Schnitt weniger als ein Atom pro Kubikmeter Raum. Der grösste Teil des Universums ist so.'],
    ['Die Erste, die ging', 'Im Dezember 1973 flog Pioneer 10 als erste Sonde am Jupiter vorbei, und der Planet schleuderte sie so schnell weiter, dass sie das Sonnensystem verlässt. Ihr letztes schwaches Signal wurde im Januar 2003 empfangen.'],
    ['Obendrüber', 'Keine Rakete konnte eine Sonde über die Pole der Sonne schicken. Also flog Ulysses zuerst zum Jupiter, und im Februar 1992 kippte die Schwerkraft des Planeten ihre Bahn nach oben, aus der Ebene heraus, in der die Planeten kreisen.'],
    ['Acht Minuten', 'Sonnenlicht braucht acht Minuten und zwanzig Sekunden bis zu uns. Die Schwerkraft ist genauso schnell. Würde die Sonne verschwinden, würde die Erde noch acht Minuten lang um die leere Stelle kreisen.'],
    ['Halley, auf dem Rückweg', 'Der Halleysche Komet kam zuletzt 1986 vorbei. Im Dezember 2023 erreichte er jenseits von Neptun seinen fernsten Punkt und begann den langen Fall zurück. 2061 ist er wieder da.']
  ];
  (root.FlybyStories || []).forEach(function (s, i) { if (FACTS[i]) { WORDS[s.t] = FACTS[i][0]; WORDS[s.s] = FACTS[i][1]; } });

  // ---------- The German for one piece of text ----------
  var done = {}, german = {};
  function one(s) {
    if (WORDS.hasOwnProperty(s)) return WORDS[s];
    for (var i = 0; i < RULES.length; i++) { var x = RULES[i][0].exec(s); if (x) { var out = RULES[i][1](x); if (out !== null) return out; } }
    return NAMES.hasOwnProperty(s) ? NAMES[s] : null;
  }
  // Whole text first. If that fails, piece by piece: the game often joins
  // sentences with a space and facts with a middle dot.
  function tr(s) {
    if (done.hasOwnProperty(s)) return done[s];
    if (german[s]) return s;                 // already German: the page showed us our own work
    var out = one(s);
    if (out === null) {
      var k, bits, hit, res;
      for (k = 0; k < 2 && out === null; k++) {
        bits = k === 0 ? s.split(' \u00B7 ') : sentences(s);
        if (bits.length < 2) continue;
        hit = 0;
        res = bits.map(function (b) { var nm = k === 0 && /^(.+) (body|paint)$/.exec(b), t = nm && NAMES[nm[1]] ? NAMES[nm[1]] : one(b); if (t === null && k === 0) { t = tr(b); if (t === b) t = null; } if (t !== null) hit++; return t === null ? b : t; });
        if (hit) { out = res.join(k === 0 ? ' \u00B7 ' : ' '); res.forEach(function (b) { german[b] = 1; }); }
      }
    }
    if (out === null) { if (/[A-Za-z]{3}/.test(s) && !german[s]) missed[s] = 1; out = s; }
    else german[out] = 1;
    done[s] = out;
    return out;
  }
  // Cut a text into its sentences. Done by hand, because old iPhones cannot read the short way of writing it.
  function sentences(s) {
    var out = [], re = /[.!?\u2026]\s+/g, last = 0, x;
    while ((x = re.exec(s))) { out.push(s.slice(last, x.index + 1)); last = re.lastIndex; }
    out.push(s.slice(last));
    return out;
  }
  function swap(text) {
    var core = text.trim();
    if (!core || !/[A-Za-z]/.test(core)) return text;
    var out = tr(core);
    return out === core ? text : text.replace(core, function () { return out; });
  }

  // ---------- Watch the page ----------
  var ATTRS = ['aria-label', 'placeholder', 'title'];
  function node(n) {
    if (n.nodeType === 3) {
      var p = n.parentNode;
      if (!p || (p.nodeName === 'SCRIPT' || p.nodeName === 'STYLE' || (p.closest && p.closest('[data-keep], .nm')))) return;
      var t = swap(n.nodeValue); if (t !== n.nodeValue) n.nodeValue = t;
    } else if (n.nodeType === 1) {
      if (n.hasAttribute('data-keep')) return;
      for (var a = 0; a < ATTRS.length; a++) if (n.hasAttribute(ATTRS[a])) { var v = n.getAttribute(ATTRS[a]), w = swap(v); if (w !== v) n.setAttribute(ATTRS[a], w); }
      for (var c = n.firstChild; c; c = c.nextSibling) node(c);
    }
  }
  node(document.body);
  function onChange(list) {
    for (var i = 0; i < list.length; i++) {
      var r = list[i];
      if (r.type === 'childList') for (var j = 0; j < r.addedNodes.length; j++) node(r.addedNodes[j]);
      else if (r.type === 'characterData') node(r.target);
      else if (!(r.target.closest && r.target.closest('[data-keep]'))) { var v = r.target.getAttribute(r.attributeName); if (v !== null) { var w = swap(v); if (w !== v) r.target.setAttribute(r.attributeName, w); } }
    }
  }
  var watch = new MutationObserver(onChange);
  watch.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  // The game calls this before it measures anything it has just written. Without it the measuring happens while the
  // words are still English, and the German words that follow are wider or take one more line.
  root.FlybyLang.flush = function () { onChange(watch.takeRecords()); };
  // for text that is drawn on a canvas, where the page watcher never sees it
  root.FlybyLang.t = tr;
})(window);
