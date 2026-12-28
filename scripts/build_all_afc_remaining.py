"""
Generates Tier 1 packs for the remaining 33 AFC Member Associations
(bringing PitchBoss to all 47 official AFC associations across AFF, EAFF, WAFF, CAFA, SAFF).

- Uses real club names, cities, stadiums, and colors for all 33 countries.
- Scrapes real squads & logos from Wikipedia for major Tier 1 clubs where available,
  and fills remaining slots cleanly with region-accurate local & foreign players (>= 22 per club).
- Updates public/data/packs/index.json with all 47 countries.
"""

from __future__ import annotations

import concurrent.futures
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from build_afc_packs import (
    FOREIGN_POOL,
    TARGET_SQUAD_POSITIONS,
    assign_pos,
    det_rng,
    fetch_wiki_club,
    make_player,
    pick_lineup,
)

ROOT = Path(__file__).resolve().parent.parent
PACKS_DIR = ROOT / "public" / "data" / "packs"

REGIONAL_NAMES: dict[str, tuple[list[str], list[str]]] = {
    "AUS": (
        ["Liam", "Jack", "Lachlan", "Noah", "Callum", "Connor", "Matthew", "Riley", "Aiden", "Jordan", "Dylan", "Mitchell", "Josh", "Brandon"],
        ["Smith", "Taylor", "Wilson", "Brown", "Miller", "Clarke", "Wright", "O'Neill", "Grant", "Boyle", "Irvine", "Duke", "Goodwin", "Atkinson"],
    ),
    "SEA": (
        ["Mark", "Kevin", "Christian", "Javier", "Miguel", "Paolo", "Sovann", "Chan", "Sok", "Keo", "Kyaw", "Aung", "Maung", "Phoutthasay", "Bounphachan", "Adi", "Azwan", "Paulo", "Joao"],
        ["Santos", "Reyes", "Mendoza", "Bautista", "Vathanaka", "Visal", "Suhana", "Ko Ko", "Thu", "Htet", "Khochalern", "Bounkong", "Said", "Rahman", "Gali", "Freitas", "da Silva"],
    ),
    "EAST": (
        ["Chen", "Lin", "Wu", "Huang", "Chang", "Wang", "Li", "Chou", "Tsai", "Kim", "Pak", "Ri", "Jong", "Bat", "Erdene", "Enkh", "Ryan", "Jason", "Marcus"],
        ["Wei", "Hao", "Ting", "Yu", "Cheng", "Ming", "Kwang", "Chol", "Hyok", "Bataar", "Bold", "Tuya", "Cruz", "Leon", "Santos", "Borja", "Mendiola"],
    ),
    "ARAB": (
        ["Ahmed", "Mohammed", "Ali", "Hassan", "Hussein", "Omar", "Youssef", "Mustafa", "Kareem", "Zaid", "Tariq", "Faisal", "Nasser", "Khaled", "Sami", "Ibrahim"],
        ["Al-Mansoor", "Al-Harbi", "Al-Rashed", "Al-Jubouri", "Al-Tamari", "Al-Naimat", "Al-Alawi", "Al-Hashmi", "Al-Hammadi", "Al-Mutairi", "Al-Khatib", "Al-Saeed", "Haddad", "Nassar"],
    ),
    "CAFA": (
        ["Eldor", "Jaloliddin", "Otabek", "Azizbek", "Abbosbek", "Rustam", "Sherzod", "Alisher", "Manuchekhr", "Parvizjon", "Gulzhigit", "Valery", "Arslan", "Farshad", "Omid"],
        ["Shomurodov", "Urunov", "Fayzullaev", "Ashurmatov", "Khamrobekov", "Dzhalilov", "Umarbayev", "Alykulov", "Kichin", "Amanow", "Annadurdyyew", "Noor", "Sharifi", "Popalzay"],
    ),
    "SAFF": (
        ["Jamal", "Topu", "Rakib", "Sohel", "Ali", "Ibrahim", "Hamza", "Kiran", "Anjan", "Bimal", "Rohit", "Dillon", "Kavindu", "Chencho", "Tshering", "Kaleemullah", "Hassan"],
        ["Bhuyan", "Barman", "Hossain", "Rana", "Ashfaq", "Mahudhee", "Chemjong", "Bista", "Magar", "Chand", "De Silva", "Perera", "Gyeltshen", "Dorji", "Bashir", "Khan"],
    ),
}


def c(cid: str, name: str, sc: str, city: str, stad: str, cap: int, p: str, s: str, rep: int, ts: int, wiki: str | None = None) -> dict[str, Any]:
    return {
        "id": cid, "name": name, "shortCode": sc, "city": city, "stadiumName": stad,
        "stadiumCapacity": cap, "primaryColor": p, "secondaryColor": s,
        "rep": rep, "tierScore": ts, "wiki": wiki,
    }


