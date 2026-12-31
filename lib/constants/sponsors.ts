import type { ContinentZone } from '@/lib/constants/countries';

export type SponsorBrandGroup =
  | 'MAIN'
  | 'APPAREL'
  | 'FINTECH'
  | 'INDUSTRIAL'
  | 'FITNESS'
  | 'STADIUM'
  | 'MEDIA'
  | 'SUPPLIER';

export interface CountrySponsorPool {
  MAIN: string[];
  APPAREL: string[];
  FINTECH: string[];
  INDUSTRIAL: string[];
  FITNESS: string[];
  STADIUM: string[];
  MEDIA: string[];
  SUPPLIER: string[];
}

/**
 * Authentic country-unique sponsor pools so clubs in Indonesia, Japan, Saudi Arabia,
 * Korea, China, Thailand, Malaysia, Vietnam, UAE, Qatar, Iran, Australia, India, etc.
 * receive distinct national brands instead of generic recycled names.
 */
export const COUNTRY_SPONSOR_POOLS: Record<string, CountrySponsorPool> = {
  eng: {
    MAIN: ['Thames Standard Bank', 'Britannia Telecom', 'Crown Energy UK', 'Albion Financial', 'Meridian Insurance'],
    APPAREL: ['Umbria Heritage', 'Savile Sport Lab', 'Lionheart Kit', 'Castore Pro UK'],
    FINTECH: ['SterlingPay', 'LondonCloud Fin', 'Royal Rail Express', 'Yorkshire Brew Co'],
    INDUSTRIAL: ['Midlands Motors', 'Clyde Maritime', 'BritSteel Works', 'Severn Logistics'],
    FITNESS: ['LucoPeak Sport', 'Albion Recovery', 'Highland Hydro', 'PeakForm UK'],
    STADIUM: ['Britannia Airways', 'Thames Arena Group', 'Canary Wharf Capital'],
    MEDIA: ['Skyline Sports UK', 'Albion Stream', 'BritNet 5G', 'PremierVision TV'],
    SUPPLIER: ['Cotswold Spring', 'Harley MedSport', 'Savile Row Bespoke', 'VitalBrit'],
  },
  esp: {
    MAIN: ['Banco Ibérico', 'SolTel España', 'Iberia Energía', 'Castilla Seguros', 'Atlántico Capital'],
    APPAREL: ['Joma Elite', 'Kelme Pro Lab', 'Iberia Sportwear', 'SolAthletics'],
    FINTECH: ['IberPay Digital', 'MadridCloud', 'Costa Express', 'Sevilla Café'],
    INDUSTRIAL: ['Cataluña Motors', 'Bilbao Steel', 'Valencia Port Cargo', 'Andalucía Solar'],
    FITNESS: ['Sierra Hydro', 'VitalIberia', 'SolFit Performance', 'Costa Recovery'],
    STADIUM: ['Iberia Sky Air', 'Castilla Arena Group', 'Madrid Capital'],
    MEDIA: ['Iberia Sports TV', 'SolStream Live', 'MoviNet 5G', 'LaLigaVision'],
    SUPPLIER: ['Pirineos Pure Water', 'Clínica Madrid Sport', 'Sastrería Real', 'NutriSol'],
  },
  ita: {
    MAIN: ['Banca Milano', 'ItaliaTel 5G', 'Energia Azzurra', 'Lombardia Assicurazioni', 'Roma Holdings'],
    APPAREL: ['Macron Pro Lab', 'Kappa Heritage', 'Erreà Elite', 'Diadora Craft'],
    FINTECH: ['ItaliaPay', 'TorinoCloud', 'Espresso Primo', 'Venezia Travel'],
    INDUSTRIAL: ['Torino Motors', 'Genova Maritime', 'Emilia Precision', 'Pirelli Pro Works'],
    FITNESS: ['Dolomiti Hydro', 'Azzurri Fit', 'Milano Recovery', 'VitalItalia'],
    STADIUM: ['Italia Airways', 'Arena Lombardia', 'Medici Capital'],
    MEDIA: ['CalcioVision TV', 'Azzurra Stream', 'ItaliaNet 5G', 'Roma Broadcast'],
    SUPPLIER: ['Alpi Pure Water', 'Istituto Sport Milano', 'Sartoria Napoli', 'BioItalia'],
  },
  ger: {
    MAIN: ['Rheinland Bank', 'DeutschTel 5G', 'Bavaria Energie', 'AllianzTech DE', 'Hanseatische Finanz'],
    APPAREL: ['Uhlsport Craft', 'Jako Pro Lab', 'Rhein Athletics', 'Bavaria Sportwear'],
    FINTECH: ['EuroPay DE', 'BerlinCloud', 'Autobahn Express', 'München Roast'],
    INDUSTRIAL: ['Stuttgart Motors', 'Ruhr Steelworks', 'Hamburg Port Logistics', 'SiemensTech Drive'],
    FITNESS: ['Alpen Hydro', 'KraftFit Pro', 'Bavaria Recovery', 'VitalDeutsch'],
    STADIUM: ['Lufthansa Horizon', 'Rhein Arena Group', 'Frankfurt Capital'],
    MEDIA: ['BundesVision TV', 'RheinStream Live', 'DeutschNet 5G', 'SportKanal DE'],
    SUPPLIER: ['Schwarzwald Spring', 'Charité SportMed', 'München Tailor', 'BioKraft'],
  },
  fra: {
    MAIN: ['Banque Lumière', 'Hexagone Télécom', 'Énergie Azur', 'Paris Assurance', 'Loire Holdings'],
    APPAREL: ['Le Coq Pro', 'Kipsta Elite Lab', 'Azur Athletics', 'Gaulois Sport'],
    FINTECH: ['FrancPay', 'ParisCloud Tech', 'TGV Express', 'Bordeaux Roast'],
    INDUSTRIAL: ['Lyon Motors', 'Marseille Maritime', 'Lille Precision', 'AéroFrance Cargo'],
    FITNESS: ['MontBlanc Hydro', 'AzurFit Pro', 'Paris Recovery', 'VitalFrance'],
    STADIUM: ['Air Lumière', 'Seine Arena Group', 'Élysée Capital'],
    MEDIA: ['Canal Azur Sports', 'HexaStream Live', 'FranceNet 5G', 'LigueVision'],
    SUPPLIER: ['Évian Alps Pure', 'Institut Sport Paris', 'Maison Couture FR', 'BioAzur'],
  },
  ned: {
    MAIN: ['Oranje Handelsbank', 'NoordZee Telecom', 'WindKracht Energie', 'Hollandia Verzekering', 'Amstel Group'],
    APPAREL: ['Robey Pro Lab', 'Cruyff Sportwear', 'Oranje Athletics', 'Lowlands Kit'],
    FINTECH: ['TulipPay', 'AmstelCloud', 'Rotterdam Express', 'Utrecht Brew'],
    INDUSTRIAL: ['Rotterdam Maritime', 'Eindhoven Tech', 'Brabant Logistics', 'Noord Motors'],
    FITNESS: ['Oranje Hydro', 'Lowlands Fit', 'Amstel Recovery', 'VitalNL'],
    STADIUM: ['Royal Dutch Air', 'Amstel Arena Group', 'Zuidas Capital'],
    MEDIA: ['Oranje Sports TV', 'Lowlands Stream', 'HollandNet 5G', 'EreVision'],
    SUPPLIER: ['Veluwe Pure Water', 'Amsterdam SportMed', 'Zuidas Tailor', 'NutriNL'],
  },
  idn: {
    MAIN: ['Bank Nusantara', 'Garuda Telecom', 'IndoEnergy Corp', 'Pertiwi Mining', 'Sinar Mandiri Group'],
    APPAREL: ['Mills Sport', 'Specs Pro', 'Ortuseight Lab', 'League Athletics'],
    FINTECH: ['NusaPay Digital', 'Kopi Prima', 'GoNusa Express', 'DanaKarya'],
    INDUSTRIAL: ['Semen Sakti', 'OtoFast Motor', 'Bintang Logistik', 'Krakatau Steelworks'],
    FITNESS: ['VitaBoost Sport', 'FitCore Nusantara', 'HydraMax ID', 'EnergiPrima'],
    STADIUM: ['Mandala Arena Group', 'Nusantara Capital', 'Archipelago Airways'],
    MEDIA: ['Cahaya Media', 'MetroStream ID', 'Vision Broadcast', 'HyperNet 5G'],
    SUPPLIER: ['Aqua Vitalis', 'NutriPro Lab', 'Batu Alam Water', 'Royal Tailor ID'],
  },
  jpn: {
    MAIN: ['Nippon Trust Bank', 'Sakura Mobile', 'Fuji Heavy Motors', 'Yamato Energy', 'Kansai Electric'],
    APPAREL: ['Mizuno Craft', 'Asics Pro Lab', 'Yonex Football', 'Descente Sport'],
    FINTECH: ['TokyoPay', 'Rakutenia Cloud', 'Kuroshio Express', 'Matcha Prime'],
    INDUSTRIAL: ['Shinkansen Logistics', 'Osaka Steel', 'Kyoto Precision', 'Yokohama Tireworks'],
    FITNESS: ['Pocari Pro', 'ZenCore Athletic', 'Kenshin Nutrition', 'Akita Hydro'],
    STADIUM: ['Daiwa Dome Group', 'Nippon Airways', 'Marunouchi Capital'],
    MEDIA: ['Asahi Broadcast', 'Nihon Stream', 'Shibuya Digital 5G', 'J-Vision TV'],
    SUPPLIER: ['Alps Spring Water', 'Kobe MedLab', 'Ginza Bespoke', 'Sapporo Nutri'],
  },
  kor: {
    MAIN: ['Hanbit Financial', 'K-Wave Telecom', 'Seoul Motors Group', 'Gyeonggi Energy', 'Hana Global'],
    APPAREL: ['Pro-Specs Korea', 'K-Athletic Lab', 'Lecaf Sport', 'Fila Seoul'],
    FINTECH: ['K-Pay Digital', 'NaverCloud Plus', 'Gangnam Express', 'Seoul Brew'],
    INDUSTRIAL: ['Busan Maritime', 'Incheon Steelworks', 'Daegu Mobility', 'Ulsan Heavy'],
    FITNESS: ['VitaGinseng Pro', 'K-Fit Recovery', 'Jeju Hydro', 'PulseCore KR'],
    STADIUM: ['Lotte Arena Holdings', 'Korean Sky Air', 'Yeouido Capital'],
    MEDIA: ['Hallyu Media', 'K-Stream Live', 'SeoulNet 5G', 'V-Sports Broadcast'],
    SUPPLIER: ['Jeju Pure Spring', 'BioSeoul Lab', 'Myeongdong Tailor', 'Ginseng Vital'],
  },
  sau: {
    MAIN: ['Riyadh Sovereign Bank', 'Arabia Telecom', 'Al-Mamlaka Energy', 'Red Sea Holdings', 'Diriyah Group'],
    APPAREL: ['Najd Athletics', 'Arabia Pro Kit', 'Falcon Sportwear', 'Desert Peak'],
    FINTECH: ['RiyadhPay', 'Qiddiya Digital', 'Al-Ula Travel', 'Arabia Roasters'],
    INDUSTRIAL: ['Jeddah Port Logistics', 'Dammam Petrochem', 'Gulf Motors SA', 'Al-Sharqia Steel'],
    FITNESS: ['Oasis Hydro', 'Sahara Performance', 'Al-Noor Nutri', 'PeakVital SA'],
    STADIUM: ['Kingdom Arena Group', 'Desert Falcon Air', 'Neom Future Capital'],
    MEDIA: ['Al-Sharq Media', 'Riyadh Sports TV', 'ArabiaNet 5G', 'GulfStream Live'],
    SUPPLIER: ['Zamzam Pure', 'Riyadh MedSport', 'Royal Thobe Tailor', 'Al-Marai Nutri'],
  },
  uae: {
    MAIN: ['Dubai Crescent Bank', 'Etihad Digital', 'Abu Dhabi Energy', 'Gulf Pearl Holdings', 'Al-Futtaim Drive'],
    APPAREL: ['Desert Pro Kit', 'Marina Athletics', 'Oasis Sport Lab', 'Emirates Active'],
    FINTECH: ['DirhamPay', 'Palm Cloud', 'Burj Travel', 'Arabian Brew'],
    INDUSTRIAL: ['Jebel Ali Logistics', 'Sharjah Motors', 'Emirates Aluminum', 'Gulf Cargo'],
    FITNESS: ['OasisMax Hydro', 'DuneFit Lab', 'VitalGulf', 'ApexRecovery AE'],
    STADIUM: ['Emirates Horizon Air', 'Crescent Arena Group', 'DIFC Capital'],
    MEDIA: ['Mirage Media', 'Dubai Sports Stream', 'Etihad 5G', 'GulfVision HD'],
    SUPPLIER: ['Hatta Mountain Water', 'Dubai MedCore', 'Savile Gulf Tailor', 'Al-Ain Pure'],
  },
  qat: {
    MAIN: ['Doha National Bank', 'Oryx Telecom', 'Lusail Energy', 'Q-Pearl Financial', 'Al-Wakra Group'],
    APPAREL: ['Doha Pro Sport', 'Lusail Athletics', 'Pearl Kit Co', 'Al-Sadd Active'],
    FINTECH: ['Q-Pay Digital', 'Corniche Cloud', 'Doha Express', 'Karak Prime'],
    INDUSTRIAL: ['Ras Laffan Gas', 'Al-Rayyan Motors', 'Hamad Port Logistics', 'Qatar Steelworks'],
    FITNESS: ['Aspire Hydro', 'Oryx Performance', 'Doha NutriLab', 'GulfVital'],
    STADIUM: ['Doha Airways', 'Lusail Arena Group', 'Katara Capital'],
    MEDIA: ['Gulf Vision TV', 'Doha Stream Live', 'OryxNet 5G', 'Al-Kass Digital'],
    SUPPLIER: ['Rayyan Spring Water', 'Aspire MedSport', 'Pearl Bespoke', 'Doha Wellness'],
  },
  irn: {
    MAIN: ['Parsian Industrial', 'Zagros Energy', 'Caspian Bank', 'Tehran Telecom', 'Alborz Holdings'],
    APPAREL: ['Merooj Pro', 'Aria Sportwear', 'Yousef Athletics', 'Damavand Kit'],
    FINTECH: ['ParsPay', 'Tehran Cloud', 'Saffron Express', 'Shiraz Roast'],
    INDUSTRIAL: ['Khorasan Steel', 'Isfahan Motors', 'Bandar Cargo', 'Tabriz Petro'],
    FITNESS: ['Alborz Hydro', 'Caspian Fit', 'Pars Nutri', 'VitalIran'],
    STADIUM: ['Simorgh Airways', 'Azadi Arena Group', 'Tehran Capital'],
    MEDIA: ['Persepolis Media', 'IranStream TV', 'ParsNet 5G', 'Arya Broadcast'],
    SUPPLIER: ['Damavand Spring', 'Tehran MedLab', 'Shiraz Tailor', 'Zagros Pure'],
  },
  chn: {
    MAIN: ['Dragon Commercial Bank', 'Jade Telecom', 'Yangtze Energy', 'Great Wall Motors', 'Cathay Holdings'],
    APPAREL: ['Li-Ning Elite', 'Anta Pro Lab', 'Xtep Football', 'Peak Athletics'],
    FINTECH: ['CathayPay', 'CloudDragon', 'SilkRoad Express', 'Oolong Prime'],
    INDUSTRIAL: ['Shanghai Maritime', 'Shenzhen Techworks', 'Guangzhou Mobility', 'Sichuan Heavy'],
    FITNESS: ['Taiji Hydro', 'DragonFit Pro', 'Lotus NutriLab', 'VitalEast'],
    STADIUM: ['Golden Lotus Air', 'Pudong Arena Group', 'Beijing Capital'],
    MEDIA: ['Phoenix Media', 'CathayStream', 'SinoNet 5G', 'StarSports CN'],
    SUPPLIER: ['Nongfu Spring Pro', 'Beijing MedCore', 'Shanghai Bespoke', 'Jade Pure'],
  },
  tha: {
    MAIN: ['Siam Commercial Group', 'Thai Energy Plus', 'Bangkok Trust Bank', 'Krungthep Telecom', 'Chao Phraya Holdings'],
    APPAREL: ['Warrix Pro', 'Grand Sport', 'FBT Athletics', 'Ego Sport'],
    FINTECH: ['KrungthepPay', 'Siam Express', 'Chiang Mai Roast', 'Lotus Digital'],
    INDUSTRIAL: ['Laem Chabang Cargo', 'Ayutthaya Motors', 'Siam Cement Works', 'Andaman Logistics'],
    FITNESS: ['Sponsor Hydro', 'MuayFit Pro', 'ThaiVital Lab', 'Chang Active'],
    STADIUM: ['Chao Phraya Air', 'Ratchada Arena Group', 'Siam Capital'],
    MEDIA: ['Bangkok Media', 'ThaiStream Live', 'SiamNet 5G', 'TrueVision Sports'],
    SUPPLIER: ['Singha Pure', 'Bangkok MedSport', 'Siam Tailor', 'Lotus Nutri'],
  },
  mas: {
    MAIN: ['Petronas Energy Hub', 'Malacca Bank', 'Merdeka Telecom', 'Putra Holdings', 'Kuala Capital'],
    APPAREL: ['Al-Ikhsan Pro', 'Lotto MY', 'Kaki Jersi Lab', 'Harimau Sport'],
    FINTECH: ['KualaPay', 'Borneo Express', 'Ipoh White Coffee', 'Bintang Digital'],
    INDUSTRIAL: ['Klang Port Logistics', 'Shah Alam Motors', 'Sarawak Timberworks', 'Penang Tech'],
    FITNESS: ['100Plus Active', 'Harimau Fit', 'VitalMY Lab', 'Kina Hydro'],
    STADIUM: ['Putra Airways', 'Bukit Arena Group', 'KL Sentral Capital'],
    MEDIA: ['Wawasan Media', 'MyStream Sports', 'Merdeka 5G', 'AstroVision MY'],
    SUPPLIER: ['Spritzer Pure', 'KL MedSport', 'Royal Malay Tailor', 'Borneo Nutri'],
  },
  vie: {
    MAIN: ['Saigon Commercial Bank', 'VietStar Telecom', 'Red River Energy', 'VinGroup Mobility', 'Hanoi Capital'],
    APPAREL: ['Kamito Sport', 'Jogarbola VN', 'GrandSport VN', 'LacViet Kit'],
    FINTECH: ['DongPay', 'Mekong Express', 'Highlands Roast', 'VietCloud'],
    INDUSTRIAL: ['Hai Phong Maritime', 'Da Nang Motors', 'Binh Duong Steel', 'Saigon Cargo'],
    FITNESS: ['VietHydro Pro', 'LotusFit VN', 'Mekong Nutri', 'VitalStar'],
    STADIUM: ['Bamboo Wings Air', 'My Dinh Arena Group', 'Saigon Trust'],
    MEDIA: ['Hanoi Media', 'VietStream TV', 'Viet5G Live', 'FPT Sports'],
    SUPPLIER: ['LaVie Pure', 'Saigon MedLab', 'Hanoi Bespoke', 'RedRiver Nutri'],
  },
  aus: {
    MAIN: ['Southern Cross Bank', 'Outback Energy', 'Pacific Mining Corp', 'Telstrax Telecom', 'Harbour Capital'],
    APPAREL: ['Koala Sportswear', 'Macron AU', 'ISC Pro Kit', 'Tasman Active'],
    FINTECH: ['AussiePay', 'Melbourne Roast', 'Sydney Cloud', 'Boomerang Express'],
    INDUSTRIAL: ['Perth Logistics', 'Brisbane Motors', 'Adelaide Steel', 'Darwin Maritime'],
    FITNESS: ['Bondi Hydro', 'Outback Fit', 'Southern Nutri', 'VitalAU'],
    STADIUM: ['Tasman Airways', 'Harbour Arena Group', 'Sydney Capital'],
    MEDIA: ['Harbour Media', 'OzStream Sports', 'Pacific 5G', 'DownUnder TV'],
    SUPPLIER: ['Tasman Spring', 'Melbourne MedSport', 'Sydney Tailor', 'Coral Pure'],
  },
  ind: {
    MAIN: ['Bharat Capital Bank', 'Indus Telecom', 'Deccan Energy', 'Tatax Mobility', 'Mumbai Holdings'],
    APPAREL: ['Nivia Pro', 'Six5Six Sport', 'T10 Athletics', 'Shiv-Naresh Kit'],
    FINTECH: ['RupeePay', 'Bengaluru Cloud', 'Chai Prime', 'Indus Express'],
    INDUSTRIAL: ['Mumbai Port Cargo', 'Pune Motors', 'Jamshedpur Steel', 'Gujarat Logistics'],
    FITNESS: ['Himalaya Hydro', 'Bharat Fit', 'AyurVital Lab', 'PeakIndia'],
    STADIUM: ['Tiger Airways IN', 'Gateway Arena Group', 'Dalal Capital'],
    MEDIA: ['Lotus Broadcast', 'IndiStream Live', 'Bharat 5G', 'StarBharat Sports'],
    SUPPLIER: ['Himalaya Spring', 'Apollo MedSport', 'Jaipur Bespoke', 'Deccan Pure'],
  },
  uzb: {
    MAIN: ['Samarkand Bank', 'Tashkent Energy', 'UzTel Digital', 'Bukhara Holdings', 'Turan Capital'],
    APPAREL: ['Turan Athletics', 'SilkRoad Sport', 'Jako UZ', 'Navruz Kit'],
    FINTECH: ['UzPay', 'Registan Cloud', 'Samarkand Express', 'Choyxona Prime'],
    INDUSTRIAL: ['Tashkent Motors', 'Fergana Steel', 'Navoi Mining', 'Turan Logistics'],
    FITNESS: ['TienShan Hydro', 'Steppe Fit', 'Turan Nutri', 'VitalUZ'],
    STADIUM: ['SilkRoad Airways', 'Bunyodkor Arena Group', 'Tashkent Capital'],
    MEDIA: ['Steppe Media', 'UzStream TV', 'Uz5G Live', 'SilkVision'],
    SUPPLIER: ['Chimgan Spring', 'Tashkent MedLab', 'Bukhara Tailor', 'Oasis Pure'],
  },
};

