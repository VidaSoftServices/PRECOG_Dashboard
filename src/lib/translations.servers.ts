/**
 * Hungarian texts of the installation's servers (registry, roles, Companies and Device id ranges, the server's key, the connection test, the Device's server), keyed by the English text. It also holds the refusals of the API
 * that the Servers tab and the Device page show (the API's texts are English; a text it sends is looked up here by t()).
 */
export const HU_SERVERS: Record<string, string> = {
  Servers: 'Szerverek',
  Server: 'Szerver',
  'Server:': 'Szerver:',
  'No server': 'Nincs szerver',
  'Add a server': 'Szerver hozzáadása',
  'Edit server': 'Szerver szerkesztése',
  'Delete server': 'Szerver törlése',
  'Server added': 'Szerver hozzáadva',
  'Server updated': 'Szerver frissítve',
  'Server deleted': 'Szerver törölve',
  'Device server updated': 'Az eszköz szervere frissítve',
  'This server': 'Ez a szerver',
  'No servers registered yet': 'Még nincs regisztrált szerver',
  Address: 'Cím',
  Port: 'Port',
  Notes: 'Megjegyzés',
  Connection: 'Kapcsolat',
  'Secure (https)': 'Biztonságos (https)',
  'Not secure (http)': 'Nem biztonságos (http)',
  'First Device id': 'Első eszközazonosító',
  'Last Device id': 'Utolsó eszközazonosító',
  'Host name, DNS name or IP address - without https://, port or path.': 'Gépnév, DNS-név vagy IP-cím – https://, port és elérési út nélkül.',
  'Device ids {0} to {1}': '{0}. – {1}. eszközazonosító',
  'No reserved Device id range': 'Nincs fenntartott eszközazonosító-tartomány',
  '{0} Device(s)': '{0} eszköz',
  'A server with Devices cannot be deleted - move its Devices to another server first.': 'Eszközökkel rendelkező szerver nem törölhető – előbb helyezd át az eszközeit másik szerverre.',
  'Remove the server {0} from the registry? Nothing else changes.': 'Eltávolítod a(z) {0} szervert a nyilvántartásból? Más nem változik.',
  'The registered server of the Company this Device lives on. A server with a reserved Device id range only accepts Devices inside it.':
    'A cég regisztrált szervere, amelyen ez az eszköz él. A fenntartott eszközazonosító-tartománnyal rendelkező szerver csak a tartományon belüli eszközöket fogadja.',
  'Company profile, Locations, Device groups, the Device-class reference catalog and the Company servers.': 'Cégprofil, helyszínek, eszközcsoportok, az eszközosztályok katalógusa és a cég szerverei.',

  // Replication of the identity from the master to a replica
  Replication: 'Replikáció',
  'Key issued': 'Kulcs kiadva',
  'No key': 'Nincs kulcs',
  'Up to date': 'Naprakész',
  Behind: 'Le van maradva',
  'Create a new key': 'Új kulcs létrehozása',
  'Revoke key': 'Kulcs visszavonása',
  'Without a key this server cannot pull users, roles and Devices from the master.': 'Kulcs nélkül ez a szerver nem tudja lehúzni a felhasználókat, szerepköröket és eszközöket a masterről.',
  'Last pull seen by the master: {0}': 'A master által látott utolsó lehúzás: {0}',
  'The master has not seen a pull from this server since it started.': 'A master az indulása óta nem látott lehúzást ettől a szervertől.',
  'Key created {0}': 'Kulcs létrehozva: {0}',
  'Check replica': 'Replika ellenőrzése',
  'Sync now': 'Szinkronizálás most',
  'Synchronizing…': 'Szinkronizálás…',
  'The replica is synchronized': 'A replika szinkronizálva',
  'Last successful pull: {0}': 'Utolsó sikeres lehúzás: {0}',
  never: 'még soha',
  'Not configured: the master address, the key and the server id are all needed in its .env file.': 'Nincs beállítva: a .env fájlban a master címe, a kulcs és a szerver azonosítója is kell.',
  '{0} Device deletion(s) not yet told to the master': '{0} eszköztörlésről még nem szólt a masternek',
  'This server answers as a master, not as a replica (Server__Role is not Replica).': 'Ez a szerver masterként válaszol, nem replikaként (a Server__Role nem Replica).',
  'The browser cannot reach this server from an https page because it is not secure (http).': 'A böngésző https oldalról nem éri el ezt a szervert, mert nem biztonságos (http).',

  // Refusals of the API (and the same checks made in the form)
  'The name is required and at most 200 characters.': 'A név kötelező, legfeljebb 200 karakter.',
  'The address must be a host name, DNS name, IPv4 or IPv6 address, without scheme, port or path.': 'A cím gépnév, DNS-név, IPv4- vagy IPv6-cím lehet, séma, port és elérési út nélkül.',
  'The port must be between 1 and 65535.': 'A port 1 és 65535 között legyen.',
  'The notes are at most 1000 characters.': 'A megjegyzés legfeljebb 1000 karakter.',
  'The Device id range needs both ends, between 1 and 32767, the first not above the last.': 'Az eszközazonosító-tartományhoz mindkét vég kell, 1 és 32767 között, az első nem lehet nagyobb az utolsónál.',
  'A server with this name already exists.': 'Már van ilyen nevű szerver.',
  'The Device id range overlaps the range of the server {0} ({1}-{2}).': 'Az eszközazonosító-tartomány átfed a(z) {0} szerver tartományával ({1}–{2}).',
  'A Device assigned to this server has an id outside this range.': 'A szerverhez rendelt egyik eszköz azonosítója a tartományon kívül esik.',
  'Devices are still assigned to this server. Move them to another server first.': 'A szerverhez még vannak eszközök rendelve. Előbb helyezd át őket másik szerverre.',
  'The server this Device lives on has not reported lately, so it cannot be checked whether the Device already has Sensors there. Try again when that server has synchronized.':
    'Az a szerver, amelyen az eszköz él, mostanában nem jelentkezett, ezért nem ellenőrizhető, hogy az eszköznek van-e már ott Sensora. Próbáld újra, ha az a szerver szinkronizált.',
  'The chosen server is disabled.': 'A kiválasztott szerver le van tiltva.',
  'The server of a Device can be changed only while it has no Sensors (and so no telemetry). Delete its Sensors or the Device first.':
    'Az eszköz szervere csak addig módosítható, amíg nincs Sensora (így telemetriája sem). Előbb töröld a Sensorait vagy az eszközt.',
  'This server is a replica: users, roles, Devices and DevicePrincipals are changed on the master server only. Make this change there.':
    'Ez a szerver másodpéldány (replika): a felhasználókat, szerepköröket, eszközöket és DevicePrincipalokat csak a master szerveren lehet módosítani. Ott végezd el a változtatást.',
  'This Device lives on another server, where its data is. Delete it there.': 'Ez az eszköz másik szerveren él, ott van az adata. Ott töröld.',
  'The Device id range of the chosen server ({0}-{1}) is full.': 'A kiválasztott szerver eszközazonosító-tartománya ({0}–{1}) betelt.',
  'The Device id range of this server ({0}-{1}) is full.': 'Ennek a szervernek az eszközazonosító-tartománya ({0}–{1}) betelt.',
  'The server can no longer be changed: this Device already has Sensors, so its data is on its server.': 'A szerver már nem módosítható: az eszköznek már vannak Sensorai, így az adata a szerverén van.',
  'Server the Device lives on': 'A szerver, amelyen az eszköz él',
  "Optional. The Device id comes from this server's reserved range and only this server accepts its data. It can be changed until the Device has Sensors.":
    'Nem kötelező. Az eszközazonosítót a szerver fenntartott tartományából kapja, és az eszköz adatát csak ez a szerver fogadja. Addig módosítható, amíg az eszköznek nincs Sensora.',
  'Device {0} is outside the Device id range of this server ({1}-{2}).': 'A(z) {0}. eszköz a szerver eszközazonosító-tartományán ({1}–{2}) kívül esik.',
  'Something went wrong.': 'Valami hiba történt.',
  'The servers of your Company. They are registered by the platform administrator; each Device says on its own page which server it lives on.':
    'A cég szerverei. A platform adminisztrátor veszi fel őket; minden eszköz a saját oldalán mutatja, melyik szerveren él.',

  // The installation's servers (S12): the platform administrator's Servers page
  Master: 'Master',
  'Data server': 'Adatszerver',
  Standby: 'Tartalék (standby)',
  'Standby of': 'Ennek a tartaléka',
  'Standby of {0}': 'A(z) {0} tartaléka',
  'Choose a server': 'Válassz szervert',
  'The one server where companies, people, Devices and their credentials are created and changed. An installation has one.':
    'Az az egy szerver, ahol a cégeket, az embereket, az eszközöket és azok hitelesítő adatait létrehozzák és módosítják. Egy telepítésben egy van belőle.',
  'Holds the Devices assigned to it and their data, and a copy of the people and Devices it needs from the master.':
    'A hozzá rendelt eszközöket és azok adatait tárolja, valamint a masterről a neki szükséges emberek és eszközök másolatát.',
  'A complete copy of the master that takes its place when the master stops answering. Its database must be set up as a copy that follows the master.':
    'A master teljes másolata, amely átveszi a helyét, ha a master nem válaszol. Az adatbázisát a mastert követő másolatként kell beállítani.',
  'The servers of this installation: the master and every further server. Each server has its own database; here you say which companies it serves and with which Device ids, create its key and test the connection to it.':
    'A telepítés szerverei: a master és minden további szerver. Minden szervernek saját adatbázisa van; itt adod meg, mely cégeket szolgálja ki és mely eszközazonosítókkal, itt hozod létre a kulcsát, és itt teszteled a kapcsolatot.',
  'No master is set': 'Nincs beállítva master',
  'Say which server is the master: Edit server, Role. Until then no Device is accepted.':
    'Add meg, melyik szerver a master: Szerver szerkesztése, Szerepkör. Addig a szerver egyetlen eszközt sem fogad.',
  'Add the first one: the server this installation runs on, with the role Master.': 'Vedd fel az elsőt: azt a szervert, amelyen ez a telepítés fut, Master szerepkörrel.',
  'A change here does not restart or reconfigure any server. One thing acts at once: while no server is the master, no Device is accepted.':
    'Az itteni módosítás egyetlen szervert sem indít újra és nem állít át. Egy dolog azonnal hat: amíg egyik szerver sem master, a rendszer egyetlen eszközt sem fogad.',
  'Server id (Server__Id): {0}': 'Szerverazonosító (Server__Id): {0}',
  '{0} is a standby of this server - change or delete that one first.': 'A(z) {0} ennek a szervernek a tartaléka – előbb azt módosítsd vagy töröld.',
  'Test connection': 'Kapcsolat tesztelése',
  'Testing…': 'Tesztelés…',

  // Companies on a server
  'Companies on this server': 'Cégek ezen a szerveren',
  'This server serves no company yet. Add the companies whose Devices live on it.': 'Ez a szerver még egy céget sem szolgál ki. Add hozzá azokat a cégeket, amelyek eszközei rajta élnek.',
  'A standby serves what its server serves: companies are added to the server it is the copy of.': 'A tartalék azt szolgálja ki, amit a szervere: a cégeket ahhoz a szerverhez kell hozzáadni, amelynek a másolata.',
  'Add a company': 'Cég hozzáadása',
  'Choose a company.': 'Válassz céget.',
  'Device ids': 'Eszközazonosítók',
  'Change the Device ids of {0}': 'A(z) {0} eszközazonosítóinak módosítása',
  'Take {0} off this server': 'A(z) {0} levétele erről a szerverről',
  'Its Devices are still on this server - move them to another server first.': 'Az eszközei még ezen a szerveren vannak – előbb helyezd át őket másik szerverre.',
  'Optional: the Device ids of this company only this server hands out (both ends, 1 to 32767). The ranges of one company never overlap between servers.':
    'Nem kötelező: a cég azon eszközazonosítói, amelyeket csak ez a szerver oszt ki (mindkét vége, 1 és 32767 között). Egy cég tartományai a szerverek között soha nem fedhetik egymást.',
  'Company added to the server': 'A cég hozzáadva a szerverhez',
  'Device id range saved': 'Az eszközazonosító-tartomány elmentve',
  'Take the company off this server': 'A cég levétele erről a szerverről',
  'Company taken off the server': 'A cég levéve a szerverről',
  'The server {0} will no longer serve {1}. The company itself and its data are not touched.': 'A(z) {0} szerver többé nem szolgálja ki ezt a céget: {1}. Maga a cég és az adatai érintetlenek maradnak.',

  // The server's key
  'Server key': 'Szerverkulcs',
  'Create key': 'Kulcs létrehozása',
  'In place': 'A helyén van',
  'Not in place': 'Nincs a helyén',
  'Server key revoked': 'A szerverkulcs visszavonva',
  'Create the key of this server and write it into its .env file: with it the server proves which entry of this list it is.':
    'Hozd létre a szerver kulcsát, és írd be a szerver .env fájljába: ezzel bizonyítja a szerver, hogy a lista melyik bejegyzése.',
  'Test connection shows whether that server holds this key.': 'A Kapcsolat tesztelése megmutatja, hogy a szerveren ez a kulcs van-e.',
  "The key in this server's .env file is the one issued here.": 'A szerver .env fájljában az itt kiadott kulcs van.',
  "The key in this server's .env file is not the one issued here. Write the current key into it, or create a new one.":
    'A szerver .env fájljában nem az itt kiadott kulcs van. Írd be a mostanit, vagy hozz létre újat.',
  "A key was issued, but this server's .env file has none (Server__Key).": 'Van kiadott kulcs, de a szerver .env fájljában nincs kulcs (Server__Key).',
  'This key is shown only now and is not stored. Creating a new key makes this one stop working.': 'Ez a kulcs csak most látszik, és nincs eltárolva. Új kulcs létrehozása után ez megszűnik működni.',
  'Lines for the .env file of the server {0}': 'A(z) {0} szerver .env fájljába kerülő sorok',
  'Write them into the .env file on that server and start its container again. Then use Test connection here.':
    'Írd be őket a szerveren a .env fájlba, és indítsd újra a konténerét. Utána használd itt a Kapcsolat tesztelése gombot.',
  'Write them into the .env file on that server and start its container again. Then use Test connection here. It also needs the token key of the master (HMAC_SERVER_KEY) and the address of the Dashboard in Cors__AdditionalOrigins.':
    'Írd be őket a szerveren a .env fájlba, és indítsd újra a konténerét. Utána használd itt a Kapcsolat tesztelése gombot. A szervernek kell még a master tokenkulcsa (HMAC_SERVER_KEY) és a Dashboard címe a Cors__AdditionalOrigins beállításban.',
  'The current key of {0} stops working at once: until the new one is in its .env file the server cannot prove itself, and a server that copies from the master cannot pull.':
    'A(z) {0} mostani kulcsa azonnal megszűnik működni: amíg az új nincs a .env fájljában, a szerver nem tudja igazolni magát, és a masterről másoló szerver nem tud lehúzni.',
  'The server {0} can no longer prove which entry it is, and can no longer pull from the master. It keeps working from the last data it received.':
    'A(z) {0} szerver többé nem tudja igazolni, melyik bejegyzés, és nem tud húzni a masterről. A legutóbb kapott adatokból tovább működik.',

  // The connection test
  'The server did not answer the test': 'A szerver nem válaszolt a tesztre',
  'Called: {0}': 'A hívott cím: {0}',
  'The connection works': 'A kapcsolat működik',
  'The server answers, but something is not in place': 'A szerver válaszol, de valami nincs a helyén',
  'This is the server that answers you: it was asked directly, without a network call (version {0}).': 'Ez az a szerver, amelyik neked válaszol: közvetlenül kérdeztük meg, hálózati hívás nélkül ({0} verzió).',
  'A PRECOG API answered at {0} in {1} ms (version {2}).': 'A(z) {0} címen egy PRECOG API válaszolt {1} ms alatt ({2} verzió).',
  'It runs as this entry (Server__Id = {0}).': 'Ezzel a bejegyzéssel fut (Server__Id = {0}).',
  'It does not know which entry it is: its .env file has no Server__Id. Write Server__Id = {0} into it.': 'Nem tudja, melyik bejegyzés: a .env fájljában nincs Server__Id. Írd be: Server__Id = {0}.',
  'It runs as another entry (Server__Id = {0}), not as this one ({1}).': 'Másik bejegyzésként fut (Server__Id = {0}), nem ekként ({1}).',
  'It runs as a server that copies from the master (Server__Role = Replica).': 'Masterről másoló szerverként fut (Server__Role = Replica).',
  'It runs as a master (Server__Role is not Replica).': 'Masterként fut (a Server__Role nem Replica).',
  'Its .env file holds the key issued for this entry.': 'A .env fájljában az ehhez a bejegyzéshez kiadott kulcs van.',
  'Its .env file holds another key than the one issued for this entry.': 'A .env fájljában nem az ehhez a bejegyzéshez kiadott kulcs van.',
  'Its .env file has no key (Server__Key).': 'A .env fájljában nincs kulcs (Server__Key).',
  'No key was created for this entry yet, so there is nothing to compare.': 'Ehhez a bejegyzéshez még nem készült kulcs, így nincs mivel összevetni.',
  'The state of its key is not known.': 'A kulcsának állapota nem ismert.',
  'Its clock differs from the clock of this server by {0} seconds.': 'Az órája {0} másodperccel tér el ennek a szervernek az órájától.',
  'The two clocks agree.': 'A két óra egyezik.',
  'No answer within {0} seconds.': '{0} másodpercen belül nem jött válasz.',
  'The address answered HTTP {0}, not as a PRECOG API of this version.': 'A cím HTTP {0} választ adott, nem úgy, mint egy ilyen verziójú PRECOG API.',
  'The address answers, but not as a PRECOG API.': 'A cím válaszol, de nem PRECOG API-ként.',
  'The secure connection could not be made (certificate or TLS problem). Check the address and the https setting.':
    'A biztonságos kapcsolat nem jött létre (tanúsítvány- vagy TLS-hiba). Ellenőrizd a címet és a https beállítást.',
  'The address is not known (the name cannot be resolved).': 'A cím ismeretlen (a név nem oldható fel).',
  'The connection was refused: nothing listens on that address and port.': 'A kapcsolatot elutasították: azon a címen és porton semmi nem figyel.',
  'The address did not answer (connection timed out).': 'A cím nem válaszolt (a kapcsolódás időtúllépéssel leállt).',
  'The address cannot be reached from this server.': 'A cím erről a szerverről nem érhető el.',
  'The connection failed.': 'A kapcsolódás nem sikerült.',

  // Refusals of the API (S12)
  'The role must be Master, DataServer or Standby.': 'A szerepkör Master, DataServer vagy Standby lehet.',
  'Only a standby names the server it is the copy of.': 'Csak tartaléknál adható meg, hogy melyik szerver másolata.',
  'A standby must name the server it is the copy of.': 'A tartaléknál meg kell adni, melyik szerver másolata.',
  'A server cannot be the standby of itself.': 'Egy szerver nem lehet önmaga tartaléka.',
  'The server a standby is the copy of does not exist.': 'Nem létezik az a szerver, amelynek a tartalék a másolata.',
  'A standby cannot be the copy of another standby.': 'Tartalék nem lehet egy másik tartalék másolata.',
  'This server has a standby of its own, so it cannot become a standby.': 'Ennek a szervernek saját tartaléka van, ezért nem lehet tartalék.',
  'A standby serves what its server serves. Remove the Companies of this server first.': 'A tartalék azt szolgálja ki, amit a szervere. Előbb vedd le a szerverről a cégeket.',
  'A standby serves what its server serves. Add the Company to the server it is the copy of.': 'A tartalék azt szolgálja ki, amit a szervere. A céget ahhoz a szerverhez add hozzá, amelynek a másolata.',
  'The installation already has a master: {0}.': 'A telepítésnek már van mastere: {0}.',
  'The server {0} is a standby of this server. Change or delete that one first.': 'A(z) {0} szerver ennek a szervernek a tartaléka. Előbb azt módosítsd vagy töröld.',
  'An installation can have at most {0} servers.': 'Egy telepítésben legfeljebb {0} szerver lehet.',
  'No such server.': 'Nincs ilyen szerver.',
  'No such Company.': 'Nincs ilyen cég.',
  'This Company was added to the server at the same moment. Try again.': 'A céget ugyanabban a pillanatban adták hozzá a szerverhez. Próbáld újra.',
  'Devices of this Company are still assigned to this server. Move them to another server first.': 'A cég eszközei még ehhez a szerverhez vannak rendelve. Előbb helyezd át őket másik szerverre.',
  "The server does not serve the caller's Company.": 'A szerver nem szolgálja ki ezt a céget.',
  "ServerId is not a server that serves the caller's Company.": 'A megadott szerver nem szolgálja ki ezt a céget.',

  // Routing of a Device's requests to its own server
  'Some servers of your Company could not be read': 'A cég néhány szervere nem olvasható',
  '{0}: this address starts with http://, which the browser blocks from a page opened over https. Give the server an https address.':
    '{0}: ez a cím http://-vel kezdődik, amelyet a böngésző nem enged https-en megnyitott oldalról. Adj a szervernek https címet.',
  '{0}: the server did not accept your sign-in. The same user, with the same password, must exist on it.':
    '{0}: a szerver nem fogadta el a bejelentkezésedet. Ugyanennek a felhasználónak, ugyanazzal a jelszóval léteznie kell rajta.',
  '{0}: the server could not be reached. Its Devices are not shown.': '{0}: a szerver nem érhető el. Az eszközei nem láthatók.',
  'The server of this Device did not accept your sign-in. The same user, with the same password, must exist on that server.':
    'Az eszköz szervere nem fogadta el a bejelentkezésedet. Ugyanennek a felhasználónak, ugyanazzal a jelszóval léteznie kell azon a szerveren.',
  "This Issue belongs to a Device on another server. Open it from that Device's Issue list.":
    'Ez a probléma egy másik szerveren lévő eszközhöz tartozik. Nyisd meg az eszköz problémalistájából.',
  // the takeover of the master role by a standby (S13)
  'Takeover of the master role':
    'A master szerep átvétele',
  'Takeover counter: {0}':
    'Átvételi számláló: {0}',
  'This server no longer accepts Devices':
    'Ez a szerver már nem fogad eszközöket',
  'Another server took the master role over.':
    'Egy másik szerver átvette a master szerepet.',
  'You are on the standby: it accepts no Devices and its data cannot be changed until it takes the master role over.':
    'A tartalék szerveren vagy: nem fogad eszközöket, és az adatai nem módosíthatók, amíg át nem veszi a master szerepet.',
  'This server does not know which entry it is (Server__Id in its .env file), so it neither watches nor is watched: no takeover can happen.':
    'Ez a szerver nem tudja, melyik bejegyzés ő (Server__Id a .env fájljában), ezért nem figyel és őt sem figyelik: átvétel nem történhet.',
  'Last takeover: {0}':
    'Utolsó átvétel: {0}',
  'Automatic takeover':
    'Automatikus átvétel',
  'On: the standby takes over by itself':
    'Be: a tartalék magától átveszi',
  'Off: only a person changes the master':
    'Ki: a mastert csak ember váltja',
  'Take over after (seconds)':
    'Átvétel ennyi után (másodperc)',
  'The time limit must be between {0} and {1} seconds.':
    'Az időkorlát {0} és {1} másodperc között lehet.',
  'Save settings': 'Beállítások mentése',
  'Takeover settings saved':
    'Az átvétel beállításai elmentve',
  'When the master does not answer its standby for this long, the standby makes itself the master and takes the companies and Devices of the old one. Switched off, the master changes only by Hand over, or by Server__ForceMaster in the .env file of the standby.':
    'Ha a master ennyi ideig nem válaszol a tartalékának, a tartalék masterré teszi magát, és átveszi a régi master cégeit és eszközeit. Kikapcsolva a master csak Átadással változik, vagy a tartalék .env fájljában a Server__ForceMaster beállítással.',
  'Not checked yet':
    'Még nem ellenőrzött',
  'Answers':
    'Válaszol',
  'Does not answer':
    'Nem válaszol',
  'Stood down':
    'Visszalépett',
  '{0}, takeover counter {1}':
    '{0}, átvételi számláló: {1}',
  'Last answered {0}':
    'Utoljára válaszolt: {0}',
  'It has not answered since this server started.':
    'A szerver indulása óta nem válaszolt.',
  'Its database is not a copy that follows the master: after a takeover it would serve from its own, different data. Set its database up as a replica of the master.':
    'Az adatbázisa nem a mastert követő másolat: átvétel után a saját, eltérő adataiból szolgálna ki. Állítsd be az adatbázisát a master replikájaként.',
  'Handing over…':
    'Átadás…',
  'Hand over to {0}':
    'Átadás neki: {0}',
  'For planned work on the master: the standby becomes the master now.':
    'Tervezett munkához a masteren: a tartalék most masterré válik.',
  'Hand the master role over':
    'A master szerep átadása',
  'Hand over':
    'Átadás',
  '{0} is the master now':
    'Mostantól {0} a master',
  'This server stops accepting Devices at once, and {0} becomes the master with the companies and Devices of this one. The Devices keep their records and send them again to the new master. This server stays out of service until it is set up again as the standby of {0}. If {0} cannot be reached, nothing changes.':
    'Ez a szerver azonnal abbahagyja az eszközök fogadását, és {0} lesz a master, ennek a szervernek a cégeivel és eszközeivel. Az eszközök megtartják a rekordjaikat, és újra elküldik az új masternek. Ez a szerver üzemen kívül marad, amíg újra be nem állítod {0} tartalékaként. Ha {0} nem érhető el, semmi nem változik.',
  'Server-to-server address':
    'Szerverek közötti cím',
  'Optional. The whole address the other servers of the installation call this one on, for example http://10.0.0.5:5065. Needed when two servers answer on the same public name; empty = the address above.':
    'Nem kötelező. A teljes cím, amelyen a telepítés többi szervere ezt a szervert hívja, például http://10.0.0.5:5065. Akkor kell, ha két szerver ugyanazon a nyilvános néven válaszol; üresen = a fenti cím.',
  'Between servers: {0}':
    'Szerverek között: {0}',
  'The address between servers must be a whole http:// or https:// address without a path, for example http://10.0.0.5:5065.':
    'A szerverek közötti cím teljes http:// vagy https:// cím legyen útvonal nélkül, például http://10.0.0.5:5065.',
  '{0} took the master role over (generation {1}, this server holds {2}). This server accepts no Devices: make it the standby of {0}.':
    '{0} átvette a master szerepet (számláló: {1}, ezen a szerveren: {2}). Ez a szerver nem fogad eszközöket: állítsd be {0} tartalékaként.',
  'The master role was handed over to {0}. This server accepts no Devices: make it the standby of {0}.':
    'A master szerepet átadtuk neki: {0}. Ez a szerver nem fogad eszközöket: állítsd be {0} tartalékaként.',
  'Handing the master role over to {0}.':
    'A master szerep átadása folyamatban neki: {0}.',
  '{0} did not take over (HTTP {1}). This server stays the master.':
    '{0} nem vette át (HTTP {1}). Ez a szerver marad a master.',
  '{0} could not be reached. This server stays the master.':
    '{0} nem érhető el. Ez a szerver marad a master.',
  '{0} is not a standby of this master.':
    '{0} nem ennek a masternek a tartaléka.',
  '{0} has no key: create its key and write it into its .env file first.':
    '{0} szervernek nincs kulcsa: előbb hozd létre a kulcsát, és írd be a .env fájljába.',
  'Automatic: the master ({0}) did not answer for {1} seconds.':
    'Automatikus: a master ({0}) {1} másodpercig nem válaszolt.',
  'Another server answered at that address (Server__Id {0}).':
    'Azon a címen egy másik szerver válaszolt (Server__Id {0}).',
  'The address answered HTTP {0}.':
    'A cím HTTP {0} választ adott.',
  'Handed over by the platform administrator.':
    'A platform adminisztrátora adta át.',
  'Forced by Server__ForceMaster in the .env file.':
    'A .env fájl Server__ForceMaster beállítása kényszerítette ki.',
  'The server that answered does not hold the key issued for this entry.':
    'A válaszoló szervernél nincs meg a bejegyzéshez kiadott kulcs.',
  'Only the master can hand its role over. Open the Servers page of the master.':
    'Csak a master adhatja át a szerepét. Nyisd meg a master Szerverek oldalát.',
  'This server has already stood down.':
    'Ez a szerver már visszalépett.',
  'A takeover is already under way.':
    'Már folyamatban van egy átvétel.',
  'This server does not know which registry entry it is (Server__Id).':
    'Ez a szerver nem tudja, melyik bejegyzés ő (Server__Id).',
  'Only a standby can take the master role over.':
    'Csak tartalék veheti át a master szerepet.',
  'This server is not the standby of the master.':
    'Ez a szerver nem a master tartaléka.',
  'The database of this server could not be made writable (pg_promote).':
    'A szerver adatbázisát nem sikerült írhatóvá tenni (pg_promote).',
};