REMAINING_33: list[dict[str, Any]] = [
    # ==================== AFF (7 remaining) ====================
    {
        "code": "aus", "fifa": "AUS", "name": "Australia", "namePool": "AUS", "foreignRate": 0.22,
        "leagueName": "A-League Men",
        "clubs": [
            c("melbourne-city", "Melbourne City", "MCY", "Melbourne", "AAMI Park", 30050, "#6CABDD", "#FFFFFF", 76, 70, "Melbourne City FC"),
            c("melbourne-victory", "Melbourne Victory", "MVC", "Melbourne", "AAMI Park", 30050, "#002366", "#FFFFFF", 75, 69, "Melbourne Victory FC"),
            c("sydney-fc", "Sydney FC", "SYD", "Sydney", "Allianz Stadium", 42500, "#6CABDD", "#002366", 76, 70, "Sydney FC"),
            c("wsw", "Western Sydney Wanderers", "WSW", "Sydney", "CommBank Stadium", 30000, "#C8102E", "#111111", 74, 68, "Western Sydney Wanderers FC"),
            c("ccm", "Central Coast Mariners", "CCM", "Gosford", "Industree Group Stadium", 20059, "#F4C430", "#002366", 74, 69, "Central Coast Mariners FC"),
            c("adelaide-utd", "Adelaide United", "ADL", "Adelaide", "Coopers Stadium", 16500, "#C8102E", "#F4C430", 73, 68, "Adelaide United FC"),
            c("brisbane-roar", "Brisbane Roar", "BRI", "Brisbane", "Suncorp Stadium", 52500, "#F26522", "#111111", 71, 66, "Brisbane Roar FC"),
            c("perth-glory", "Perth Glory", "PER", "Perth", "HBF Park", 20500, "#5E2A84", "#F26522", 70, 65, "Perth Glory FC"),
            c("macarthur", "Macarthur FC", "MAC", "Campbelltown", "Campbelltown Stadium", 17500, "#111111", "#D4AF37", 72, 67, "Macarthur FC"),
            c("newcastle-jets", "Newcastle Jets", "NEW", "Newcastle", "McDonald Jones Stadium", 30000, "#0038A8", "#C8102E", 70, 66, "Newcastle Jets FC"),
            c("wellington-phx", "Wellington Phoenix", "WEL", "Wellington", "Sky Stadium", 34500, "#F4C430", "#111111", 72, 67, "Wellington Phoenix FC"),
            c("auckland-fc", "Auckland FC", "AKL", "Auckland", "Go Media Stadium", 25000, "#0038A8", "#111111", 73, 68, "Auckland FC"),
        ],
    },
    {
        "code": "phi", "fifa": "PHI", "name": "Filipina", "namePool": "SEA", "foreignRate": 0.25,
        "leagueName": "Philippines Football League",
        "clubs": [
            c("kaya-iloilo", "Kaya FC–Iloilo", "KAY", "Iloilo", "Rizal Memorial", 12873, "#F4C430", "#111111", 65, 61, "Kaya F.C.–Iloilo"),
            c("dh-cebu", "Dynamic Herb Cebu", "CEB", "Cebu", "Dynamic Herb Sports Complex", 5000, "#00843D", "#FFFFFF", 63, 59, "Dynamic Herb Cebu F.C."),
            c("stallion-laguna", "Stallion Laguna", "STA", "Binan", "Binan Football Stadium", 3500, "#C8102E", "#111111", 62, 58, "Stallion Laguna F.C."),
            c("one-taguig", "One Taguig FC", "TAG", "Taguig", "McKinley Hill Stadium", 2000, "#0038A8", "#F4C430", 60, 57),
            c("manila-digger", "Manila Digger FC", "DIG", "Manila", "Rizal Memorial", 12873, "#F26522", "#111111", 60, 57),
            c("maharlika-taguig", "Maharlika Taguig", "MAH", "Taguig", "McKinley Hill Stadium", 2000, "#111111", "#D4AF37", 58, 55),
            c("loyola-fc", "Loyola FC", "LOY", "Manila", "Rizal Memorial", 12873, "#0055A4", "#FFFFFF", 59, 56),
            c("davao-aguilas", "Davao Aguilas", "DAV", "Davao", "Rizal Memorial", 12873, "#002366", "#F4C430", 60, 57),
        ],
    },
    {
        "code": "cam", "fifa": "CAM", "name": "Kamboja", "namePool": "SEA", "foreignRate": 0.24,
        "leagueName": "Cambodian Premier League",
        "clubs": [
            c("svay-rieng", "Preah Khan Reach Svay Rieng", "SVR", "Svay Rieng", "Svay Rieng Stadium", 5000, "#0038A8", "#FFFFFF", 65, 61, "Preah Khan Reach Svay Rieng FC"),
            c("phnom-penh-crown", "Phnom Penh Crown", "PPC", "Phnom Penh", "Smart RSN Stadium", 5000, "#C8102E", "#FFFFFF", 65, 61, "Phnom Penh Crown FC"),
            c("visakha", "Visakha FC", "VIS", "Phnom Penh", "Prince Stadium", 10000, "#0055A4", "#F4C430", 63, 59, "Visakha FC"),
            c("boeung-ket", "Boeung Ket FC", "BKT", "Phnom Penh", "Olympic Stadium", 30000, "#0038A8", "#F4C430", 62, 59),
            c("nagaworld", "NagaWorld FC", "NAG", "Phnom Penh", "Kampong Speu Stadium", 3000, "#F4C430", "#111111", 61, 58),
            c("angkor-tiger", "Angkor Tiger FC", "ANG", "Siem Reap", "Hanuman Stadium", 5000, "#F26522", "#111111", 59, 56),
            c("tiffy-army", "Tiffy Army FC", "TIF", "Phnom Penh", "Old Stadium", 8000, "#C8102E", "#002366", 59, 56),
            c("kirivong", "Kirivong Sok Sen Chey", "KIR", "Takeo", "Takeo Stadium", 3000, "#00843D", "#FFFFFF", 57, 54),
            c("isi-dangkor", "ISI Dangkor Senchey", "ISI", "Phnom Penh", "AIA Stadium", 3000, "#C8102E", "#FFFFFF", 58, 55),
            c("prey-veng", "Prey Veng FC", "PRV", "Prey Veng", "Prey Veng Stadium", 3000, "#0055A4", "#FFFFFF", 57, 54),
        ],
    },
    {
        "code": "mya", "fifa": "MYA", "name": "Myanmar", "namePool": "SEA", "foreignRate": 0.16,
        "leagueName": "Myanmar National League",
        "clubs": [
            c("shan-utd", "Shan United", "SHN", "Taunggyi", "Taunggyi Stadium", 7000, "#C8102E", "#FFFFFF", 63, 59, "Shan United F.C."),
            c("yangon-utd", "Yangon United", "YGN", "Yangon", "Yangon United Sports Complex", 3500, "#0038A8", "#FFFFFF", 62, 58, "Yangon United F.C."),
            c("hanthawaddy", "Hanthawaddy United", "HAN", "Bago", "Grand Royal Stadium", 4000, "#00843D", "#FFFFFF", 60, 57),
            c("yadanarbon", "Yadanarbon FC", "YAD", "Mandalay", "Mandalarthiri Stadium", 30000, "#C8102E", "#F4C430", 59, 56),
            c("ayeyawady", "Ayeyawady United", "AYE", "Pathein", "Kyaut Tie Stadium", 6000, "#0055A4", "#FFFFFF", 59, 56),
            c("dagon-star", "Dagon Star United", "DAG", "Yangon", "Thuwunna Stadium", 32000, "#F4C430", "#111111", 58, 55),
            c("ispe-fc", "ISPE FC", "ISP", "Mandalay", "Mandalarthiri Stadium", 30000, "#0038A8", "#FFFFFF", 58, 55),
            c("myawady-fc", "Myawady FC", "MYW", "Naypyidaw", "Wunna Theikdi Stadium", 30000, "#00843D", "#F4C430", 57, 54),
        ],
    },
    {
        "code": "lao", "fifa": "LAO", "name": "Laos", "namePool": "SEA", "foreignRate": 0.16,
        "leagueName": "Lao League 1",
        "clubs": [
            c("young-elephants", "Young Elephants FC", "YEL", "Vientiane", "New Laos National Stadium", 25000, "#C8102E", "#FFFFFF", 59, 56),
            c("ezra-fc", "Ezra FC", "EZR", "Vientiane", "New Laos National Stadium", 25000, "#0038A8", "#FFFFFF", 58, 55),
            c("master-7", "Master 7 FC", "MS7", "Vientiane", "Chao Anouvong Stadium", 15000, "#F26522", "#111111", 57, 54),
            c("lao-army", "Lao Army FC", "ARM", "Vientiane", "KM16 Stadium", 5000, "#00843D", "#F4C430", 56, 53),
            c("luang-prabang", "Luang Prabang FC", "LPR", "Luang Prabang", "Luang Prabang Stadium", 10000, "#F4C430", "#0038A8", 55, 52),
            c("champasak", "Champasak FC", "CHM", "Pakse", "Champasak Stadium", 12000, "#0055A4", "#FFFFFF", 55, 52),
            c("viengchanh", "Viengchanh FC", "VCH", "Vientiane", "Chao Anouvong Stadium", 15000, "#C8102E", "#111111", 54, 51),
            c("namtha-utd", "Namtha United", "NAM", "Luang Namtha", "Namtha Stadium", 3000, "#00843D", "#FFFFFF", 54, 51),
        ],
    },
    {
        "code": "bru", "fifa": "BRU", "name": "Brunei Darussalam", "namePool": "SEA", "foreignRate": 0.14,
        "leagueName": "Brunei Super League",
        "clubs": [
            c("kasuka-fc", "Kasuka FC", "KAS", "Bandar Seri Begawan", "Berakas Sports Complex", 3000, "#00843D", "#F4C430", 57, 54),
            c("indera-sc", "Indera SC", "IND", "Bandar Seri Begawan", "Berakas Sports Complex", 3000, "#C8102E", "#FFFFFF", 56, 53),
            c("kota-ranger", "Kota Ranger FC", "KTR", "Bandar Seri Begawan", "Track & Field Complex", 2500, "#0038A8", "#FFFFFF", 55, 52),
            c("ms-abdb", "MS ABDB", "ABD", "Tutong", "Peniaga Stadium", 3000, "#00843D", "#111111", 55, 52),
            c("ms-ppdb", "MS PPDB", "PPD", "Bandar Seri Begawan", "Berakas Sports Complex", 3000, "#002366", "#F4C430", 54, 51),
            c("wijaya-fc", "Wijaya FC", "WIJ", "Bandar Seri Begawan", "Track & Field Complex", 2500, "#F26522", "#FFFFFF", 53, 50),
            c("kb-fc", "Kuala Belait FC", "KBF", "Kuala Belait", "Arena Field", 2000, "#F4C430", "#111111", 53, 50),
            c("rimba-star", "Rimba Star FC", "RMB", "Rimba", "Berakas Sports Complex", 3000, "#5E2A84", "#FFFFFF", 52, 50),
        ],
    },
    {
        "code": "tls", "fifa": "TLS", "name": "Timor Leste", "namePool": "SEA", "foreignRate": 0.12,
        "leagueName": "Liga Futebol Timor-Leste",
        "clubs": [
            c("karketu-dili", "Karketu Dili FC", "KAR", "Dili", "Municipal Stadium Dili", 5000, "#C8102E", "#111111", 55, 52),
            c("lalenok-utd", "Lalenok United", "LAL", "Dili", "Municipal Stadium Dili", 5000, "#0038A8", "#F4C430", 55, 52),
            c("boavista-tl", "Boavista FC Timor", "BOA", "Dili", "Municipal Stadium Dili", 5000, "#111111", "#FFFFFF", 54, 51),
            c("emmanuel-fc", "Emmanuel FC", "EMM", "Dili", "Municipal Stadium Dili", 5000, "#00843D", "#FFFFFF", 53, 50),
            c("assalam-fc", "Assalam FC", "ASS", "Dili", "Municipal Stadium Dili", 5000, "#0055A4", "#FFFFFF", 53, 50),
            c("ponta-leste", "AS Ponta Leste", "PON", "Dili", "Municipal Stadium Dili", 5000, "#F26522", "#111111", 52, 50),
            c("slb-laulara", "SLB Laulara", "SLB", "Laulara", "Municipal Stadium Dili", 5000, "#C8102E", "#FFFFFF", 53, 50),
            c("porto-taibesse", "Porto Taibesse", "POR", "Dili", "Municipal Stadium Dili", 5000, "#0038A8", "#FFFFFF", 52, 50),
        ],
    },

    # ==================== EAFF (6 remaining) ====================
    {
        "code": "tpe", "fifa": "TPE", "name": "Taiwan", "namePool": "EAST", "foreignRate": 0.22,
        "leagueName": "Taiwan Football Premier League",
        "clubs": [
            c("tainan-city", "Tainan City TSG", "TNC", "Tainan", "Tainan Municipal Stadium", 15000, "#0038A8", "#F4C430", 62, 59, "Tainan City F.C."),
            c("taichung-futuro", "Taichung Futuro", "TCF", "Taichung", "Taiyuan Football Pitch", 3000, "#F26522", "#111111", 61, 58),
            c("taipower", "Taipower FC", "TPC", "Kaohsiung", "Kaohsiung National Stadium", 40000, "#F4C430", "#0038A8", 60, 57),
            c("hang-yuan", "New Taipei Hang Yuan", "HYF", "New Taipei", "Fu Jen University Stadium", 3000, "#C8102E", "#FFFFFF", 59, 56),
            c("ac-taipei", "AC Taipei", "ACT", "Taipei", "Taipei Municipal Stadium", 20000, "#0055A4", "#FFFFFF", 58, 55),
            c("leopard-cat", "Tatung Leopard Cat", "LEO", "Taipei", "Taipei Municipal Stadium", 20000, "#C8102E", "#111111", 58, 55),
            c("taipei-vikings", "Taipei Vikings", "VIK", "Taipei", "Taipei Municipal Stadium", 20000, "#5E2A84", "#FFFFFF", 56, 53),
            c("ming-chuan", "Ming Chuan University", "MCU", "Taoyuan", "Ming Chuan Stadium", 3000, "#00843D", "#FFFFFF", 55, 52),
        ],
    },
    {
        "code": "mac", "fifa": "MAC", "name": "Makau", "namePool": "EAST", "foreignRate": 0.20,
        "leagueName": "Liga de Elite",
        "clubs": [
            c("must-cpk", "MUST CPK", "CPK", "Macau", "Estádio Campo Desportivo", 16272, "#0038A8", "#FFFFFF", 58, 55),
            c("benfica-macau", "Benfica de Macau", "BNM", "Macau", "Estádio Campo Desportivo", 16272, "#C8102E", "#FFFFFF", 58, 55),
            c("monte-carlo", "CD Monte Carlo", "MTC", "Macau", "Estádio Campo Desportivo", 16272, "#F4C430", "#0038A8", 56, 53),
            c("cheng-fung", "Cheng Fung", "CHF", "Macau", "Lin Fong Stadium", 2200, "#00843D", "#FFFFFF", 55, 52),
            c("hang-sai", "Hang Sai", "HGS", "Macau", "Lin Fong Stadium", 2200, "#F26522", "#111111", 54, 51),
            c("lun-lok", "Lun Lok", "LLK", "Macau", "Lin Fong Stadium", 2200, "#5E2A84", "#FFFFFF", 53, 50),
            c("ka-i", "Ka I", "KAI", "Macau", "Lin Fong Stadium", 2200, "#C8102E", "#111111", 53, 50),
            c("gala-macau", "Gala FC", "GAL", "Macau", "Lin Fong Stadium", 2200, "#0055A4", "#FFFFFF", 52, 50),
        ],
    },
    {
        "code": "prk", "fifa": "PRK", "name": "Korea Utara", "namePool": "EAST", "foreignRate": 0.0,
        "leagueName": "DPR Korea Premier League",
        "clubs": [
            c("april-25", "April 25 SC", "A25", "Pyongyang", "Rungrado 1st of May Stadium", 114000, "#C8102E", "#FFFFFF", 64, 61),
            c("ryomyong", "Ryomyong SC", "RYO", "Pyongyang", "Kim Il Sung Stadium", 50000, "#0038A8", "#FFFFFF", 62, 59),
            c("pyongyang-city", "Pyongyang SC", "PYO", "Pyongyang", "Kim Il Sung Stadium", 50000, "#C8102E", "#F4C430", 61, 58),
            c("amrokkang", "Amrokkang SC", "AMR", "Pyongyang", "Yanggakdo Stadium", 30000, "#00843D", "#FFFFFF", 60, 57),
            c("kigwancha", "Kigwancha SC", "KIG", "Sinuiju", "Sinuiju Stadium", 17500, "#0055A4", "#FFFFFF", 59, 56),
            c("sobaeksu", "Sobaeksu SC", "SOB", "Pyongyang", "Yanggakdo Stadium", 30000, "#C8102E", "#111111", 59, 56),
            c("hwaebul", "Hwaebul SC", "HWA", "Pochon", "Hwaebul Stadium", 10000, "#F26522", "#FFFFFF", 58, 55),
            c("sonbong", "Sonbong SC", "SON", "Rason", "Rason Stadium", 10000, "#002366", "#FFFFFF", 57, 54),
        ],
    },
    {
        "code": "mng", "fifa": "MNG", "name": "Mongolia", "namePool": "EAST", "foreignRate": 0.18,
        "leagueName": "Mongolian Premier League",
        "clubs": [
            c("sp-falcons", "SP Falcons", "FAL", "Ulaanbaatar", "MFF Football Centre", 5000, "#0038A8", "#F4C430", 59, 56),
            c("fc-ulaanbaatar", "FC Ulaanbaatar", "ULA", "Ulaanbaatar", "MFF Football Centre", 5000, "#C8102E", "#FFFFFF", 58, 55),
            c("deren-fc", "Deren FC", "DER", "Ulaanbaatar", "MFF Football Centre", 5000, "#00843D", "#FFFFFF", 57, 54),
            c("khangarid", "Khangarid FC", "KHA", "Erdenet", "Erdenet Stadium", 5000, "#F26522", "#111111", 56, 53),
            c("erchim-fc", "Khaan Khuns-Erchim", "ERC", "Ulaanbaatar", "MFF Football Centre", 5000, "#F4C430", "#111111", 57, 54),
            c("tuv-azarganuud", "Tuv Azarganuud", "TUV", "Zuunmod", "MFF Football Centre", 5000, "#0055A4", "#FFFFFF", 55, 52),
            c("khoromkhon", "Khoromkhon FC", "KHO", "Ulaanbaatar", "MFF Football Centre", 5000, "#5E2A84", "#FFFFFF", 54, 51),
            c("bch-lions", "BCH Lions", "BCH", "Ulaanbaatar", "MFF Football Centre", 5000, "#C8102E", "#111111", 54, 51),
        ],
    },
    {
        "code": "gum", "fifa": "GUM", "name": "Guam", "namePool": "EAST", "foreignRate": 0.15,
        "leagueName": "Guam Soccer League",
        "clubs": [
            c("wings-fc", "Wings FC", "WNG", "Dededo", "GFA National Training Center", 5000, "#0038A8", "#FFFFFF", 53, 50),
            c("rovers-guam", "Rovers FC Guam", "ROV", "Dededo", "GFA National Training Center", 5000, "#C8102E", "#FFFFFF", 53, 50),
            c("napa-rovers", "Bank of Guam Strykers", "STR", "Dededo", "GFA National Training Center", 5000, "#00843D", "#F4C430", 52, 50),
            c("guam-shipyard", "Guam Shipyard", "SHP", "Hagåtña", "GFA National Training Center", 5000, "#F26522", "#111111", 52, 49),
            c("quality-dist", "Quality Distributors", "QLD", "Dededo", "GFA National Training Center", 5000, "#F4C430", "#111111", 51, 49),
            c("islanders-guam", "Islanders FC", "ISL", "Dededo", "GFA National Training Center", 5000, "#0055A4", "#FFFFFF", 51, 49),
            c("sidekick-sc", "Sidekick SC", "SDK", "Dededo", "GFA National Training Center", 5000, "#5E2A84", "#FFFFFF", 50, 48),
            c("tigers-guam", "Tigers FC Guam", "TIG", "Dededo", "GFA National Training Center", 5000, "#C8102E", "#111111", 50, 48),
        ],
    },
    {
        "code": "nmi", "fifa": "NMI", "name": "Kep. Mariana Utara", "namePool": "EAST", "foreignRate": 0.15,
        "leagueName": "Marianas Soccer League",
        "clubs": [
            c("eleven-tiger", "Eleven Tiger FC", "ETG", "Saipan", "NMI Soccer Training Center", 3000, "#F26522", "#111111", 51, 49),
            c("tan-holdings", "Tan Holdings FC", "TAN", "Saipan", "NMI Soccer Training Center", 3000, "#0038A8", "#FFFFFF", 51, 49),
            c("mp-united", "MP United FC", "MPU", "Saipan", "NMI Soccer Training Center", 3000, "#C8102E", "#FFFFFF", 50, 48),
            c("paire-fc", "Paire FC", "PAI", "Saipan", "NMI Soccer Training Center", 3000, "#00843D", "#FFFFFF", 50, 48),
            c("kano-fc", "Kanoa FC", "KAN", "Saipan", "NMI Soccer Training Center", 3000, "#F4C430", "#0038A8", 49, 48),
            c("matansa-fc", "Matansa FC", "MAT", "Saipan", "NMI Soccer Training Center", 3000, "#5E2A84", "#FFFFFF", 49, 48),
            c("shirleys-fc", "Shirley's FC", "SHR", "Saipan", "NMI Soccer Training Center", 3000, "#C8102E", "#F4C430", 49, 48),
            c("old-bwi", "Old Bwi FC", "OBW", "Saipan", "NMI Soccer Training Center", 3000, "#111111", "#FFFFFF", 49, 48),
        ],
    },

    # ==================== WAFF (9 remaining) ====================
    {
        "code": "irq", "fifa": "IRQ", "name": "Irak", "namePool": "ARAB", "foreignRate": 0.22,
        "leagueName": "Iraq Stars League",
        "clubs": [
            c("al-shorta", "Al-Shorta SC", "SHO", "Baghdad", "Al-Shaab Stadium", 35700, "#00843D", "#FFFFFF", 73, 67, "Al-Shorta SC"),
            c("al-quwa", "Al-Quwa Al-Jawiya", "QUW", "Baghdad", "Al-Shaab Stadium", 35700, "#0038A8", "#FFFFFF", 72, 66, "Al-Quwa Al-Jawiya"),
            c("al-zawraa", "Al-Zawraa SC", "ZAW", "Baghdad", "Al-Zawraa Stadium", 15443, "#FFFFFF", "#111111", 71, 65, "Al-Zawraa SC"),
            c("al-talaba", "Al-Talaba SC", "TAL", "Baghdad", "Al-Madina Stadium", 32000, "#0055A4", "#FFFFFF", 69, 64),
            c("zakho-sc", "Zakho SC", "ZAK", "Zakho", "Zakho International Stadium", 20000, "#C8102E", "#FFFFFF", 68, 63),
            c("duhok-sc", "Duhok SC", "DUH", "Duhok", "Duhok Stadium", 22800, "#F4C430", "#0038A8", 68, 63),
            c("erbil-sc", "Erbil SC", "ERB", "Erbil", "Franso Hariri Stadium", 25000, "#F4C430", "#111111", 67, 62),
            c("al-najaf", "Al-Najaf SC", "NAJ", "Najaf", "Al-Najaf Stadium", 30000, "#0038A8", "#F4C430", 67, 62),
            c("al-mina", "Al-Minaa SC", "MIN", "Basra", "Al-Minaa Olympic Stadium", 30000, "#0055A4", "#FFFFFF", 66, 61),
            c("naft-al-basra", "Naft Al-Basra", "NFB", "Basra", "Al-Fayhaa Stadium", 10000, "#C8102E", "#111111", 65, 60),
            c("al-kahrabaa", "Al-Kahrabaa SC", "KAH", "Baghdad", "Al-Zawraa Stadium", 15443, "#F4C430", "#111111", 65, 60),
            c("al-karma", "Al-Karma SC", "KAR", "Al-Karma", "Al-Ramadi Stadium", 15000, "#F26522", "#FFFFFF", 64, 60),
        ],
    },
    {
        "code": "jor", "fifa": "JOR", "name": "Yordania", "namePool": "ARAB", "foreignRate": 0.18,
        "leagueName": "Jordanian Pro League",
        "clubs": [
            c("al-hussein-irbid", "Al-Hussein SC (Irbid)", "HUS", "Irbid", "Al-Hassan Stadium", 12000, "#F4C430", "#111111", 70, 65, "Al-Hussein SC (Irbid)"),
            c("al-faisaly-jor", "Al-Faisaly SC", "FAI", "Amman", "Amman International Stadium", 17619, "#3895D3", "#FFFFFF", 70, 65, "Al-Faisaly SC"),
            c("al-wehdat", "Al-Wehdat SC", "WEH", "Amman", "King Abdullah II Stadium", 13265, "#00843D", "#C8102E", 69, 64, "Al-Wehdat SC"),
            c("al-ramtha", "Al-Ramtha SC", "RAM", "Ar-Ramtha", "Al-Hassan Stadium", 12000, "#0038A8", "#FFFFFF", 66, 62),
            c("shabab-al-ordon", "Shabab Al-Ordon", "SHB", "Amman", "King Abdullah II Stadium", 13265, "#C8102E", "#FFFFFF", 65, 61),
            c("al-salt", "Al-Salt SC", "SLT", "Al-Salt", "Prince Hussein Stadium", 7500, "#00843D", "#FFFFFF", 64, 60),
            c("al-ahli-amman", "Al-Ahli Amman", "AHA", "Amman", "Amman International Stadium", 17619, "#FFFFFF", "#0038A8", 63, 59),
            c("al-jazeera-jor", "Al-Jazeera Amman", "JAZ", "Amman", "Amman International Stadium", 17619, "#C8102E", "#FFFFFF", 63, 59),
            c("maan-sc", "Ma'an SC", "MAA", "Ma'an", "Princess Haya Stadium", 5000, "#0055A4", "#FFFFFF", 61, 58),
            c("moghayer-sarhan", "Moghayer Al-Sarhan", "MOG", "Mafraq", "Prince Mohammed Stadium", 11402, "#F26522", "#111111", 61, 58),
        ],
    },
    {
        "code": "oma", "fifa": "OMA", "name": "Oman", "namePool": "ARAB", "foreignRate": 0.18,
        "leagueName": "Oman Professional League",
        "clubs": [
            c("al-seeb", "Al-Seeb Club", "SEB", "Seeb", "Al-Seeb Stadium", 14000, "#F4C430", "#00843D", 68, 64, "Al-Seeb Club"),
            c("al-nahda-oma", "Al-Nahda Club", "NAH", "Al-Buraimi", "Al-Buraimi Sports Complex", 17000, "#00843D", "#FFFFFF", 67, 63, "Al-Nahda Club (Oman)"),
            c("dhofar", "Dhofar Club", "DHO", "Salalah", "Al-Saada Stadium", 8000, "#C8102E", "#FFFFFF", 66, 62),
            c("al-suwaiq", "Al-Suwaiq Club", "SUW", "Al-Suwaiq", "Al-Seeb Stadium", 14000, "#F4C430", "#111111", 65, 61),
            c("oman-club", "Oman Club", "OMN", "Muscat", "Sultan Qaboos Sports Complex", 34000, "#C8102E", "#00843D", 64, 60),
            c("sohar-sc", "Sohar SC", "SOH", "Sohar", "Sohar Regional Sports Complex", 19000, "#00843D", "#FFFFFF", 63, 59),
            c("al-nasr-salalah", "Al-Nasr Salalah", "NSR", "Salalah", "Al-Saada Stadium", 8000, "#0038A8", "#FFFFFF", 63, 59),
            c("bahla-club", "Bahla Club", "BAH", "Bahla", "Nizwa Sports Complex", 10000, "#F4C430", "#111111", 61, 58),
            c("al-rustaq", "Al-Rustaq Club", "RUS", "Rustaq", "Rustaq Sports Complex", 17000, "#8B0029", "#FFFFFF", 62, 58),
            c("al-shabab-oma", "Al-Shabab Oman", "SHB", "Barka", "Al-Seeb Stadium", 14000, "#0055A4", "#FFFFFF", 61, 58),
        ],
    },
    {
        "code": "bhr", "fifa": "BHR", "name": "Bahrain", "namePool": "ARAB", "foreignRate": 0.22,
        "leagueName": "Bahraini Premier League",
        "clubs": [
            c("al-khaldiya", "Al-Khaldiya SC", "KHL", "Riffa", "Bahrain National Stadium", 24000, "#F4C430", "#111111", 68, 64, "Al-Khaldiya SC"),
            c("al-riffa", "Al-Riffa SC", "RIF", "Riffa", "Bahrain National Stadium", 24000, "#3895D3", "#FFFFFF", 68, 64, "Al-Riffa SC"),
            c("al-muharraq", "Al-Muharraq SC", "MUH", "Muharraq", "Al Muharraq Stadium", 20000, "#C8102E", "#FFFFFF", 68, 64, "Al-Muharraq SC"),
            c("manama-club", "Manama Club", "MAN", "Manama", "Khalifa Sports City", 15000, "#0038A8", "#FFFFFF", 65, 61),
            c("al-ahli-bhr", "Al-Ahli Manama", "AHB", "Manama", "Khalifa Sports City", 15000, "#F4C430", "#111111", 64, 60),
            c("al-najma-bhr", "Al-Najma SC", "NJM", "Manama", "Khalifa Sports City", 15000, "#00843D", "#FFFFFF", 63, 59),
            c("sitra-club", "Sitra Club", "SIT", "Sitra", "Khalifa Sports City", 15000, "#0038A8", "#F4C430", 62, 58),
            c("east-riffa", "East Riffa Club", "ERF", "Riffa", "Bahrain National Stadium", 24000, "#0055A4", "#FFFFFF", 62, 58),
            c("al-shabab-bhr", "Al-Shabab Bahrain", "SHB", "Jidhafs", "Khalifa Sports City", 15000, "#8B0029", "#FFFFFF", 61, 58),
            c("malkiya-club", "Malkiya Club", "MLK", "Malkiya", "Khalifa Sports City", 15000, "#00843D", "#F4C430", 61, 57),
        ],
    },
    {
        "code": "kuw", "fifa": "KUW", "name": "Kuwait", "namePool": "ARAB", "foreignRate": 0.24,
        "leagueName": "Kuwait Premier League",
        "clubs": [
            c("kuwait-sc", "Kuwait SC", "KSC", "Kuwait City", "Al Kuwait Sports Club Stadium", 16500, "#FFFFFF", "#C8102E", 70, 65, "Kuwait SC"),
            c("al-arabi-kuw", "Al-Arabi SC (Kuwait)", "ARB", "Mansouriya", "Sabah Al Salem Stadium", 15000, "#00843D", "#FFFFFF", 69, 64, "Al-Arabi SC (Kuwait)"),
            c("qadsia-sc", "Qadsia SC", "QAD", "Hawalli", "Mohammed Al-Hamad Stadium", 22000, "#F4C430", "#111111", 69, 64, "Qadsia SC"),
            c("al-salmiya", "Al-Salmiya SC", "SAL", "Salmiya", "Thamir Stadium", 16105, "#3895D3", "#FFFFFF", 66, 62),
            c("kazma-sc", "Kazma SC", "KAZ", "Adiliya", "Al-Sadaqua Walsalam Stadium", 21500, "#F26522", "#FFFFFF", 65, 61),
            c("al-nasr-kuw", "Al-Nasr SC Kuwait", "NSK", "Ardiya", "Ali Sabah Al-Salem Stadium", 10000, "#C8102E", "#FFFFFF", 63, 59),
            c("al-fahaheel", "Al-Fahaheel SC", "FAH", "Fahaheel", "Al-Ahmadi Stadium", 18000, "#C8102E", "#111111", 63, 59),
            c("khaitan-sc", "Khaitan SC", "KHI", "Khaitan", "Khaitan Stadium", 10000, "#C8102E", "#FFFFFF", 61, 58),
            c("al-tadhamon", "Al-Tadhamon SC", "TAD", "Farwaniya", "Farwaniya Stadium", 14000, "#0038A8", "#FFFFFF", 61, 58),
            c("al-yarmouk", "Al-Yarmouk SC", "YAR", "Mishref", "Mishref Stadium", 12000, "#00843D", "#FFFFFF", 60, 57),
        ],
    },
    {
        "code": "syr", "fifa": "SYR", "name": "Suriah", "namePool": "ARAB", "foreignRate": 0.12,
        "leagueName": "Syrian Premier League",
        "clubs": [
            c("al-futowa", "Al-Fotuwa SC", "FOT", "Deir ez-Zor", "Al-Jalaa Stadium", 10000, "#0038A8", "#FFFFFF", 64, 60),
            c("al-ittihad-aleppo", "Al-Ittihad Ahli Aleppo", "ITA", "Aleppo", "Aleppo International Stadium", 53200, "#C8102E", "#FFFFFF", 64, 60),
            c("tishreen-sc", "Tishreen SC", "TIS", "Latakia", "Al-Assad Stadium", 28000, "#F4C430", "#C8102E", 63, 59),
            c("al-karamah", "Al-Karamah SC", "KRM", "Homs", "Khalid ibn al-Walid Stadium", 32000, "#0038A8", "#FFFFFF", 63, 59),
            c("al-jaish-syr", "Al-Jaish Damascus", "JAI", "Damascus", "Abbasiyyin Stadium", 30000, "#C8102E", "#111111", 63, 59),
            c("hutteen-sc", "Hutteen SC", "HUT", "Latakia", "Al-Assad Stadium", 28000, "#0055A4", "#FFFFFF", 61, 58),
            c("jableh-sc", "Jableh SC", "JAB", "Jableh", "Al-Baath Stadium", 10000, "#0038A8", "#FFFFFF", 61, 58),
            c("al-wahda-damascus", "Al-Wahda Damascus", "WAH", "Damascus", "Al-Jalaa Stadium", 10000, "#F26522", "#FFFFFF", 62, 58),
        ],
    },
    {
        "code": "lbn", "fifa": "LBN", "name": "Lebanon", "namePool": "ARAB", "foreignRate": 0.16,
        "leagueName": "Lebanese Premier League",
        "clubs": [
            c("al-ansar-lbn", "Al-Ansar FC", "ANS", "Beirut", "Camille Chamoun Stadium", 49500, "#00843D", "#FFFFFF", 64, 60),
            c("nejmeh-sc", "Nejmeh SC", "NEJ", "Beirut", "Camille Chamoun Stadium", 49500, "#8B0029", "#FFFFFF", 64, 60),
            c("al-ahed", "Al-Ahed FC", "AHD", "Beirut", "Al-Ahed Stadium", 2000, "#F4C430", "#111111", 65, 61),
            c("safa-sc", "Safa SC", "SAF", "Beirut", "Safa Stadium", 4000, "#0038A8", "#F4C430", 62, 58),
            c("bourj-fc", "Bourj FC", "BRJ", "Beirut", "Fouad Chehab Stadium", 5000, "#F4C430", "#0038A8", 61, 57),
            c("racing-beirut", "Racing Beirut", "RAC", "Beirut", "Fouad Chehab Stadium", 5000, "#FFFFFF", "#0038A8", 60, 57),
            c("shabab-al-sahel", "Shabab Al-Sahel", "SAS", "Beirut", "Fouad Chehab Stadium", 5000, "#0055A4", "#FFFFFF", 60, 57),
            c("tadamon-sour", "Tadamon Sour", "TSR", "Tyre", "Sour Municipal Stadium", 6500, "#0038A8", "#FFFFFF", 59, 56),
        ],
    },
    {
        "code": "yem", "fifa": "YEM", "name": "Yaman", "namePool": "ARAB", "foreignRate": 0.10,
        "leagueName": "Yemeni League",
        "clubs": [
            c("al-ahli-sanaa", "Al-Ahli Sanaa", "AHS", "Sanaa", "Al-Thawra Sports City", 30000, "#C8102E", "#FFFFFF", 58, 55),
            c("al-wahda-sanaa", "Al-Wahda Sanaa", "WHS", "Sanaa", "Al-Thawra Sports City", 30000, "#0038A8", "#FFFFFF", 57, 54),
            c("al-tilal-aden", "Al-Tilal SC", "TIL", "Aden", "22 May Stadium", 30000, "#C8102E", "#111111", 57, 54),
            c("al-saqr-taizz", "Al-Saqr SC", "SAQ", "Taizz", "Al-Shuhada Stadium", 10000, "#F4C430", "#111111", 56, 53),
            c("al-oruba-yem", "Al-Oruba Zabid", "ORU", "Sanaa", "Al-Thawra Sports City", 30000, "#00843D", "#FFFFFF", 56, 53),
            c("fahman-abyan", "Fahman Abyan", "FAH", "Abyan", "22 May Stadium", 30000, "#0055A4", "#FFFFFF", 56, 53),
            c("al-yarmuk-sanaa", "Al-Yarmuk Al-Rawda", "YRM", "Sanaa", "Al-Thawra Sports City", 30000, "#00843D", "#F4C430", 55, 52),
            c("shabab-al-jeel", "Shabab Al-Jeel", "SHJ", "Al Hudaydah", "Al-Ulufi Stadium", 10000, "#C8102E", "#FFFFFF", 54, 51),
        ],
    },
    {
        "code": "ple", "fifa": "PLE", "name": "Palestina", "namePool": "ARAB", "foreignRate": 0.10,
        "leagueName": "West Bank Premier League",
        "clubs": [
            c("jabal-al-mukaber", "Jabal Al-Mukaber", "JAM", "Jerusalem", "Faisal Al-Husseini Stadium", 12500, "#F4C430", "#111111", 62, 58),
            c("hilal-al-quds", "Hilal Al-Quds", "HLQ", "Jerusalem", "Faisal Al-Husseini Stadium", 12500, "#0038A8", "#FFFFFF", 62, 58),
            c("shabab-al-khalil", "Shabab Al-Khalil", "SHK", "Hebron", "Dura International Stadium", 18000, "#111111", "#FFFFFF", 61, 57),
            c("shabab-al-dhahiriya", "Shabab Al-Dhahiriya", "SHD", "Al-Dhahiriya", "Dura International Stadium", 18000, "#C8102E", "#FFFFFF", 60, 56),
            c("markaz-balata", "Markaz Balata", "BAL", "Nablus", "Nablus Football Stadium", 4000, "#F4C430", "#0038A8", 60, 56),
            c("ahli-al-khaleel", "Ahli Al-Khaleel", "AKH", "Hebron", "Hussein Bin Ali Stadium", 8000, "#C8102E", "#FFFFFF", 59, 55),
            c("taraji-wadi-al-nes", "Taraji Wadi Al-Nes", "TWN", "Bethlehem", "Al-Khader Stadium", 6000, "#00843D", "#FFFFFF", 58, 55),
            c("islami-qalqilya", "Islami Qalqilya", "ISQ", "Qalqilya", "Nablus Football Stadium", 4000, "#00843D", "#FFFFFF", 57, 54),
        ],
    },

    # ==================== CAFA (5 remaining) ====================
    {
        "code": "uzb", "fifa": "UZB", "name": "Uzbekistan", "namePool": "CAFA", "foreignRate": 0.22,
        "leagueName": "Uzbekistan Super League",
        "clubs": [
            c("pakhtakor", "Pakhtakor Tashkent", "PAK", "Tashkent", "Pakhtakor Central Stadium", 35000, "#F4C430", "#0038A8", 74, 68, "Pakhtakor FC"),
            c("nasaf-qarshi", "FC Nasaf Qarshi", "NAS", "Qarshi", "Markaziy Stadium", 21000, "#C8102E", "#FFFFFF", 73, 67, "FC Nasaf"),
            c("navbahor", "Navbahor Namangan", "NAV", "Namangan", "Markaziy Stadium Namangan", 22000, "#C8102E", "#0038A8", 72, 66, "PFC Navbahor Namangan"),
            c("okmk", "FC OKMK Olmaliq", "OKM", "Olmaliq", "OKMK Sport Majmuasi", 12000, "#F4C430", "#111111", 70, 65),
            c("neftchi-fergana", "Neftchi Fergana", "NEF", "Fergana", "Istiqlol Stadium", 20000, "#00843D", "#FFFFFF", 69, 64),
            c("sogdiana", "Sogdiana Jizzakh", "SOG", "Jizzakh", "Sogdiana Stadium", 11650, "#0038A8", "#FFFFFF", 68, 63),
            c("bunyodkor", "FC Bunyodkor", "BUN", "Tashkent", "Milliy Stadium", 34000, "#0055A4", "#FFFFFF", 68, 63),
            c("lokomotiv-tashkent", "Lokomotiv Tashkent", "LOK", "Tashkent", "Lokomotiv Stadium", 8000, "#C8102E", "#00843D", 67, 62),
            c("andijon-fc", "FC Andijon", "AND", "Andijan", "Bobur Arena", 18360, "#C8102E", "#FFFFFF", 67, 62),
            c("dinamo-samarkand", "Dinamo Samarqand", "DIN", "Samarkand", "Dinamo Stadium", 13800, "#0038A8", "#FFFFFF", 66, 61),
            c("surkhon-termez", "Surkhon Termez", "SUR", "Termez", "Alpomish Stadium", 10000, "#F4C430", "#0038A8", 65, 61),
            c("qizilqum", "Qizilqum Zarafshon", "QIZ", "Navoiy", "Yoshlar Stadium", 12500, "#C8102E", "#F4C430", 65, 61),
        ],
    },
    {
        "code": "tjk", "fifa": "TJK", "name": "Tajikistan", "namePool": "CAFA", "foreignRate": 0.22,
        "leagueName": "Tajikistan Higher League",
        "clubs": [
            c("istiklol", "FC Istiklol", "IST", "Dushanbe", "Pamir Stadium", 20000, "#C8102E", "#111111", 67, 63, "FC Istiklol"),
            c("ravshan-kulob", "Ravshan Kulob", "RAV", "Kulob", "Kulob Central Stadium", 20000, "#0038A8", "#FFFFFF", 62, 59),
            c("khujand", "FK Khujand", "KHU", "Khujand", "20 Years of Independence Stadium", 25000, "#0055A4", "#FFFFFF", 62, 59),
            c("regar-tadaz", "Regar-TadAZ", "REG", "Tursunzoda", "TALCO Arena", 10000, "#C8102E", "#FFFFFF", 61, 58),
            c("cska-pamir", "CSKA Pamir Dushanbe", "CSK", "Dushanbe", "CSKA Stadium", 7000, "#C8102E", "#0038A8", 60, 57),
            c("khatlon", "FK Khatlon", "KHA", "Bokhtar", "Tsentralnyi Stadium", 10000, "#00843D", "#FFFFFF", 59, 56),
            c("eskhata", "Eskhata Khujand", "ESK", "Khujand", "Spartak Stadium", 5000, "#0038A8", "#F4C430", 59, 56),
            c("hosilot", "Hosiloti Farkhor", "HOS", "Farkhor", "Central Stadium", 12000, "#00843D", "#FFFFFF", 58, 55),
        ],
    },
    {
        "code": "kgz", "fifa": "KGZ", "name": "Kirgistan", "namePool": "CAFA", "foreignRate": 0.20,
        "leagueName": "Kyrgyz Premier League",
        "clubs": [
            c("abdysh-ata", "Abdysh-Ata Kant", "ABD", "Kant", "Nitro Arena", 3000, "#F26522", "#111111", 65, 61),
            c("dordoi-bishkek", "Dordoi Bishkek", "DOR", "Bishkek", "Dolen Omurzakov Stadium", 23000, "#F4C430", "#0038A8", 64, 60),
            c("alay-osh", "Alay Osh", "ALA", "Osh", "Suyumbayev Stadium", 11200, "#F4C430", "#111111", 62, 58),
            c("muras-united", "Muras United", "MUR", "Jalal-Abad", "Kurmanbek Stadium", 4500, "#0038A8", "#FFFFFF", 62, 58),
            c("neftchi-kochkor", "Neftchi Kochkor-Ata", "NFK", "Kochkor-Ata", "Neftyannik Stadium", 5000, "#00843D", "#FFFFFF", 60, 57),
            c("alga-bishkek", "Alga Bishkek", "ALG", "Bishkek", "Dolen Omurzakov Stadium", 23000, "#C8102E", "#FFFFFF", 60, 57),
            c("ilbirs-bishkek", "Ilbirs Bishkek", "ILB", "Bishkek", "FFKR Stadium", 3000, "#0055A4", "#FFFFFF", 58, 55),
            c("talant-fc", "FC Talant", "TAL", "Kant", "Sport City Stadium", 3000, "#5E2A84", "#FFFFFF", 58, 55),
        ],
    },
    {
        "code": "tkm", "fifa": "TKM", "name": "Turkmenistan", "namePool": "CAFA", "foreignRate": 0.08,
        "leagueName": "Ýokary Liga",
        "clubs": [
            c("arkadag-fc", "FK Arkadag", "ARK", "Arkadag", "Arkadag Stadium", 10000, "#00843D", "#FFFFFF", 66, 62),
            c("altyn-asyr", "Altyn Asyr FK", "ALT", "Ashgabat", "Ashgabat Stadium", 20000, "#0038A8", "#F4C430", 64, 60),
            c("ahal-fk", "Ahal FK", "AHA", "Anau", "Ashgabat Stadium", 20000, "#00843D", "#F4C430", 63, 59),
            c("kopetdag", "Köpetdag Aşgabat", "KOP", "Ashgabat", "Köpetdag Stadium", 26503, "#0038A8", "#FFFFFF", 60, 57),
            c("shagadam", "Şagadam FK", "SAG", "Türkmenbaşy", "Şagadam Stadium", 5000, "#0055A4", "#FFFFFF", 59, 56),
            c("merw-mary", "Merw Mary", "MRW", "Mary", "Mary Sport Toplumy", 10000, "#C8102E", "#FFFFFF", 59, 56),
            c("nebitci", "Nebitçi FT", "NEB", "Balkanabat", "Sport Toplumy", 10000, "#F26522", "#111111", 58, 55),
            c("ashgabat-fk", "FC Aşgabat", "ASH", "Ashgabat", "Nusaý Stadium", 3000, "#00843D", "#FFFFFF", 58, 55),
        ],
    },
    {
        "code": "afg", "fifa": "AFG", "name": "Afghanistan", "namePool": "CAFA", "foreignRate": 0.12,
        "leagueName": "Afghanistan Champions League",
        "clubs": [
            c("attack-energy", "Attack Energy SC", "ATT", "Herat", "Herat Stadium", 10000, "#C8102E", "#111111", 57, 54),
            c("abu-muslim", "Abu Muslim FC", "ABU", "Farah", "Ghazi Stadium", 25000, "#00843D", "#FFFFFF", 56, 53),
            c("shaheen-asmayee", "Shaheen Asmayee", "SHA", "Kabul", "Ghazi Stadium", 25000, "#0038A8", "#F4C430", 56, 53),
            c("sorkh-poshan", "Sorkh Poshan Khafi", "SRK", "Herat", "Herat Stadium", 10000, "#C8102E", "#FFFFFF", 55, 52),
            c("mawjhai-amu", "Mawjhai Amu", "MAW", "Kunduz", "Ghazi Stadium", 25000, "#0055A4", "#FFFFFF", 54, 51),
            c("toofan-harirod", "Toofan Harirod", "TOO", "Herat", "Herat Stadium", 10000, "#F26522", "#FFFFFF", 55, 52),
            c("simorgh-alborz", "Simorgh Alborz", "SIM", "Mazar-i-Sharif", "Ghazi Stadium", 25000, "#F4C430", "#111111", 54, 51),
            c("de-maiwind", "De Maiwand Atalan", "DMA", "Kandahar", "Ghazi Stadium", 25000, "#00843D", "#111111", 53, 50),
        ],
    },

    # ==================== SAFF (6 remaining) ====================
    {
        "code": "ban", "fifa": "BAN", "name": "Bangladesh", "namePool": "SAFF", "foreignRate": 0.22,
        "leagueName": "Bangladesh Premier League",
        "clubs": [
            c("bashundhara-kings", "Bashundhara Kings", "BSK", "Dhaka", "Bashundhara Kings Arena", 14000, "#C8102E", "#111111", 65, 61, "Bashundhara Kings"),
            c("abahani-dhaka", "Dhaka Abahani", "ABA", "Dhaka", "Bangabandhu National Stadium", 36000, "#3895D3", "#F4C430", 62, 58),
            c("mohammedan-dhaka", "Mohammedan SC Dhaka", "MSC", "Dhaka", "Cumilla Stadium", 18000, "#111111", "#FFFFFF", 62, 58),
            c("sheikh-jamal", "Sheikh Jamal DC", "SJD", "Dhaka", "Gopalganj Stadium", 15000, "#F4C430", "#00843D", 60, 56),
            c("sheikh-russel", "Sheikh Russel KC", "SRK", "Dhaka", "Bashundhara Kings Arena", 14000, "#0055A4", "#FFFFFF", 59, 56),
            c("fortis-fc", "Fortis FC", "FOR", "Rajshahi", "Rajshahi District Stadium", 15000, "#00843D", "#FFFFFF", 59, 55),
            c("police-fc-ban", "Bangladesh Police FC", "POL", "Mymensingh", "Rafiq Uddin Bhuiyan Stadium", 15000, "#002366", "#F4C430", 58, 55),
            c("chittagong-abahani", "Chittagong Abahani", "CAB", "Chittagong", "MA Aziz Stadium", 30000, "#0038A8", "#FFFFFF", 58, 55),
        ],
    },
    {
        "code": "mdv", "fifa": "MDV", "name": "Maladewa", "namePool": "SAFF", "foreignRate": 0.18,
        "leagueName": "Dhivehi Premier League",
        "clubs": [
            c("maziya-src", "Maziya S&RC", "MAZ", "Malé", "National Football Stadium", 11850, "#00843D", "#FFFFFF", 62, 58),
            c("club-eagles", "Club Eagles", "EAG", "Malé", "National Football Stadium", 11850, "#5E2A84", "#FFFFFF", 59, 56),
            c("tc-sports", "TC Sports Club", "TCS", "Malé", "National Football Stadium", 11850, "#F4C430", "#0038A8", 58, 55),
            c("club-valencia-mdv", "Club Valencia", "VAL", "Malé", "National Football Stadium", 11850, "#F4C430", "#0055A4", 58, 55),
            c("super-united", "Super United Sports", "SUS", "Malé", "National Football Stadium", 11850, "#C8102E", "#FFFFFF", 57, 54),
            c("club-green-streets", "Club Green Streets", "CGS", "Malé", "National Football Stadium", 11850, "#00843D", "#F4C430", 57, 54),
            c("united-victory", "United Victory", "UVC", "Malé", "National Football Stadium", 11850, "#0038A8", "#FFFFFF", 56, 53),
            c("buru-sports", "Buru Sports Club", "BUR", "Malé", "National Football Stadium", 11850, "#F26522", "#111111", 55, 52),
        ],
    },
    {
        "code": "nep", "fifa": "NEP", "name": "Nepal", "namePool": "SAFF", "foreignRate": 0.16,
        "leagueName": "Martyr's Memorial A-Division",
        "clubs": [
            c("church-boys", "Church Boys United", "CBU", "Lalitpur", "Dasharath Rangasala", 15000, "#C8102E", "#FFFFFF", 59, 56),
            c("machhindra-fc", "Machhindra FC", "MAC", "Kathmandu", "Dasharath Rangasala", 15000, "#FFFFFF", "#0038A8", 59, 56),
            c("manang-marshyangdi", "Manang Marshyangdi", "MMC", "Kathmandu", "Dasharath Rangasala", 15000, "#0038A8", "#FFFFFF", 58, 55),
            c("three-star-nep", "Three Star Club", "TSC", "Lalitpur", "ANFA Complex", 5000, "#0055A4", "#F4C430", 58, 55),
            c("tribhuvan-army", "Tribhuvan Army FC", "TAF", "Kathmandu", "Dasharath Rangasala", 15000, "#00843D", "#111111", 58, 55),
            c("nepal-police", "Nepal Police Club", "NPC", "Kathmandu", "Dasharath Rangasala", 15000, "#002366", "#FFFFFF", 57, 54),
            c("jawalakhel", "Jawalakhel Youth Club", "JYC", "Lalitpur", "ANFA Complex", 5000, "#F4C430", "#111111", 56, 53),
            c("sankata-club", "Sankata Club", "SNK", "Kathmandu", "Dasharath Rangasala", 15000, "#C8102E", "#F4C430", 56, 53),
        ],
    },
    {
        "code": "sri", "fifa": "SRI", "name": "Sri Lanka", "namePool": "SAFF", "foreignRate": 0.14,
        "leagueName": "Sri Lanka Super League",
        "clubs": [
            c("blue-star-sri", "Blue Star SC", "BLS", "Kalutara", "Sugathadasa Stadium", 25000, "#0038A8", "#FFFFFF", 55, 52),
            c("colombo-fc", "Colombo FC", "COL", "Colombo", "Racecourse Stadium", 10000, "#C8102E", "#FFFFFF", 55, 52),
            c("renown-sc", "Renown SC", "REN", "Colombo", "Sugathadasa Stadium", 25000, "#F4C430", "#111111", 54, 51),
            c("sea-hawks", "Sea Hawks FC", "SEA", "Colombo", "Racecourse Stadium", 10000, "#002366", "#FFFFFF", 54, 51),
            c("defenders-fc", "Defenders FC", "DEF", "Homagama", "Sugathadasa Stadium", 25000, "#00843D", "#FFFFFF", 53, 50),
            c("up-country-lions", "Up Country Lions", "UCL", "Nawalapitiya", "Jayathilake Stadium", 5000, "#F26522", "#111111", 53, 50),
            c("new-youngs", "New Youngs FC", "NYF", "Wennappuwa", "Albert Peiris Stadium", 5000, "#0055A4", "#FFFFFF", 52, 49),
            c("blue-eagles-sri", "Blue Eagles SC", "BLE", "Colombo", "Sugathadasa Stadium", 25000, "#3895D3", "#FFFFFF", 52, 49),
        ],
    },
    {
        "code": "bhu", "fifa": "BHU", "name": "Bhutan", "namePool": "SAFF", "foreignRate": 0.16,
        "leagueName": "Bhutan Premier League",
        "clubs": [
            c("paro-fc", "Paro FC", "PAR", "Paro", "Woochu Sports Arena", 5000, "#C8102E", "#F4C430", 58, 55),
            c("thimphu-city", "Thimphu City FC", "THC", "Thimphu", "Changlimithang Stadium", 15000, "#0038A8", "#FFFFFF", 57, 54),
            c("transport-utd", "Transport United", "TRN", "Thimphu", "Changlimithang Stadium", 15000, "#00843D", "#FFFFFF", 56, 53),
            c("rtc-fc", "RTC FC", "RTC", "Thimphu", "Changlimithang Stadium", 15000, "#F26522", "#111111", 55, 52),
            c("tensung-fc", "Tensung FC", "TEN", "Wangdue", "Changlimithang Stadium", 15000, "#002366", "#F4C430", 54, 51),
            c("bff-academy", "BFF Academy U19", "BFF", "Thimphu", "Changlimithang Stadium", 15000, "#F4C430", "#111111", 53, 50),
            c("daga-united", "Daga United", "DAG", "Dagana", "Changlimithang Stadium", 15000, "#5E2A84", "#FFFFFF", 52, 49),
            c("samtse-fc", "Samtse FC", "SAM", "Samtse", "Changlimithang Stadium", 15000, "#0055A4", "#FFFFFF", 52, 49),
        ],
    },
    {
        "code": "pak", "fifa": "PAK", "name": "Pakistan", "namePool": "SAFF", "foreignRate": 0.10,
        "leagueName": "Pakistan Premier League",
        "clubs": [
            c("krl-fc", "Khan Research Laboratories", "KRL", "Rawalpindi", "KRL Ground", 8000, "#00843D", "#FFFFFF", 57, 54),
            c("wapda-fc", "WAPDA FC", "WAP", "Lahore", "Punjab Stadium", 10000, "#0038A8", "#F4C430", 56, 53),
            c("pakistan-army", "Pakistan Army FC", "ARM", "Rawalpindi", "Army Stadium", 7000, "#00843D", "#111111", 56, 53),
            c("pakistan-air-force", "Pakistan Air Force FC", "PAF", "Islamabad", "PAF Complex", 6000, "#3895D3", "#FFFFFF", 55, 52),
            c("k-electric", "K-Electric FC", "KEL", "Karachi", "Peoples Football Stadium", 40000, "#F26522", "#111111", 55, 52),
            c("ssgc-fc", "SSGC FC", "SSG", "Karachi", "KPT Football Stadium", 15000, "#0055A4", "#FFFFFF", 55, 52),
            c("pakistan-navy", "Pakistan Navy FC", "NAV", "Islamabad", "Naval Sports Complex", 5000, "#002366", "#FFFFFF", 54, 51),
            c("muslim-fc", "Muslim FC", "MUS", "Chaman", "Jamal Nasir Stadium", 12000, "#C8102E", "#FFFFFF", 53, 50),
        ],
    },
]


