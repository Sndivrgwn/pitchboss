#!/usr/bin/env python3
"""
PitchBoss UEFA Remaining 49 Associations Pack Builder (Phase 3)
-------------------------------------------------------------
Builds the remaining 48 UEFA Tier-1 domestic league packs (including Russia active)
+ Liechtenstein (FC Vaduz & Liechtenstein Cup representation) from cached Transfermarkt CSVs,
bringing PitchBoss to all 102 world associations (47 AFC + 55 UEFA) in public/data/packs/index.json.
"""

from __future__ import annotations

import json
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

# Reuse clean helpers from Phase 2 builder
sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_uefa_top6_packs as b2

ROOT = Path(__file__).resolve().parent.parent
PACKS_DIR = ROOT / "public" / "data" / "packs"

# Authentic Tier-1 clubs for all remaining 48 UEFA domestic leagues + Liechtenstein
UEFA_49_SPECS: list[tuple[str, str, str, str, tuple[int, int], list[str]]] = [
    ("por", "Portugal", "POR", "Primeira Liga", (67, 79), [
        "SL Benfica", "FC Porto", "Sporting CP", "SC Braga", "Vitória SC", "FC Famalicão",
        "Casa Pia AC", "Moreirense FC", "Rio Ave FC", "GD Estoril Praia", "Gil Vicente FC",
        "CD Santa Clara", "FC Arouca", "CF Estrela Amadora", "AVS Futebol SAD", "CD Nacional",
        "CD Tondela", "FC Alverca",
    ]),
    ("bel", "Belgia", "BEL", "Belgian Pro League", (66, 77), [
        "Club Brugge", "RSC Anderlecht", "Union Saint-Gilloise", "KRC Genk", "Royal Antwerp FC",
        "KAA Gent", "Standard Liège", "Cercle Brugge", "KV Mechelen", "Charleroi SC",
        "OH Leuven", "KVC Westerlo", "Sint-Truidense VV", "FCV Dender EH", "Zulte Waregem", "RAAL La Louvière",
    ]),
    ("tur", "Turki", "TUR", "Süper Lig", (66, 78), [
        "Galatasaray", "Fenerbahçe", "Beşiktaş", "Trabzonspor", "İstanbul Başakşehir", "Samsunspor",
        "Göztepe", "Eyüpspor", "Kasımpaşa", "Çaykur Rizespor", "Antalyaspor", "Alanyaspor",
        "Konyaspor", "Gaziantep FK", "Kayserispor", "Kocaelispor", "Gençlerbirliği", "Fatih Karagümrük",
    ]),
    ("sco", "Skotlandia", "SCO", "Scottish Premiership", (63, 75), [
        "Celtic FC", "Rangers FC", "Aberdeen FC", "Heart of Midlothian", "Hibernian FC",
        "Dundee United", "Motherwell FC", "St Mirren FC", "Kilmarnock FC", "Dundee FC",
        "Livingston FC", "Falkirk FC",
    ]),
    ("aut", "Austria", "AUT", "Austrian Bundesliga", (63, 74), [
        "Red Bull Salzburg", "SK Sturm Graz", "SK Rapid Wien", "FK Austria Wien", "LASK",
        "Wolfsberger AC", "TSV Hartberg", "FC Blau-Weiß Linz", "SCR Altach", "WSG Tirol",
        "Grazer AK", "SV Ried",
    ]),
    ("sui", "Swiss", "SUI", "Swiss Super League", (63, 74), [
        "BSC Young Boys", "FC Basel", "Servette FC", "FC Lugano", "FC Zürich",
        "FC St. Gallen", "FC Luzern", "FC Lausanne-Sport", "Grasshopper Club Zürich",
        "FC Sion", "FC Winterthur", "FC Thun",
    ]),
    ("cze", "Ceko", "CZE", "Czech First League", (63, 74), [
        "SK Slavia Prague", "AC Sparta Prague", "FC Viktoria Plzeň", "FC Baník Ostrava",
        "FK Mladá Boleslav", "SK Sigma Olomouc", "FC Slovan Liberec", "FK Jablonec",
        "FC Hradec Králové", "Bohemians 1905", "1. FC Slovácko", "FK Teplice",
        "MFK Karviná", "FK Dukla Prague", "FK Pardubice", "FC Zlín",
    ]),
    ("gre", "Yunani", "GRE", "Super League Greece", (63, 75), [
        "Olympiacos FC", "PAOK Thessaloniki", "AEK Athens", "Panathinaikos FC", "Aris Thessaloniki",
        "Asteras Tripolis", "Atromitos FC", "OFI Crete", "Panetolikos", "Volos NFC",
        "Panserraikos", "Levadiakos", "AE Larissa", "Kifisia FC",
    ]),
    ("den", "Denmark", "DEN", "Danish Superliga", (63, 74), [
        "FC Copenhagen", "FC Midtjylland", "Brøndby IF", "AGF Aarhus", "FC Nordsjælland",
        "Silkeborg IF", "Randers FC", "Viborg FF", "Sønderjyske", "Vejle Boldklub",
        "Odense Boldklub", "FC Fredericia",
    ]),
    ("nor", "Norwegia", "NOR", "Eliteserien", (62, 73), [
        "FK Bodø/Glimt", "SK Brann", "Viking FK", "Molde FK", "Rosenborg BK",
        "Fredrikstad FK", "Strømsgodset", "KFUM Oslo", "Sarpsborg 08", "Sandefjord Fotball",
        "Kristiansund BK", "Tromsø IL", "HamKam", "FK Haugesund", "Vålerenga Fotball", "Bryne FK",
    ]),
    ("pol", "Polandia", "POL", "Ekstraklasa", (61, 72), [
        "Lech Poznań", "Legia Warsaw", "Raków Częstochowa", "Jagiellonia Białystok",
        "Pogoń Szczecin", "Cracovia", "Górnik Zabrze", "Motor Lublin", "GKS Katowice",
        "Piast Gliwice", "Widzew Łódź", "Korona Kielce", "Radomiak Radom", "Zagłębie Lubin",
        "Lechia Gdańsk", "Arka Gdynia", "Bruk-Bet Termalica", "Wisła Płock",
    ]),
    ("cro", "Kroasia", "CRO", "HNL", (62, 73), [
        "GNK Dinamo Zagreb", "HNK Hajduk Split", "HNK Rijeka", "NK Osijek", "NK Varaždin",
        "NK Slaven Belupo", "NK Istra 1961", "NK Lokomotiva Zagreb", "HNK Gorica", "HNK Vukovar 1991",
    ]),
    ("srb", "Serbia", "SRB", "Serbian SuperLiga", (60, 72), [
        "Red Star Belgrade", "FK Partizan", "FK TSC Bačka Topola", "FK Vojvodina", "FK Čukarički",
        "OFK Beograd", "FK Radnički 1923", "FK Mladost Lučani", "FK Novi Pazar", "FK Železničar Pančevo",
        "FK IMT Belgrade", "FK Radnički Niš", "FK Spartak Subotica", "FK Napredak Kruševac",
        "FK Radnik Surdulica", "FK Javor Ivanjica",
    ]),
    ("ukr", "Ukraina", "UKR", "Ukrainian Premier League", (61, 73), [
        "FC Shakhtar Donetsk", "FC Dynamo Kyiv", "FC Oleksandriya", "FC Kryvbas Kryvyi Rih",
        "FC Polissya Zhytomyr", "FC Karpaty Lviv", "FC Rukh Lviv", "FC Zorya Luhansk",
        "NK Veres Rivne", "FC Kolos Kovalivka", "FC LNZ Cherkasy", "FC Obolon Kyiv",
        "FC Epitsentr", "SC Poltava", "FC Metalist 1925", "FC Kudrivka",
    ]),
    ("rus", "Rusia", "RUS", "Russian Premier League", (64, 75), [
        "FC Zenit Saint Petersburg", "FC Krasnodar", "FC Spartak Moscow", "PFC CSKA Moscow",
        "FC Dynamo Moscow", "FC Lokomotiv Moscow", "FC Rubin Kazan", "FC Rostov",
        "FC Akron Tolyatti", "PFC Krylia Sovetov", "FC Dynamo Makhachkala", "FC Akhmat Grozny",
        "FC Khimki", "FC Pari Nizhny Novgorod", "FC Baltika Kaliningrad", "FC Torpedo Moscow",
    ]),
    ("swe", "Swedia", "SWE", "Allsvenskan", (61, 71), [
        "Malmö FF", "Hammarby IF", "AIK Fotboll", "Djurgårdens IF", "Mjällby AIF",
        "GAIS", "IF Elfsborg", "BK Häcken", "IK Sirius", "IF Brommapojkarna",
        "IFK Norrköping", "Halmstads BK", "IFK Göteborg", "IFK Värnamo", "Degerfors IF", "Östers IF",
    ]),
    ("rou", "Rumania", "ROU", "SuperLiga Romania", (59, 70), [
        "FCSB", "CFR Cluj", "Universitatea Craiova", "FC Rapid București", "Universitatea Cluj",
        "FC Dinamo București", "FC Hermannstadt", "FC Petrolul Ploiești", "FC Farul Constanța",
        "UTA Arad", "Oțelul Galați", "FC Botoșani", "Unirea Slobozia", "FC Argeș Pitești",
        "FK Csíkszereda", "Metaloglobus București",
    ]),
    ("hun", "Hungaria", "HUN", "Nemzeti Bajnokság I", (60, 71), [
        "Ferencvárosi TC", "Puskás Akadémia", "Paksi FC", "ETO FC Győr", "MTK Budapest",
        "Diósgyőri VTK", "Újpest FC", "Nyíregyháza Spartacus", "Zalaegerszegi TE",
        "Debreceni VSC", "Kisvárda FC", "Kazincbarcika SC",
    ]),
    ("bul", "Bulgaria", "BUL", "First Professional League", (57, 68), [
        "PFC Ludogorets Razgrad", "PFC Levski Sofia", "PFC CSKA Sofia", "Cherno More Varna",
        "Arda Kardzhali", "Botev Plovdiv", "Spartak Varna", "Beroe Stara Zagora",
        "Slavia Sofia", "CSKA 1948 Sofia", "Septemvri Sofia", "Lokomotiv Sofia",
        "Lokomotiv Plovdiv", "Botev Vratsa", "Dobrudzha Dobrich", "PFC Montana",
    ]),
    ("svk", "Slowakia", "SVK", "Niké Liga", (58, 69), [
        "ŠK Slovan Bratislava", "MŠK Žilina", "FC Spartak Trnava", "FC DAC 1904 Dunajská Streda",
        "FC Košice", "FK Železiarne Podbrezová", "MFK Zemplín Michalovce", "KFC Komárno",
        "MFK Ružomberok", "MFK Skalica", "AS Trenčín", "FC Tatran Prešov",
    ]),
    ("svn", "Slovenia", "SVN", "PrvaLiga", (58, 68), [
        "NK Olimpija Ljubljana", "NK Maribor", "FC Koper", "NK Celje", "NK Bravo",
        "ND Primorje", "NK Radomlje", "NŠ Mura", "NK Domžale", "NK Aluminij",
    ]),
    ("isr", "Israel", "ISR", "Israeli Premier League", (60, 70), [
        "Maccabi Tel Aviv", "Hapoel Be'er Sheva", "Maccabi Haifa", "Beitar Jerusalem",
        "Hapoel Haifa", "Maccabi Netanya", "Ironi Kiryat Shmona", "Bnei Sakhnin",
        "Maccabi Bnei Reineh", "FC Ashdod", "Hapoel Jerusalem", "Ironi Tiberias",
        "Hapoel Tel Aviv", "Hapoel Petah Tikva",
    ]),
    ("cyp", "Siprus", "CYP", "Cypriot First Division", (59, 69), [
        "Pafos FC", "Aris Limassol", "AEK Larnaca", "Omonia Nicosia", "APOEL Nicosia",
        "Apollon Limassol", "Anorthosis Famagusta", "Ethnikos Achna", "AEL Limassol",
        "Enosis Neon Paralimni", "Omonia Aradippou", "Krasava ENY Ypsonas", "Olympiakos Nicosia", "Akritas Chlorakas",
    ]),
    ("aze", "Azerbaijan", "AZE", "Azerbaijan Premier League", (57, 68), [
        "Qarabağ FK", "Zira FK", "Araz-Naxçıvan", "Turan Tovuz", "Sabah FC",
        "Neftçi PFK", "Shamakhi FK", "Sumgayit FK", "Kapaz PFK", "Gabala FK",
    ]),
    ("kaz", "Kazakhstan", "KAZ", "Kazakhstan Premier League", (57, 67), [
        "FC Kairat", "FC Astana", "FC Aktobe", "FC Ordabasy", "FC Tobol", "FC Elimai",
        "FC Zhenis", "FC Atyrau", "FC Kyzylzhar", "FC Kaisar", "FC Zhetysu",
        "FC Turan", "FC Okzhetpes", "FC Ulytau",
    ]),
    ("fin", "Finlandia", "FIN", "Veikkausliiga", (56, 65), [
        "KuPS Kuopio", "Ilves Tampere", "HJK Helsinki", "SJK Seinäjoki", "FC Haka",
        "VPS Vaasa", "FC Inter Turku", "IF Gnistan", "AC Oulu", "IFK Mariehamn",
        "KTP Kotka", "FF Jaro",
    ]),
    ("irl", "Irlandia", "IRL", "League of Ireland Premier", (56, 65), [
        "Shelbourne FC", "Shamrock Rovers", "St Patrick's Athletic", "Derry City",
        "Galway United", "Sligo Rovers", "Waterford FC", "Bohemian FC", "Drogheda United", "Cork City",
    ]),
    ("bih", "Bosnia & Herzegovina", "BIH", "Premier League of BiH", (56, 65), [
        "HŠK Zrinjski Mostar", "FK Borac Banja Luka", "FK Sarajevo", "FK Željezničar",
        "NK Široki Brijeg", "FK Sloga Meridian", "FK Velež Mostar", "FK Radnik Bijeljina",
        "HŠK Posušje", "FK Rudar Prijedor",
    ]),
    ("mkd", "Makedonia Utara", "MKD", "Macedonian First League", (54, 63), [
        "KF Shkëndija", "FK Sileks", "FK Rabotnički", "FC Struga", "FK Vardar",
        "KF Shkupi", "FK Tikveš", "FK Pelister", "AP Brera Strumica", "FK Makedonija GP",
        "FK Arsimi", "FK Bashkimi",
    ]),
    ("alb", "Albania", "ALB", "Kategoria Superiore", (54, 63), [
        "KF Egnatia", "KF Vllaznia", "FC Dinamo City", "FK Partizani Tirana", "AF Elbasani",
        "KF Teuta", "KF Bylis", "KF Tirana", "KF Vora", "Flamurtari FC",
    ]),
    ("arm", "Armenia", "ARM", "Armenian Premier League", (54, 64), [
        "FC Noah", "FC Ararat-Armenia", "FC Urartu", "FC Pyunik", "FC Van",
        "BKMA Yerevan", "FC Shirak", "FC Ararat Yerevan", "FC Alashkert", "FC Gandzasar Kapan",
    ]),
    ("geo", "Georgia", "GEO", "Erovnuli Liga", (55, 64), [
        "FC Iberia 1999", "FC Torpedo Kutaisi", "FC Dila Gori", "FC Dinamo Batumi",
        "FC Samgurali Tskaltubo", "FC Kolkheti-1913", "FC Dinamo Tbilisi", "FC Gagra",
        "FC Telavi", "FC Gareji Sagarejo",
    ]),
    ("blr", "Belarus", "BLR", "Belarusian Premier League", (54, 63), [
        "FC Dinamo Minsk", "FC Neman Grodno", "FC Torpedo-BelAZ", "FC Dinamo Brest",
        "FC Vitebsk", "FC Gomel", "FC Isloch", "FC BATE Borisov", "FC Slutsk",
        "FC Arsenal Dzerzhinsk", "FC Slavia Mozyr", "FC Smorgon", "FC Minsk",
        "FC Naftan Novopolotsk", "FC Molodechno", "FC ML Vitebsk",
    ]),
    ("mda", "Moldova", "MDA", "Moldovan Super Liga", (53, 64), [
        "FC Milsami Orhei", "FC Sheriff Tiraspol", "FC Zimbru Chișinău", "FC Petrocub Hîncești",
        "CSF Bălți", "CSF Spartanii Sportul", "FC Dacia Buiucani", "FC Politehnica UTM",
    ]),
    ("lva", "Latvia", "LVA", "Virslīga", (53, 63), [
        "FC RFS", "Riga FC", "FK Auda", "BFC Daugavpils", "FK Liepāja",
        "FS Jelgava", "FK Metta", "FK Tukums 2000", "FK Grobiņa", "SK Super Nova",
    ]),
    ("ltu", "Lituania", "LTU", "A Lyga", (53, 62), [
        "FK Žalgiris", "FC Hegelmann", "FK Kauno Žalgiris", "DFK Dainava", "FK Banga Gargždai",
        "FA Šiauliai", "FK Panevėžys", "FK Sūduva", "FK Riteriai", "FC Džiugas Telšiai",
    ]),
    ("est", "Estonia", "EST", "Meistriliiga", (52, 61), [
        "FCI Levadia Tallinn", "Nõmme Kalju FC", "Paide Linnameeskond", "FC Flora Tallinn",
        "JK Tammeka Tartu", "JK Narva Trans", "Pärnu JK Vaprus", "FC Kuressaare",
        "JK Tallinna Kalev", "Harju JK Laagri",
    ]),
    ("isl", "Islandia", "ISL", "Besta deild karla", (54, 63), [
        "Breiðablik", "Víkingur Reykjavík", "Valur", "Stjarnan", "ÍA Akranes",
        "FH Hafnarfjörður", "KA Akureyri", "KR Reykjavík", "Fram Reykjavík",
        "Vestri", "ÍBV Vestmannaeyjar", "Afturelding",
    ]),
    ("lux", "Luksemburg", "LUX", "National Division", (51, 60), [
        "FC Differdange 03", "FC UNA Strassen", "F91 Dudelange", "Racing FC Union Luxembourg",
        "FC Progrès Niederkorn", "FC Swift Hesperange", "US Mondorf-les-Bains", "FC Jeunesse Esch",
        "Union Titus Pétange", "US Hostert", "FC Victoria Rosport", "FC Rodange 91",
        "UN Käerjéng 97", "FC Mamer 32", "FC Atert Bissen", "FC Jeunesse Canach",
    ]),
    ("mne", "Montenegro", "MNE", "Montenegrin First League", (52, 61), [
        "FK Budućnost Podgorica", "OFK Petrovac", "FK Sutjeska Nikšić", "FK Dečić",
        "FK Bokelj", "FK Mornar Bar", "FK Arsenal Tivat", "FK Jedinstvo Bijelo Polje",
        "FK Jezero", "OFK Mladost DG",
    ]),
    ("kos", "Kosovo", "KOS", "Superleague of Kosovo", (53, 62), [
        "FC Drita", "FC Ballkani", "FC Malisheva", "SC Gjilani", "FC Prishtina",
        "FC Ferizaj", "KF Dukagjini", "KF Llapi", "KF Drenica", "FC Prishtina e Re",
    ]),
    ("nir", "Irlandia Utara", "NIR", "NIFL Premiership", (52, 61), [
        "Linfield FC", "Larne FC", "Glentoran FC", "Dungannon Swifts", "Coleraine FC",
        "Crusaders FC", "Cliftonville FC", "Portadown FC", "Ballymena United",
        "Carrick Rangers", "Glenavon FC", "Bangor FC",
    ]),
    ("wal", "Wales", "WAL", "Cymru Premier", (51, 60), [
        "The New Saints", "Penybont FC", "Haverfordwest County", "Caernarfon Town",
        "Cardiff Metropolitan", "Bala Town", "Barry Town United", "Connah's Quay Nomads",
        "Briton Ferry Llansawel", "Flint Town United", "Colwyn Bay", "Llanelli Town",
    ]),
    ("fro", "Kepulauan Faroe", "FRO", "Betri deildin", (49, 58), [
        "Víkingur Gøta", "KÍ Klaksvík", "HB Tórshavn", "NSÍ Runavík", "B36 Tórshavn",
        "07 Vestur", "EB/Streymur", "B68 Toftir", "FC Suðuroy", "TB Tvøroyri",
    ]),
    ("mlt", "Malta", "MLT", "Maltese Premier League", (50, 59), [
        "Ħamrun Spartans", "Birkirkara FC", "Floriana FC", "Sliema Wanderers", "Marsaxlokk FC",
        "Mosta FC", "Naxxar Lions", "Hibernians FC", "Gżira United", "Żabbar St. Patrick",
        "Valletta FC", "Tarxien Rainbows",
    ]),
    ("and", "Andorra", "AND", "Primera Divisió", (47, 56), [
        "Inter Club d'Escaldes", "Atlètic Club d'Escaldes", "FC Santa Coloma", "UE Santa Coloma",
        "FC Ordino", "FC Ranger's", "Penya Encarnada", "CF Esperança", "FC Pas de la Casa", "CE Carroi",
    ]),
    ("gib", "Gibraltar", "GIB", "Gibraltar Football League", (47, 56), [
        "Lincoln Red Imps", "St Joseph's FC", "Europa FC", "Bruno's Magpies", "Manchester 62",
        "Lions Gibraltar", "Glacis United", "College 1975", "Lynx FC", "Mons Calpe SC", "Europa Point FC",
    ]),
    ("smr", "San Marino", "SMR", "Campionato Sammarinese", (45, 53), [
        "AC Virtus", "SP La Fiorita", "SP Tre Fiori", "SS Folgore", "SS Cosmos",
        "SP Tre Penne", "FC Fiorentino", "SS San Giovanni", "SS Murata", "AC Juvenes/Dogana",
        "SP Cailungo", "FC Domagnano", "SC Faetano", "AC Libertas", "SS Pennarossa", "San Marino Academy",
    ]),
    # Liechtenstein: FC Vaduz + domestic cup representation (plays in Swiss system, UECL slot via Liechtenstein Cup)
    ("lie", "Liechtenstein", "LIE", "Liechtenstein Football Cup", (56, 65), [
        "FC Vaduz", "USV Eschen/Mauren", "FC Balzers", "FC Schaan",
    ]),
]