/**
 * Regional fallback pools covering all remaining 33 AFC countries across WAFF, CAFA, SAFF, EAFF, AFF.
 */
export const REGIONAL_SPONSOR_POOLS: Record<ContinentZone, CountrySponsorPool> = {
  WAFF: {
    MAIN: ['Levant Commercial Bank', 'Crescent Energy', 'Arabia Gulf Telecom', 'Cedar Holdings'],
    APPAREL: ['Levant Pro Kit', 'Desert Athletics', 'Gulf Sportwear'],
    FINTECH: ['GulfPay Digital', 'Cedar Express', 'Arabia Cloud'],
    INDUSTRIAL: ['Red Sea Logistics', 'Euphrates Motors', 'Gulf Industrial'],
    FITNESS: ['Oasis Active', 'Levant Hydro', 'VitalGulf Pro'],
    STADIUM: ['Crescent Airways', 'Gulf Arena Group', 'Levant Capital'],
    MEDIA: ['Arabia Sports TV', 'Levant Stream', 'GulfNet 5G'],
    SUPPLIER: ['Cedar Spring Water', 'Gulf MedLab', 'Royal Tailor'],
  },
  CAFA: {
    MAIN: ['Eurasia Trust Bank', 'Steppe Energy Corp', 'SilkRoad Telecom', 'Pamir Holdings'],
    APPAREL: ['Steppe Athletics', 'Nomad Pro Kit', 'Pamir Sport'],
    FINTECH: ['SilkPay Digital', 'Steppe Express', 'Nomad Cloud'],
    INDUSTRIAL: ['Caspian Logistics', 'TianShan Motors', 'Aral Industrial'],
    FITNESS: ['Pamir Hydro', 'Nomad Fit', 'Steppe Nutri'],
    STADIUM: ['Eurasia Airways', 'SilkRoad Arena', 'Steppe Capital'],
    MEDIA: ['Eurasia Broadcast', 'Steppe Stream', 'SilkNet 5G'],
    SUPPLIER: ['Pamir Glacier Water', 'Steppe MedLab', 'Silk Tailor'],
  },
  SAFF: {
    MAIN: ['SouthAsia Trust Bank', 'Himalaya Energy', 'Bengal Telecom', 'Ceylon Holdings'],
    APPAREL: ['Bengal Pro Kit', 'Monsoon Athletics', 'Lanka Sport'],
    FINTECH: ['SouthPay Digital', 'Ceylon Tea Co', 'Indus Cloud'],
    INDUSTRIAL: ['Bay Logistics', 'Colombo Motors', 'Dhaka Textiles'],
    FITNESS: ['Everest Hydro', 'Monsoon Fit', 'VitalSouth'],
    STADIUM: ['Himalaya Airways', 'SouthAsia Arena', 'Bengal Capital'],
    MEDIA: ['SouthAsia Sports TV', 'Bengal Stream', 'Lanka 5G'],
    SUPPLIER: ['Everest Pure Water', 'Colombo MedLab', 'Royal South Tailor'],
  },
  EAFF: {
    MAIN: ['Pacific Rim Bank', 'Formosa Telecom', 'EastSea Energy', 'Harbour Holdings'],
    APPAREL: ['Pacific Pro Kit', 'EastSea Athletics', 'Formosa Sport'],
    FINTECH: ['RimPay Digital', 'Harbour Cloud', 'Oolong Express'],
    INDUSTRIAL: ['Pacific Maritime', 'Taipei Techworks', 'Harbour Cargo'],
    FITNESS: ['Pacific Hydro', 'EastFit Pro', 'Formosa Nutri'],
    STADIUM: ['Pacific Wings Air', 'Harbour Arena Group', 'EastSea Capital'],
    MEDIA: ['Pacific Sports TV', 'Harbour Stream', 'EastNet 5G'],
    SUPPLIER: ['Alishan Spring', 'Pacific MedLab', 'Harbour Bespoke'],
  },
  AFF: {
    MAIN: ['ASEAN Trust Bank', 'Mekong Energy', 'Nusantara Gulf Telecom', 'Straits Holdings'],
    APPAREL: ['ASEAN Pro Kit', 'Straits Athletics', 'Tropic Sport'],
    FINTECH: ['ASEAN Pay', 'Straits Express', 'Tropic Roast'],
    INDUSTRIAL: ['Straits Maritime', 'Mekong Cargo', 'ASEAN Motors'],
    FITNESS: ['Tropic Hydro', 'ASEAN Fit', 'VitalStraits'],
    STADIUM: ['Straits Airways', 'ASEAN Arena Group', 'Merlion Capital'],
    MEDIA: ['ASEAN Sports TV', 'Straits Stream', 'Tropic 5G'],
    SUPPLIER: ['Tropic Pure Water', 'Straits MedLab', 'ASEAN Tailor'],
  },
  UEFA_WEST: {
    MAIN: ['Atlantic Trust Bank', 'EuroWest Telecom', 'NorthSea Energy', 'Channel Holdings'],
    APPAREL: ['EuroCraft Kit', 'Celtic Athletics', 'Atlantic Sport'],
    FINTECH: ['EuroWest Pay', 'Channel Cloud', 'Atlantic Express'],
    INDUSTRIAL: ['NorthSea Maritime', 'EuroRail Cargo', 'WestEuro Motors'],
    FITNESS: ['Atlantic Hydro', 'EuroFit Pro', 'VitalWest'],
    STADIUM: ['EuroWest Airways', 'Channel Arena Group', 'Atlantic Capital'],
    MEDIA: ['EuroWest Sports TV', 'Atlantic Stream', 'WestNet 5G'],
    SUPPLIER: ['Highland Spring', 'EuroWest MedLab', 'Bespoke Euro'],
  },
  UEFA_SOUTH: {
    MAIN: ['MedBank Financial', 'Adriatic Telecom', 'SolMed Energy', 'IberMed Holdings'],
    APPAREL: ['MedPro Kit', 'SolAthletics', 'Adriatic Sport'],
    FINTECH: ['MedPay Digital', 'SolCloud', 'MedExpress'],
    INDUSTRIAL: ['MedPort Logistics', 'Adriatic Motors', 'SolTech Works'],
    FITNESS: ['MedHydro Pro', 'SolFit Lab', 'VitalMed'],
    STADIUM: ['MedWings Air', 'SolArena Group', 'MedCapital'],
    MEDIA: ['MedSports TV', 'SolStream Live', 'MedNet 5G'],
    SUPPLIER: ['Alpine Med Water', 'MedSport Lab', 'Milano Tailor'],
  },
  UEFA_CENTRAL: {
    MAIN: ['Danube Trust Bank', 'Alpine Telecom', 'CentralEuro Energy', 'Visegrad Holdings'],
    APPAREL: ['Alpine Pro Kit', 'Danube Athletics', 'CentralSport'],
    FINTECH: ['DanubePay', 'AlpineCloud', 'EuroRail Express'],
    INDUSTRIAL: ['Danube Logistics', 'Bohemia Motors', 'Alpine Precision'],
    FITNESS: ['Alpine Hydro', 'DanubeFit Pro', 'VitalCentral'],
    STADIUM: ['Alpine Airways', 'Danube Arena Group', 'Vienna Capital'],
    MEDIA: ['CentralSports TV', 'Danube Stream', 'AlpineNet 5G'],
    SUPPLIER: ['Tyrol Spring Water', 'Vienna SportMed', 'Alpine Tailor'],
  },
  UEFA_NORTH: {
    MAIN: ['Nordic Trust Bank', 'Fjord Telecom', 'Boreal Energy', 'Baltic Holdings'],
    APPAREL: ['Nordic Pro Kit', 'Hummel Craft', 'Fjord Sport'],
    FINTECH: ['NordicPay', 'FjordCloud', 'Baltic Express'],
    INDUSTRIAL: ['Baltic Maritime', 'Nordic Motors', 'Fjord Logistics'],
    FITNESS: ['Glacier Hydro', 'NordicFit Pro', 'VitalNorth'],
    STADIUM: ['Nordic Sky Air', 'Fjord Arena Group', 'Stockholm Capital'],
    MEDIA: ['Nordic Sports TV', 'Fjord Stream', 'NordicNet 5G'],
    SUPPLIER: ['Arctic Pure Water', 'Oslo SportMed', 'Nordic Tailor'],
  },
  UEFA_EAST: {
    MAIN: ['BlackSea Trust Bank', 'Carpathian Energy', 'EastEuro Telecom', 'Steppe Holdings'],
    APPAREL: ['EastPro Kit', 'Carpathian Athletics', 'BlackSea Sport'],
    FINTECH: ['EastPay Digital', 'BlackSea Cloud', 'Carpathian Express'],
    INDUSTRIAL: ['BlackSea Maritime', 'EastEuro Steel', 'Carpathian Motors'],
    FITNESS: ['Carpathian Hydro', 'EastFit Pro', 'VitalEastEuro'],
    STADIUM: ['EastEuro Airways', 'BlackSea Arena', 'Carpathian Capital'],
    MEDIA: ['EastEuro Sports TV', 'BlackSea Stream', 'EastNet 5G'],
    SUPPLIER: ['Carpathian Spring', 'EastEuro MedLab', 'Royal East Tailor'],
  },
};