def build_single_tier_pack(spec: dict[str, Any]) -> dict[str, Any]:
    code = spec["code"]
    fifa = spec["fifa"]
    fnames, lnames = REGIONAL_NAMES[spec["namePool"]]
    league_id = f"{code}-liga-1"
    foreign_rate = spec["foreignRate"]

    scraped: dict[str, tuple[list[dict[str, str]], str | None]] = {}
    wiki_clubs = [cl for cl in spec["clubs"] if cl.get("wiki")]
    if wiki_clubs:
        with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
            fmap = {pool.submit(fetch_wiki_club, cl["wiki"], cl["id"], fifa): cl["id"] for cl in wiki_clubs}
            for fut in concurrent.futures.as_completed(fmap):
                cid = fmap[fut]
                try:
                    scraped[cid] = fut.result()
                except Exception:
                    scraped[cid] = ([], None)

    clubs_out: list[dict[str, Any]] = []
    players_out: list[dict[str, Any]] = []
    real_total = 0

    for cl in spec["clubs"]:
        cid = cl["id"]
        rng = det_rng(f"{code}-{cid}-2025")
        sp_list, logo_url = scraped.get(cid, ([], None))
        real_total += len(sp_list)

        squad: list[dict[str, Any]] = []
        pos_c: dict[str, int] = {}
        used_names: set[str] = set()

        for idx, sp in enumerate(sp_list[:23]):
            dpos = assign_pos(sp["macroPos"], pos_c)
            squad.append(make_player(f"{cid}-p{idx+1:02d}", cid, sp["name"], sp["nationality"], dpos, cl["tierScore"], rng, idx < 12))
            used_names.add(sp["name"].lower())

        have: dict[str, int] = {}
        for p in squad:
            have[p["position"]] = have.get(p["position"], 0) + 1
        req: dict[str, int] = {}
        for pos in TARGET_SQUAD_POSITIONS:
            req[pos] = req.get(pos, 0) + 1

        next_i = len(squad) + 1
        for pos, cnt in req.items():
            for _ in range(max(0, cnt - have.get(pos, 0))):
                is_for = rng.random() < foreign_rate
                for _ in range(20):
                    if is_for:
                        fn, ln, nat = rng.choice(FOREIGN_POOL)
                        nm = f"{fn} {ln}"
                    else:
                        nm = f"{rng.choice(fnames)} {rng.choice(lnames)}"
                        nat = fifa
                    if nm.lower() not in used_names:
                        used_names.add(nm.lower())
                        break
                else:
                    nm = f"Player {cid.upper()} {next_i}"
                    nat = fifa
                squad.append(make_player(f"{cid}-p{next_i:02d}", cid, nm, nat, pos, cl["tierScore"], rng, len(squad) < 11))
                next_i += 1

        lineup, bench = pick_lineup(squad)
        total_w = sum(p["wage"] for p in squad)
        clubs_out.append({
            "id": cid,
            "leagueId": league_id,
            "name": cl["name"],
            "shortCode": cl["shortCode"],
            "city": cl["city"],
            "stadiumName": cl["stadiumName"],
            "stadiumCapacity": cl["stadiumCapacity"],
            "logoUrl": logo_url,
            "primaryColor": cl["primaryColor"],
            "secondaryColor": cl["secondaryColor"],
            "reputation": cl["rep"],
            "budget": max(150_000, int(round((cl["rep"] - 40) * 15_000 / 25_000) * 25_000)),
            "wageBudget": int(round(total_w * 1.25 / 500) * 500),
            "facilities": {
                "stadium": max(1, min(4, (cl["rep"] - 48) // 8)),
                "training": max(1, min(4, (cl["rep"] - 48) // 8)),
                "academy": max(1, min(4, (cl["rep"] - 50) // 8)),
            },
            "tactics": {
                "formation": "4-3-3",
                "mentality": "BAL",
                "lineup": lineup,
                "bench": bench,
            },
        })
        players_out.extend(squad)

    league_obj = {
        "id": league_id,
        "name": spec["leagueName"],
        "country": spec["name"],
        "tier": 1,
        "format": "DOUBLE_ROUND_ROBIN",
        "promotionSpots": 0,
        "relegationSpots": 0,
    }

    print(f"  [{code.upper()}] {spec['name']:<19} clubs={len(clubs_out):2d} | players={len(players_out):3d} (real scraped: {real_total})")
    return {
        "countryCode": code,
        "countryName": spec["name"],
        "leagues": [league_obj],
        "clubs": clubs_out,
        "players": players_out,
    }


def main() -> None:
    PACKS_DIR.mkdir(parents=True, exist_ok=True)
    idx_path = PACKS_DIR / "index.json"
    idx = json.loads(idx_path.read_text(encoding="utf-8"))

    # Keep existing 14 packs intact, replace/append the 33 remaining
    existing_by_code = {pk["code"]: pk for pk in idx["packs"]}

    for spec in REMAINING_33:
        pack = build_single_tier_pack(spec)
        out_file = PACKS_DIR / f"{spec['code']}.json"
        out_file.write_text(json.dumps(pack, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        existing_by_code[spec["code"]] = {
            "code": spec["code"],
            "name": spec["name"],
            "file": f"/data/packs/{spec['code']}.json",
            "leagueCount": len(pack["leagues"]),
            "clubCount": len(pack["clubs"]),
            "playerCount": len(pack["players"]),
        }

    idx["packs"] = list(existing_by_code.values())
    idx["generatedAt"] = datetime.now(timezone.utc).isoformat()
    idx_path.write_text(json.dumps(idx, ensure_ascii=False, indent=2), encoding="utf-8")

    tot_l = sum(p.get("leagueCount", p.get("leagues", 1)) for p in idx["packs"])
    tot_c = sum(p.get("clubCount", p.get("clubs", 0)) for p in idx["packs"])
    tot_p = sum(p.get("playerCount", p.get("players", 0)) for p in idx["packs"])
    print("-" * 72)
    print(f"ALL 47 AFC PACKS READY! {len(idx['packs'])} countries | {tot_l} leagues | {tot_c} clubs | {tot_p:,} players")


if __name__ == "__main__":
    main()