def main() -> None:
    print("Loading Transfermarkt cache for remaining 49 UEFA associations...")
    tm_by_club = b2.load_tm_clubs()
    print(f"Indexed {len(tm_by_club)} unique clubs from Transfermarkt CSV.")

    new_entries: list[dict[str, Any]] = []
    total_clubs = 0
    total_players = 0

    for code, country_name, fifa_code, league_name, ovr_range, clubs in UEFA_49_SPECS:
        # Register fallback OVR range dynamically in b2
        b2.TIER_OVR_FALLBACK[(code, 1)] = ovr_range
        lspecs = [{
            "id": f"{code}-liga-1",
            "name": league_name,
            "tier": 1,
            "promotionSpots": 0,
            "relegationSpots": 0 if code == "lie" else max(1, min(3, len(clubs) // 6)),
            "playoffFormat": "NONE",
            "clubs": clubs,
        }]
        entry = b2.build_pack(code, country_name, fifa_code, lspecs, tm_by_club)
        new_entries.append(entry)
        total_clubs += entry["clubs"]
        total_players += entry["players"]

    # Update public/data/packs/index.json (preserve 47 AFC + 6 UEFA Top 6, upsert remaining 49 UEFA)
    idx_path = PACKS_DIR / "index.json"
    with open(idx_path, encoding="utf-8") as f:
        manifest = json.load(f)
    new_codes = {e["code"] for e in new_entries}
    kept = [p for p in manifest.get("packs", []) if p.get("code") not in new_codes]
    manifest["packs"] = kept + new_entries
    manifest["generatedAt"] = datetime.now(timezone.utc).isoformat()
    with open(idx_path, "w", encoding="utf-8") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=2)

    print(f"Built 49 remaining UEFA packs: {total_clubs} clubs | {total_players} players.")
    print(f"Updated {idx_path} -> TOTAL {len(manifest['packs'])} world country packs (47 AFC + 55 UEFA)!")


if __name__ == "__main__":
    main()