/**
 * Global / International Mega-Sponsor pool unlocked ONLY for top international clubs
 * (high reputation >= 76, Top 30 AFC Club Ranking, active ACLE/ACL2, or 3+ trophies).
 */
export const INTERNATIONAL_MEGA_SPONSORS: Record<SponsorBrandGroup, string[]> = {
  MAIN: ['AeroGlobal Airways', 'Apex World Bank', 'Helios Global Energy', 'QuantumTech Worldwide'],
  APPAREL: ['Striker Global Kit', 'Titan Sportswear Intl', 'Veloce Pro Global', 'Aether Athletics'],
  FINTECH: ['WorldPay Global', 'Kronos Swiss Watches', 'Orbit Cloud Systems', 'NovaFin Intl'],
  INDUSTRIAL: ['Veloce Automotive', 'Continental Tyres Pro', 'GlobalFreight Express', 'EuroSteel Corp'],
  FITNESS: ['HyperFuel Global', 'CryoLab International', 'HydroPrime World', 'BioPeak Intl'],
  STADIUM: ['AeroGlobal Arena', 'Sovereign World Capital', 'Horizon Global Airways'],
  MEDIA: ['WorldStream Sports', 'GlobalCast 8K', 'OrbitalNet 6G', 'PrimeSports Intl'],
  SUPPLIER: ['Alpine Pure Global', 'SwissMed Sports Lab', 'Milano Couture Tailors', 'VitaWorld Pro'],
};

export function getSponsorPoolForCountry(countryCode: string, zone: ContinentZone): CountrySponsorPool {
  return COUNTRY_SPONSOR_POOLS[countryCode] ?? REGIONAL_SPONSOR_POOLS[zone] ?? REGIONAL_SPONSOR_POOLS.AFF;
}
