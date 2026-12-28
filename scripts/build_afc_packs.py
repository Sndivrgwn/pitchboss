#!/usr/bin/env python3
"""
PitchBoss Multi-Country AFC Pack Builder (Phase 1: 5 ASEAN + 4 East Asia = 9 Nations, 18 Leagues)
-------------------------------------------------------------------------------------------------
Generates modular per-country JSON packs under public/data/packs/<country>.json + index.json.
- Copies our already-scraped Indonesia pack (Liga 1 + Liga 2, real Wikidata ages & logos) to idn.json
- Scrapes real club squads & logos from English Wikipedia for Thailand, Malaysia, Vietnam,
  Singapore, Japan, South Korea, China, and Hong Kong (Tier 1 + Tier 2 each), topping up
  missing depth with authentic local names so every club has 22 balanced players.

Zero external dependencies (Python 3 stdlib only).
"""

from __future__ import annotations

import concurrent.futures
import hashlib
import json
import os
import random
import re
import ssl
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parent.parent
IDN_DB = ROOT_DIR / "public" / "data" / "database.json"
PACKS_DIR = ROOT_DIR / "public" / "data" / "packs"
LOGOS_DIR = ROOT_DIR / "public" / "logos"
USER_AGENT = "PitchBossAFCPackBuilder/1.0 (https://github.com/pitchboss; local-dev)"
SSL_CTX = ssl.create_default_context()

POSITIONS = ["GK", "LB", "RB", "CB", "CDM", "CM", "CAM", "LM", "RM", "LW", "RW", "CF", "ST"]
SECONDARY_POOLS: dict[str, list[str]] = {
    "GK": [],
    "CB": ["CDM", "LB", "RB"],
    "LB": ["LM", "CB", "RB", "LW"],
    "RB": ["RM", "CB", "LB", "RW"],
    "CDM": ["CM", "CB", "LB", "RB"],
    "CM": ["CDM", "CAM", "LM", "RM"],
    "CAM": ["CM", "CF", "LW", "RW"],
    "LM": ["LW", "LB", "CM", "RM"],
    "RM": ["RW", "RB", "CM", "LM"],
    "LW": ["RW", "LM", "CF", "ST"],
    "RW": ["LW", "RM", "CF", "ST"],
    "CF": ["ST", "CAM", "LW", "RW"],
    "ST": ["CF", "LW", "RW"],
}
TARGET_SQUAD_POSITIONS = [
    "GK", "GK",
    "CB", "CB", "CB", "CB", "LB", "LB", "RB", "RB",
    "CDM", "CDM", "CM", "CM", "CAM", "LM", "RM",
    "LW", "RW", "CF", "ST", "ST",
]
FORMATION_SLOTS_433 = [
    ("GK", "GK"),
    ("LB", "LB"), ("CB1", "CB"), ("CB2", "CB"), ("RB", "RB"),
    ("CDM", "CDM"), ("CM1", "CM"), ("CM2", "CM"),
    ("LW", "LW"), ("ST", "ST"), ("RW", "RW"),
]

# Authentic local name pools per country
LOCAL_NAMES: dict[str, tuple[list[str], list[str]]] = {
    "THA": (
        ["Chanathip", "Supachok", "Supachai", "Teerasil", "Theerathon", "Sarach", "Peeradon", "Pansa", "Nicholas", "Ekanit", "Suphanat", "Patrik", "Worachit", "Sasalak", "Kritsada", "Chalermsak", "Adisak", "Bordin", "Jaroensak", "Thanawat"],
        ["Songkrasin", "Sarachat", "Chaided", "Dangda", "Bunmathan", "Yooyen", "Chamratsamee", "Hemviboon", "Kaman", "Panya", "Mueanta", "Gustavsson", "Kanitsribampen", "Haiprakhon", "Nontasila", "Aukkee", "Kraisorn", "Phala", "Wonggorn", "Suengchitthawon"],
    ),
    "MAS": (
        ["Arif", "Faisal", "Safawi", "Akhyar", "Syafiq", "Brendan", "Matthew", "La'Vere", "Shahrul", "Dominic", "Stuart", "Azam", "Mukhairi", "Paulo", "Darren", "Syihan", "Kalamullah", "Junior", "Daniel", "Afiq"],
        ["Aiman", "Halim", "Rasid", "Rashid", "Ahmad", "Gan", "Davies", "Corbin-Ong", "Saad", "Tan", "Wilkin", "Azmi", "Ajmal", "Josue", "Lok", "Hazmi", "Al-Hafiz", "Eldstal", "Ting", "Fazail"],
    ),
    "VIE": (
        ["Nguyen", "Tran", "Le", "Pham", "Hoang", "Do", "Bui", "Vu", "Dang", "Phan", "Vo", "Truong", "Ngo", "Duong", "Luong", "Quang", "Tien", "Van", "Dinh", "Thanh"],
        ["Quang Hai", "Tien Linh", "Hoang Duc", "Hung Dung", "Ngoc Hai", "Duy Manh", "Van Hau", "Tuan Hai", "Van Toan", "Xuan Son", "Van Lam", "Filip", "Thanh Chung", "Viet Anh", "Thai Son", "Minh Vuong", "Van Khang", "Dinh Bac", "Tan Tai", "Xuan Manh"],
    ),
    "SGP": (
        ["Ikhsan", "Ilhan", "Irfan", "Hariss", "Shahdan", "Song", "Faris", "Shawal", "Hassan", "Izwan", "Safuwan", "Lionel", "Ryhan", "Glenn", "Hami", "Shah", "Zulqarnaen", "Amirul", "Jacob", "Adam"],
        ["Fandi", "Fandi", "Fandi", "Harun", "Sulaiman", "Ui-young", "Ramli", "Anuar", "Sunny", "Mahbud", "Baharudin", "Tan", "Stewart", "Kweh", "Syahin", "Shahiran", "Suzliman", "Adli", "Mahler", "Swandi"],
    ),
    "JPN": (
        ["Yuya", "Yoshinori", "Takashi", "Hiroki", "Shogo", "Kento", "Ryo", "Taisei", "Keita", "Yuta", "Shota", "Koki", "Ryota", "Daiki", "Kazuki", "Masato", "Yuki", "Sota", "Ren", "Haruto"],
        ["Osako", "Muto", "Usami", "Sakai", "Taniguchi", "Hashimoto", "Miyaichi", "Miyashiro", "Endo", "Nakayama", "Fujio", "Ogawa", "Oshima", "Hashioka", "Nagasawa", "Morishige", "Soma", "Kawasaki", "Komatsu", "Tanaka"],
    ),
    "KOR": (
        ["Kim", "Lee", "Park", "Choi", "Jung", "Kang", "Cho", "Yoon", "Jang", "Lim", "Han", "Oh", "Seo", "Shin", "Kwon", "Hwang", "Ahn", "Song", "Yoo", "Hong"],
        ["Min-jae", "Dong-gyeong", "Jin-seob", "Young-gwon", "Seung-hyun", "Hyun-woo", "Jae-sung", "In-beom", "Sang-ho", "Ju-min", "Seon-min", "Tae-hwan", "Seung-won", "Jin-su", "Chang-hoon", "Ki-hun", "Young-wook", "Min-kyu", "Hyeon-gyu", "Ji-sung"],
    ),
    "CHN": (
        ["Wu", "Zhang", "Wang", "Li", "Liu", "Chen", "Yang", "Huang", "Zhao", "Zhou", "Xu", "Sun", "Ma", "Zhu", "Hu", "Guo", "Lin", "He", "Gao", "Wei"],
        ["Lei", "Yuning", "Shihao", "Dalei", "Yanling", "Browning", "Zexiang", "Shenchao", "Linpeng", "Xi", "Hao", "Tianyi", "Liangming", "Pengfei", "Yuanyi", "Haoyang", "Zhen", "Yang", "Abduweli", "Behram"],
    ),
    "HKG": (
        ["Chan", "Wong", "Lee", "Cheung", "Lau", "Leung", "Ng", "Ho", "Lam", "Yip", "Tse", "Law", "Yue", "Sun", "Poon", "Tan", "Everton", "Juninho", "Matt", "Fernando"],
        ["Siu Kwan", "Wai", "Ngai Hoi", "Hei Yin", "Ka Kiu", "Nok Hang", "Tsz Chun", "Chun Ming", "Lok Kan", "Hung Fai", "Ka Wing", "Tsz Chun", "Tze Nam", "Ming Him", "Pui Hin", "Chun Lok", "Camargo", "Junior", "Orr", "Pedreira"],
    ),
    "SAU": (
        ["Salem", "Salman", "Firas", "Saleh", "Mohammed", "Nasser", "Hassan", "Ali", "Saud", "Yasser", "Abdullah", "Sultan", "Abdulelah", "Sami", "Ayman", "Nawaf", "Faisal", "Khalid", "Turki", "Abdulrahman"],
        ["Al-Dawsari", "Al-Faraj", "Al-Buraikan", "Al-Shehri", "Kanno", "Al-Dawsari", "Al-Tambakti", "Al-Bulaihi", "Abdulhamid", "Al-Shahrani", "Al-Khaibari", "Al-Ghannam", "Al-Malki", "Al-Najei", "Yahya", "Al-Aqidi", "Al-Ghamdi", "Al-Juwayr", "Al-Ammar", "Ghareeb"],
    ),
    "UAE": (
        ["Ali", "Fábio", "Caio", "Yahya", "Harib", "Khalifa", "Khaled", "Abdalla", "Majed", "Tahnoon", "Sultan", "Kouame", "Marcus", "Suhail", "Zayed", "Mohamed", "Bader", "Rashed", "Hamdan", "Ismail"],
        ["Mabkhout", "Lima", "Canedo", "Al-Ghassani", "Abdalla", "Al-Hammadi", "Eisa", "Ramadan", "Hassan", "Al-Zaabi", "Adil", "Autonne", "Meloni", "Al-Noubi", "Al-Ameri", "Al-Attas", "Nasser", "Al-Suwaidi", "Al-Kamali", "Matar"],
    ),
    "QAT": (
        ["Akram", "Almoez", "Hassan", "Abdulaziz", "Boualem", "Pedro", "Tarek", "Karim", "Mohammed", "Meshaal", "Saad", "Homam", "Jassem", "Ahmed", "Ismaeel", "Yusuf", "Mostafa", "Bassam", "Lucas", "Assim"],
        ["Afif", "Ali", "Al-Haydos", "Hatem", "Khoukhi", "Miguel", "Salman", "Boudiaf", "Waad", "Barsham", "Al-Sheeb", "Ahmed", "Gaber", "Fathi", "Mohammad", "Abdurisag", "Meshaal", "Al-Rawi", "Mendes", "Madibo"],
    ),
    "IRN": (
        ["Mehdi", "Sardar", "Alireza", "Saman", "Saeid", "Milad", "Shoja", "Hossein", "Ramin", "Omid", "Vahid", "Morteza", "Rouzbeh", "Mohammad", "Ali", "Shahriyar", "Reza", "Aref", "Payam", "Amir"],
        ["Taremi", "Azmoun", "Jahanbakhsh", "Ghoddos", "Ezatolahi", "Mohammadi", "Khalilzadeh", "Kanaani", "Rezaeian", "Noorafkan", "Amiri", "Pouraliganji", "Cheshmi", "Mohebi", "Gholizadeh", "Moghanlou", "Asadi", "Gholami", "Niazmand", "Abedzadeh"],
    ),
    "IND": (
        ["Sunil", "Lallianzuala", "Manvir", "Liston", "Sahal", "Anirudh", "Brandon", "Suresh", "Jeakson", "Apuia", "Sandesh", "Subhasish", "Rahul", "Gurpreet", "Amrinder", "Vishal", "Vikram", "Nikhil", "Nandhakumar", "Akash"],
        ["Chhetri", "Chhangte", "Singh", "Colaco", "Abdul Samad", "Thapa", "Fernandes", "Wangjam", "Singh", "Ralte", "Jhingan", "Bose", "Bheke", "Singh Sandhu", "Singh", "Kaith", "Partap Singh", "Poojary", "Sekar", "Mishra"],
    ),
}

FOREIGN_POOL = [
    ("Lucas", "Silva", "BRA"), ("Matheus", "Souza", "BRA"), ("Guilherme", "Bissoli", "BRA"),
    ("Rafael", "Costa", "BRA"), ("Diego", "Mendoza", "ARG"), ("Juan", "Muñiz", "ESP"),
    ("Luka", "Kovačević", "CRO"), ("Marko", "Šimić", "CRO"), ("Moussa", "Diallo", "SEN"),
    ("Kofi", "Mensah", "GHA"), ("Kenji", "Sato", "JPN"), ("Jae-Won", "Kim", "KOR"),
    ("Mitchell", "Duke", "AUS"), ("Brandon", "Borrello", "AUS"), ("Jordi", "Amat", "ESP"),
]

# ---------------------------------------------------------------------------
# Country & League Definitions (Tier 1 + Tier 2 for 8 New AFC Countries)
# ---------------------------------------------------------------------------

def mk_club(cid: str, name: str, code: str, city: str, stadium: str, cap: int, p: str, s: str, rep: int, tier_score: int, wiki: str = "") -> dict[str, Any]:
    return {
        "id": cid, "name": name, "shortCode": code, "city": city, "stadium": stadium,
        "capacity": cap, "primary": p, "secondary": s, "rep": rep, "tierScore": tier_score, "wiki": wiki,
    }

COUNTRY_SPECS: list[dict[str, Any]] = [
    {
        "code": "tha", "fifa": "THA", "name": "Thailand",
        "t1": {"id": "tha-liga-1", "name": "Thai League 1", "promo": 0, "releg": 3},
        "t2": {"id": "tha-liga-2", "name": "Thai League 2", "promo": 3, "releg": 3},
        "t1Clubs": [
            mk_club("buriram", "Buriram United", "BRU", "Buriram", "Chang Arena", 32600, "#002366", "#FFFFFF", 86, 77, "Buriram United F.C."),
            mk_club("bangkok-utd", "Bangkok United", "BUFC", "Pathum Thani", "Thammasat Stadium", 25000, "#C8102E", "#111111", 82, 75, "True Bangkok United F.C."),
            mk_club("bg-pathum", "BG Pathum United", "BGP", "Pathum Thani", "BG Stadium", 15114, "#0055A4", "#FFFFFF", 81, 74, "BG Pathum United F.C."),
            mk_club("port-fc", "Port FC", "PORT", "Bangkok", "PAT Stadium", 8000, "#F26522", "#0033A0", 80, 74, "Port F.C."),
            mk_club("muangthong", "Muangthong United", "MTU", "Nonthaburi", "Thunderdome Stadium", 15000, "#C8102E", "#111111", 79, 73, "Muangthong United F.C."),
            mk_club("ratchaburi", "Ratchaburi FC", "RBM", "Ratchaburi", "Dragon Solar Park", 10000, "#F26522", "#FFFFFF", 75, 71, "Ratchaburi F.C."),
            mk_club("chiangrai", "Chiangrai United", "CRU", "Chiang Rai", "Singha Chiangrai Stadium", 13000, "#F26522", "#111111", 74, 70, "Chiangrai United F.C."),
            mk_club("lamphun", "Lamphun Warriors", "LPW", "Lamphun", "Mae Kuang Stadium", 5000, "#111111", "#D4AF37", 71, 69, "Lamphun Warriors F.C."),
            mk_club("prachuap", "PT Prachuap", "PTP", "Prachuap", "Sam Ao Stadium", 5000, "#F26522", "#111111", 71, 69, "PT Prachuap F.C."),
            mk_club("uthai-thani", "Uthai Thani FC", "UTFC", "Uthai Thani", "Uthai Thani Stadium", 4477, "#111111", "#D4AF37", 70, 68, "Uthai Thani F.C."),
            mk_club("nakhon-ratchasima", "Nakhon Ratchasima", "NRM", "Korat", "80th Birthday Stadium", 25000, "#F26522", "#111111", 71, 68, "Nakhon Ratchasima F.C."),
            mk_club("sukho", "Sukhothai FC", "SKT", "Sukhothai", "Thalay Luang Stadium", 8000, "#F26522", "#FFFFFF", 69, 67, "Sukhothai F.C."),
            mk_club("rayong", "Rayong FC", "RYG", "Rayong", "Rayong Provincial Stadium", 7500, "#0055A4", "#FFFFFF", 67, 66, "Rayong F.C."),
            mk_club("nongbua", "Nongbua Pitchaya", "NBP", "Nong Bua Lamphu", "Pitchaya Stadium", 6000, "#E91E63", "#FFFFFF", 67, 66, "Nongbua Pitchaya F.C."),
            mk_club("khonkaen", "Khon Kaen United", "KKU", "Khon Kaen", "Khon Kaen Stadium", 7000, "#C8102E", "#111111", 67, 66, "Khon Kaen United F.C."),
            mk_club("nakhon-pathom", "Nakhon Pathom United", "NPU", "Nakhon Pathom", "Nakhon Pathom Stadium", 6000, "#0038A8", "#FFFFFF", 66, 65, "Nakhon Pathom United F.C."),
        ],
        "t2Clubs": [
            mk_club("chonburi", "Chonburi FC", "CBR", "Chonburi", "Chonburi Daikin Stadium", 8680, "#0072CE", "#FFFFFF", 72, 66, "Chonburi F.C."),
            mk_club("police-tero", "Police Tero", "PTFC", "Bangkok", "Boonyachinda Stadium", 3550, "#C8102E", "#FFFFFF", 68, 64),
            mk_club("trat", "Trat FC", "TRT", "Trat", "Trat Provincial Stadium", 5000, "#C8102E", "#FFFFFF", 65, 63),
            mk_club("phrae", "Phrae United", "PRU", "Phrae", "Huai Ma Stadium", 4500, "#00843D", "#FFFFFF", 64, 63),
            mk_club("ayutthaya", "Ayutthaya United", "AYU", "Ayutthaya", "Ayutthaya Stadium", 6000, "#F26522", "#FFFFFF", 64, 62),
            mk_club("kanchanaburi", "Kanchanaburi Power", "KBP", "Kanchanaburi", "Kleeb Bua Stadium", 13000, "#0055A4", "#F4C430", 63, 62),
            mk_club("chiangmai-utd", "Chiangmai United", "CMU", "Chiang Mai", "700th Anniversary Stadium", 25000, "#FFFFFF", "#C8102E", 64, 62),
            mk_club("lampang", "Lampang FC", "LMP", "Lampang", "Lampang Stadium", 5500, "#00843D", "#FFFFFF", 63, 61),
            mk_club("sisaket", "Sisaket United", "SSK", "Sisaket", "Sri Nakhon Lamduan", 10000, "#C8102E", "#111111", 62, 61),
            mk_club("mahasarakham", "Mahasarakham SBT", "MSK", "Maha Sarakham", "Mahasarakham Stadium", 4000, "#F4C430", "#111111", 61, 61),
            mk_club("bangkok-fc", "Bangkok FC", "BKK", "Bangkok", "72nd Anniversary Stadium", 8000, "#F26522", "#111111", 62, 60),
            mk_club("kasetsart", "Kasetsart FC", "KST", "Bangkok", "Insee Chantarasatit", 4000, "#006B3F", "#FFFFFF", 61, 60),
            mk_club("chainat", "Chainat Hornbill", "CNH", "Chai Nat", "Khao Plong Stadium", 8625, "#E91E63", "#111111", 62, 60),
            mk_club("suphanburi", "Suphanburi FC", "SPB", "Suphan Buri", "Suphan Buri Stadium", 15279, "#0055A4", "#FFFFFF", 63, 60),
        ],
    },
    {
        "code": "mas", "fifa": "MAS", "name": "Malaysia",
        "t1": {"id": "mas-liga-1", "name": "Malaysia Super League", "promo": 0, "releg": 2},
        "t2": {"id": "mas-liga-2", "name": "Malaysia A1 Semi-Pro League", "promo": 2, "releg": 2},
        "t1Clubs": [
            mk_club("jdt", "Johor Darul Ta'zim", "JDT", "Johor Bahru", "Sultan Ibrahim Stadium", 40000, "#0038A8", "#C8102E", 88, 79, "Johor Darul Ta'zim F.C."),
            mk_club("selangor", "Selangor FC", "SEL", "Petaling Jaya", "MBPJ Stadium", 25000, "#C8102E", "#F4C430", 81, 74, "Selangor F.C."),
            mk_club("terengganu", "Terengganu FC", "TFC", "Kuala Terengganu", "Sultan Mizan Zainal Abidin", 50000, "#111111", "#FFFFFF", 78, 72, "Terengganu F.C."),
            mk_club("sabah", "Sabah FC", "SBH", "Kota Kinabalu", "Likas Stadium", 35000, "#C8102E", "#FFFFFF", 77, 72, "Sabah F.C."),
            mk_club("kl-city", "Kuala Lumpur City", "KLC", "Kuala Lumpur", "Kuala Lumpur Stadium", 18000, "#C8102E", "#FFFFFF", 76, 71, "Kuala Lumpur City F.C."),
            mk_club("kuching-city", "Kuching City FC", "KCH", "Kuching", "Sarawak State Stadium", 26000, "#00843D", "#FFFFFF", 73, 70, "Kuching City F.C."),
            mk_club("kedah", "Kedah Darul Aman", "KDA", "Alor Setar", "Darul Aman Stadium", 32387, "#00843D", "#F4C430", 75, 69, "Kedah Darul Aman F.C."),
            mk_club("perak", "Perak FC", "PRK", "Ipoh", "Perak Stadium", 42500, "#F4C430", "#111111", 73, 69, "Perak F.C."),
            mk_club("sri-pahang", "Sri Pahang FC", "SPH", "Kuantan", "Darul Makmur Stadium", 40000, "#F4C430", "#0055A4", 74, 69, "Sri Pahang F.C."),
            mk_club("penang", "Penang FC", "PNG", "George Town", "City Stadium", 20000, "#0055A4", "#F4C430", 71, 67, "Penang F.C."),
            mk_club("negeri-sembilan", "Negeri Sembilan", "NSFC", "Seremban", "Tuanku Abdul Rahman", 45000, "#F4C430", "#C8102E", 70, 67, "Negeri Sembilan F.C."),
            mk_club("pdrm", "PDRM FC", "PDRM", "Selayang", "Selayang Stadium", 16000, "#002366", "#FFFFFF", 69, 67, "PDRM F.C."),
            mk_club("kelantan-dn", "Kelantan Darul Naim", "KDN", "Kota Bharu", "Sultan Muhammad IV", 22000, "#00843D", "#FFFFFF", 66, 65, "Kelantan Darul Naim F.C."),
            mk_club("melaka-fc", "Melaka FC", "MLK", "Malacca", "Hang Jebat Stadium", 40000, "#00843D", "#FFFFFF", 67, 65),
        ],
        "t2Clubs": [
            mk_club("imigresen", "Imigresen FC", "IMG", "Putrajaya", "UKM Bangi Stadium", 5000, "#0038A8", "#FFFFFF", 64, 63),
            mk_club("bunga-raya", "Bunga Raya Damansara", "BRD", "Seremban", "UiTM Stadium", 10000, "#C8102E", "#F4C430", 62, 62),
            mk_club("kl-rovers", "Kuala Lumpur Rovers", "KLR", "Kuala Lumpur", "Cheras Stadium", 18000, "#C8102E", "#FFFFFF", 63, 62),
            mk_club("pib-shah-alam", "PIB Shah Alam", "PIB", "Shah Alam", "USIM Mini Stadium", 5000, "#00843D", "#FFFFFF", 61, 61),
            mk_club("bukit-tambun", "Bukit Tambun FC", "BTB", "Penang", "Batu Kawan Stadium", 40000, "#0055A4", "#FFFFFF", 60, 60),
            mk_club("manjung-city", "Manjung City FC", "MJC", "Manjung", "Manjung Stadium", 15000, "#F4C430", "#111111", 60, 60),
            mk_club("harini-ft", "Harini FT", "HRN", "Kuala Selangor", "Kuala Selangor Stadium", 8000, "#00843D", "#F4C430", 60, 60),
            mk_club("gombak-fc", "Gombak FC", "GMB", "Selayang", "Selayang Stadium", 16000, "#C8102E", "#111111", 59, 59),
            mk_club("putrajaya-ath", "Putrajaya Athletic", "PJA", "Putrajaya", "Putrajaya Stadium", 10000, "#0038A8", "#F4C430", 59, 59),
            mk_club("machan-fc", "Machan FC", "MCH", "Sibu", "Sarawak Stadium", 26000, "#C8102E", "#FFFFFF", 58, 58),
            mk_club("armed-forces", "Armed Forces FC", "ATM", "Kuala Lumpur", "Mindef Stadium", 5000, "#006B3F", "#111111", 61, 60),
            mk_club("uitm-utd", "UiTM United", "UITM", "Shah Alam", "UiTM Stadium", 10000, "#5E2A84", "#FFFFFF", 60, 59),
        ],
    },
    {
        "code": "vie", "fifa": "VIE", "name": "Vietnam",
        "t1": {"id": "vie-liga-1", "name": "V.League 1", "promo": 0, "releg": 2},
        "t2": {"id": "vie-liga-2", "name": "V.League 2", "promo": 2, "releg": 2},
        "t1Clubs": [
            mk_club("nam-dinh", "Thep Xanh Nam Dinh", "NDFC", "Nam Dinh", "Thien Truong Stadium", 30000, "#FFFFFF", "#F4C430", 80, 73, "Thep Xanh Nam Dinh F.C."),
            mk_club("cahn", "Cong An Ha Noi", "CAHN", "Hanoi", "Hang Day Stadium", 22500, "#C8102E", "#F4C430", 81, 73, "Cong An Ha Noi F.C."),
            mk_club("hanoi-fc", "Hanoi FC", "HNFC", "Hanoi", "Hang Day Stadium", 22500, "#5E2A84", "#F4C430", 82, 73, "Hanoi FC"),
            mk_club("viettel", "The Cong-Viettel", "TCVT", "Hanoi", "My Dinh Stadium", 40192, "#C8102E", "#FFFFFF", 79, 72, "The Cong-Viettel F.C."),
            mk_club("thanh-hoa", "Dong A Thanh Hoa", "THFC", "Thanh Hoa", "Thanh Hoa Stadium", 14000, "#F4C430", "#0055A4", 76, 71, "Dong A Thanh Hoa F.C."),
            mk_club("binh-duong", "Becamex Binh Duong", "BBD", "Thu Dau Mot", "Go Dau Stadium", 18250, "#0055A4", "#FFFFFF", 76, 71, "Becamex Binh Duong F.C."),
            mk_club("hai-phong", "Hai Phong FC", "HPFC", "Hai Phong", "Lach Tray Stadium", 30000, "#C8102E", "#FFFFFF", 74, 70, "Hai Phong F.C."),
            mk_club("ho-chi-minh", "Ho Chi Minh City FC", "HCMC", "Ho Chi Minh City", "Thong Nhat Stadium", 15000, "#C8102E", "#FFFFFF", 74, 69, "Ho Chi Minh City F.C."),
            mk_club("hagl", "Hoang Anh Gia Lai", "HAGL", "Pleiku", "Pleiku Arena", 12000, "#FFFFFF", "#00843D", 75, 69, "Hoang Anh Gia Lai F.C."),
            mk_club("ha-tinh", "Hong Linh Ha Tinh", "HLHT", "Ha Tinh", "Ha Tinh Stadium", 20000, "#C8102E", "#FFFFFF", 71, 68, "Hong Linh Ha Tinh F.C."),
            mk_club("binh-dinh", "Quy Nhon Binh Dinh", "QNBD", "Quy Nhon", "Quy Nhon Stadium", 20000, "#F26522", "#FFFFFF", 72, 68, "Quy Nhon Binh Dinh F.C."),
            mk_club("slna", "Song Lam Nghe An", "SLNA", "Vinh", "Vinh Stadium", 18000, "#F4C430", "#111111", 72, 67, "Song Lam Nghe An F.C."),
            mk_club("quang-nam", "Quang Nam FC", "QNFC", "Tam Ky", "Tam Ky Stadium", 15000, "#F4C430", "#00843D", 69, 67, "Quang Nam F.C."),
            mk_club("da-nang", "SHB Da Nang", "SHB", "Da Nang", "Hoa Xuan Stadium", 20500, "#F26522", "#FFFFFF", 71, 67, "SHB Da Nang F.C."),
        ],
        "t2Clubs": [
            mk_club("ninh-binh", "Phu Dong Ninh Binh", "PDNB", "Ninh Binh", "Ninh Binh Stadium", 22000, "#0038A8", "#F4C430", 67, 65),
            mk_club("binh-phuoc", "Truong Tuoi Binh Phuoc", "TTBP", "Dong Xoai", "Binh Phuoc Stadium", 10000, "#0055A4", "#FFFFFF", 66, 64),
            mk_club("pvf-cand", "PVF-CAND", "PVF", "Hung Yen", "PVF Stadium", 4500, "#C8102E", "#FFFFFF", 65, 64),
            mk_club("khanh-hoa", "Khanh Hoa FC", "KHFC", "Nha Trang", "19 August Stadium", 18000, "#0055A4", "#FFFFFF", 64, 62),
            mk_club("ba-ria", "Ba Ria-Vung Tau", "BRVT", "Ba Ria", "Ba Ria Stadium", 10000, "#F26522", "#111111", 62, 61),
            mk_club("long-an", "Long An FC", "LAFC", "Tan An", "Long An Stadium", 20000, "#C8102E", "#FFFFFF", 63, 61),
            mk_club("dong-thap", "Dong Thap FC", "DTFC", "Cao Lanh", "Cao Lanh Stadium", 23000, "#F4C430", "#0055A4", 62, 61),
            mk_club("hue-fc", "Hue FC", "HUE", "Hue", "Tu Do Stadium", 20000, "#5E2A84", "#FFFFFF", 61, 60),
            mk_club("hoa-binh", "Hoa Binh FC", "HBFC", "Hoa Binh", "Hoa Binh Stadium", 5000, "#00843D", "#FFFFFF", 60, 60),
            mk_club("dong-nai", "Dong Nai FC", "DNFC", "Bien Hoa", "Dong Nai Stadium", 30000, "#C8102E", "#F4C430", 61, 60),
        ],
    },
    {
        "code": "sgp", "fifa": "SGP", "name": "Singapura",
        "t1": {"id": "sgp-liga-1", "name": "Singapore Premier League", "promo": 0, "releg": 2},
        "t2": {"id": "sgp-liga-2", "name": "Singapore Football League", "promo": 2, "releg": 0},
        "t1Clubs": [
            mk_club("lion-city", "Lion City Sailors", "LCS", "Singapore", "Bishan Stadium", 6254, "#0038A8", "#FFFFFF", 78, 72, "Lion City Sailors F.C."),
            mk_club("tampines", "BG Tampines Rovers", "TRFC", "Singapore", "Our Tampines Hub", 5000, "#F4C430", "#111111", 75, 70, "Tampines Rovers F.C."),
            mk_club("geylang", "Geylang International", "GIFC", "Singapore", "Our Tampines Hub", 5000, "#00843D", "#FFFFFF", 72, 69, "Geylang International F.C."),
            mk_club("albirex-sg", "Albirex Niigata (S)", "ALB", "Singapore", "Jurong East Stadium", 2700, "#F26522", "#0038A8", 74, 69, "Albirex Niigata Singapore F.C."),
            mk_club("balestier", "Balestier Khalsa", "BKFC", "Singapore", "Bishan Stadium", 6254, "#C8102E", "#FFFFFF", 69, 67, "Balestier Khalsa F.C."),
            mk_club("hougang", "Hougang United", "HGFC", "Singapore", "Jalan Besar Stadium", 6000, "#F26522", "#111111", 69, 67, "Hougang United F.C."),
            mk_club("dpmm", "Brunei DPMM FC", "DPMM", "Bandar Seri Begawan", "Hassanal Bolkiah Stadium", 28000, "#C8102E", "#111111", 70, 67, "DPMM FC"),
            mk_club("tanjong-pagar", "Tanjong Pagar United", "TPU", "Singapore", "Jurong East Stadium", 2700, "#C8102E", "#FFFFFF", 66, 65, "Tanjong Pagar United F.C."),
            mk_club("young-lions", "Young Lions", "YLFC", "Singapore", "Jalan Besar Stadium", 6000, "#C8102E", "#FFFFFF", 65, 64, "Young Lions FC"),
            mk_club("warriors-sg", "Singapore Armed Forces", "SAFC", "Singapore", "Choa Chu Kang Stadium", 4268, "#0038A8", "#FFFFFF", 66, 64),
        ],
        "t2Clubs": [
            mk_club("singapore-khalsa", "Singapore Khalsa Assoc.", "SKA", "Singapore", "Jalan Besar Stadium", 6000, "#F26522", "#FFFFFF", 59, 60),
            mk_club("katong-fc", "Katong FC", "KTG", "Singapore", "Toa Payoh Stadium", 3800, "#0055A4", "#FFFFFF", 58, 59),
            mk_club("tiong-bahru", "Tiong Bahru FC", "TBF", "Singapore", "Queenstown Stadium", 3800, "#C8102E", "#FFFFFF", 58, 59),
            mk_club("yishun-sentek", "Yishun Sentek Mariners", "YSM", "Singapore", "Yishun Stadium", 3400, "#00843D", "#FFFFFF", 59, 59),
            mk_club("project-vaults", "Project Vaults Oxley", "PVO", "Singapore", "Clementi Stadium", 4000, "#111111", "#F4C430", 57, 58),
            mk_club("jungfrau-punggol", "Jungfrau Punggol FC", "JPF", "Singapore", "Hougang Stadium", 3800, "#0038A8", "#FFFFFF", 57, 58),
            mk_club("south-avenue", "South Avenue SC", "SAC", "Singapore", "Woodlands Stadium", 4300, "#C8102E", "#111111", 56, 58),
            mk_club("police-sa", "Police SA", "PSA", "Singapore", "Jalan Besar Stadium", 6000, "#002366", "#FFFFFF", 57, 58),
        ],
    },
    {
        "code": "jpn", "fifa": "JPN", "name": "Jepang",
        "t1": {"id": "jpn-liga-1", "name": "J1 League", "promo": 0, "releg": 3},
        "t2": {"id": "jpn-liga-2", "name": "J2 League", "promo": 3, "releg": 3},
        "t1Clubs": [
            mk_club("vissel-kobe", "Vissel Kobe", "VIS", "Kobe", "Noevir Stadium Kobe", 30132, "#8B0029", "#FFFFFF", 90, 81, "Vissel Kobe"),
            mk_club("sanfrecce", "Sanfrecce Hiroshima", "SFR", "Hiroshima", "Edion Peace Wing", 28520, "#5E2A84", "#FFFFFF", 88, 80, "Sanfrecce Hiroshima"),
            mk_club("kawasaki", "Kawasaki Frontale", "KAW", "Kawasaki", "Uvance Todoroki Stadium", 26232, "#0099D8", "#111111", 89, 80, "Kawasaki Frontale"),
            mk_club("yokohama-fm", "Yokohama F. Marinos", "YFM", "Yokohama", "Nissan Stadium", 72327, "#0038A8", "#C8102E", 89, 80, "Yokohama F. Marinos"),
            mk_club("urawa", "Urawa Red Diamonds", "URW", "Saitama", "Saitama Stadium 2002", 63700, "#C8102E", "#111111", 88, 79, "Urawa Red Diamonds"),
            mk_club("kashima", "Kashima Antlers", "KAS", "Kashima", "Kashima Soccer Stadium", 40728, "#8B0029", "#002366", 88, 79, "Kashima Antlers"),
            mk_club("gamba-osaka", "Gamba Osaka", "GAM", "Suita", "Panasonic Stadium Suita", 39694, "#0038A8", "#111111", 86, 78, "Gamba Osaka"),
            mk_club("machida", "Machida Zelvia", "MZD", "Machida", "Machida Gion Stadium", 15489, "#0055A4", "#FFFFFF", 83, 78, "FC Machida Zelvia"),
            mk_club("cerezo-osaka", "Cerezo Osaka", "CRZ", "Osaka", "Yodoko Sakura Stadium", 24481, "#E91E63", "#002366", 85, 78, "Cerezo Osaka"),
            mk_club("fc-tokyo", "FC Tokyo", "FCT", "Tokyo", "Ajinomoto Stadium", 49970, "#0038A8", "#C8102E", 85, 77, "FC Tokyo"),
            mk_club("nagoya", "Nagoya Grampus", "NAG", "Nagoya", "Toyota Stadium", 43739, "#C8102E", "#F4C430", 84, 77, "Nagoya Grampus"),
            mk_club("tokyo-verdy", "Tokyo Verdy", "TVD", "Tokyo", "Ajinomoto Stadium", 49970, "#00843D", "#FFFFFF", 81, 76, "Tokyo Verdy"),
            mk_club("avispa", "Avispa Fukuoka", "AVI", "Fukuoka", "Best Denki Stadium", 21562, "#002366", "#FFFFFF", 80, 75, "Avispa Fukuoka"),
            mk_club("kyoto-sanga", "Kyoto Sanga", "KYO", "Kyoto", "Sanga Stadium", 21600, "#5E2A84", "#FFFFFF", 79, 75, "Kyoto Sanga F.C."),
            mk_club("shonan", "Shonan Bellmare", "SHO", "Hiratsuka", "Lemon Gas Stadium", 15380, "#65A30D", "#0055A4", 78, 74, "Shonan Bellmare"),
            mk_club("kashiwa", "Kashiwa Reysol", "KRS", "Kashiwa", "Sankyo Frontier Kashiwa", 15109, "#F4C430", "#111111", 80, 75, "Kashiwa Reysol"),
            mk_club("albirex-jp", "Albirex Niigata", "ANI", "Niigata", "Denka Big Swan", 42300, "#F26522", "#0038A8", 79, 74, "Albirex Niigata"),
            mk_club("shimizu", "Shimizu S-Pulse", "SSP", "Shizuoka", "IAI Stadium Nihondaira", 20339, "#F26522", "#FFFFFF", 80, 75, "Shimizu S-Pulse"),
            mk_club("yokohama-fc", "Yokohama FC", "YFC", "Yokohama", "Mitsuzawa Stadium", 15454, "#3895D3", "#FFFFFF", 77, 73, "Yokohama FC"),
            mk_club("fagiano", "Fagiano Okayama", "FAG", "Okayama", "City Light Stadium", 15479, "#8B0029", "#002366", 76, 73, "Fagiano Okayama"),
        ],
        "t2Clubs": [
            mk_club("jubilo", "Júbilo Iwata", "JUB", "Iwata", "Yamaha Stadium", 15165, "#3895D3", "#FFFFFF", 77, 73),
            mk_club("consadole", "Hokkaido Consadole", "CON", "Sapporo", "Sapporo Dome", 41484, "#C8102E", "#111111", 76, 72),
            mk_club("sagan-tosu", "Sagan Tosu", "SAG", "Tosu", "Ekimae Real Estate Stadium", 24130, "#3895D3", "#E91E63", 75, 72),
            mk_club("v-varen", "V-Varen Nagasaki", "VVN", "Nagasaki", "Peace Stadium", 20000, "#0055A4", "#F26522", 75, 72),
            mk_club("vegalta", "Vegalta Sendai", "VEG", "Sendai", "Yurtec Stadium Sendai", 19694, "#F4C430", "#0038A8", 74, 71),
            mk_club("jef-united", "JEF United Chiba", "JEF", "Chiba", "Fukuda Denshi Arena", 19781, "#F4C430", "#00843D", 74, 71),
            mk_club("montedio", "Montedio Yamagata", "MON", "Yamagata", "ND Soft Stadium", 20315, "#0038A8", "#FFFFFF", 73, 71),
            mk_club("tokushima", "Tokushima Vortis", "TOK", "Tokushima", "Pocarisweat Stadium", 17924, "#0038A8", "#00843D", 72, 70),
            mk_club("ventforet", "Ventforet Kofu", "VFK", "Kofu", "JIT Recycle Ink Stadium", 17000, "#0038A8", "#C8102E", 72, 70),
            mk_club("roasso", "Roasso Kumamoto", "ROA", "Kumamoto", "Egao Kenko Stadium", 32000, "#C8102E", "#111111", 71, 69),
            mk_club("oita-trinita", "Oita Trinita", "OIT", "Oita", "Resonac Dome Oita", 40000, "#0038A8", "#F4C430", 72, 70),
            mk_club("renofa", "Renofa Yamaguchi", "REN", "Yamaguchi", "Ishin Me-Life Stadium", 15115, "#F26522", "#111111", 70, 69),
            mk_club("mito-holly", "Mito HollyHock", "MIT", "Mito", "K's Denki Stadium", 12000, "#0038A8", "#FFFFFF", 70, 69),
            mk_club("omiya", "RB Omiya Ardija", "OMI", "Saitama", "NACK5 Stadium", 15500, "#F26522", "#002366", 73, 71),
            mk_club("blaublitz", "Blaublitz Akita", "BLA", "Akita", "Soyu Stadium", 20125, "#0055A4", "#FFFFFF", 70, 69),
            mk_club("iwaki-fc", "Iwaki FC", "IWK", "Iwaki", "Hawaiians Stadium Iwaki", 5600, "#C8102E", "#111111", 71, 70),
            mk_club("fujieda", "Fujieda MYFC", "FUJ", "Fujieda", "Fujieda Soccer Stadium", 13000, "#5E2A84", "#FFFFFF", 69, 69),
            mk_club("kataller", "Kataller Toyama", "KAT", "Toyama", "Toyama Athletic Stadium", 25251, "#0055A4", "#FFFFFF", 69, 68),
            mk_club("imabari", "FC Imabari", "IMB", "Imabari", "ASICS Satoyama Stadium", 5316, "#0038A8", "#F4C430", 70, 69),
            mk_club("ehime-fc", "Ehime FC", "EHM", "Matsuyama", "Ningineer Stadium", 20000, "#F26522", "#0038A8", 69, 68),
        ],
    },
    {
        "code": "kor", "fifa": "KOR", "name": "Korea Selatan",
        "t1": {"id": "kor-liga-1", "name": "K League 1", "promo": 0, "releg": 2},
        "t2": {"id": "kor-liga-2", "name": "K League 2", "promo": 2, "releg": 0},
        "t1Clubs": [
            mk_club("ulsan-hd", "Ulsan HD", "ULS", "Ulsan", "Ulsan Munsu Stadium", 44102, "#0038A8", "#F4C430", 89, 80, "Ulsan HD FC"),
            mk_club("pohang", "Pohang Steelers", "POH", "Pohang", "Pohang Steel Yard", 17443, "#C8102E", "#111111", 86, 78, "Pohang Steelers"),
            mk_club("jeonbuk", "Jeonbuk Hyundai Motors", "JHM", "Jeonju", "Jeonju World Cup Stadium", 42477, "#00843D", "#FFFFFF", 87, 78, "Jeonbuk Hyundai Motors"),
            mk_club("fc-seoul", "FC Seoul", "SEO", "Seoul", "Seoul World Cup Stadium", 66704, "#C8102E", "#111111", 86, 78, "FC Seoul"),
            mk_club("gangwon", "Gangwon FC", "GWN", "Chuncheon", "Chuncheon Songam Stadium", 20000, "#F26522", "#111111", 83, 77, "Gangwon FC"),
            mk_club("gwangju", "Gwangju FC", "GWJ", "Gwangju", "Gwangju Football Stadium", 10007, "#F4C430", "#C8102E", 82, 76, "Gwangju FC"),
            mk_club("gimcheon", "Gimcheon Sangmu", "GIM", "Gimcheon", "Gimcheon Stadium", 25000, "#C8102E", "#002366", 82, 76, "Gimcheon Sangmu FC"),
            mk_club("suwon-fc", "Suwon FC", "SWN", "Suwon", "Suwon Sports Complex", 11808, "#0038A8", "#C8102E", 80, 75, "Suwon FC"),
            mk_club("jeju-utd", "Jeju SK FC", "JEJ", "Seogwipo", "Jeju World Cup Stadium", 29791, "#F26522", "#FFFFFF", 80, 75, "Jeju United FC"),
            mk_club("daejeon", "Daejeon Hana Citizen", "DHN", "Daejeon", "Daejeon World Cup Stadium", 40535, "#8B0029", "#00843D", 79, 75, "Daejeon Hana Citizen"),
            mk_club("daegu", "Daegu FC", "DGU", "Daegu", "DGB Daegu Bank Park", 12415, "#3895D3", "#FFFFFF", 79, 74, "Daegu FC"),
            mk_club("fc-anyang", "FC Anyang", "ANY", "Anyang", "Anyang Stadium", 17143, "#5E2A84", "#FFFFFF", 76, 73, "FC Anyang"),
        ],
        "t2Clubs": [
            mk_club("incheon", "Incheon United", "INC", "Incheon", "Incheon Football Stadium", 20891, "#0038A8", "#111111", 78, 74),
            mk_club("suwon-bluewings", "Suwon Samsung Bluewings", "SSB", "Suwon", "Suwon World Cup Stadium", 44031, "#0038A8", "#FFFFFF", 80, 74),
            mk_club("seoul-eland", "Seoul E-Land", "SEL2", "Seoul", "Mokdong Stadium", 15511, "#002366", "#D4AF37", 75, 72),
            mk_club("busan-ipark", "Busan IPark", "BUS", "Busan", "Busan Gudeok Stadium", 12349, "#C8102E", "#FFFFFF", 75, 72),
            mk_club("chungnam-asan", "Chungnam Asan", "ASN", "Asan", "Yi Sun-sin Stadium", 17376, "#0038A8", "#F4C430", 73, 71),
            mk_club("jeonnam", "Jeonnam Dragons", "JND", "Gwangyang", "Gwangyang Football Stadium", 13496, "#F4C430", "#111111", 74, 71),
            mk_club("bucheon", "Bucheon FC 1995", "BUC", "Bucheon", "Bucheon Stadium", 34456, "#C8102E", "#111111", 72, 70),
            mk_club("gimpo", "Gimpo FC", "GMP", "Gimpo", "Gimpo Solteo Stadium", 10000, "#00843D", "#FFFFFF", 71, 70),
            mk_club("gyeongnam", "Gyeongnam FC", "GYN", "Changwon", "Changwon Football Center", 15074, "#C8102E", "#111111", 72, 70),
            mk_club("seongnam", "Seongnam FC", "SGN", "Seongnam", "Tancheon Stadium", 16146, "#111111", "#FFFFFF", 73, 70),
            mk_club("cheongju", "Chungbuk Cheongju", "CBJ", "Cheongju", "Cheongju Stadium", 16280, "#0038A8", "#FFFFFF", 70, 69),
            mk_club("ansan", "Ansan Greeners", "ANS", "Ansan", "Ansan Wa~ Stadium", 35000, "#00843D", "#FFFFFF", 69, 68),
        ],
    },
    {
        "code": "chn", "fifa": "CHN", "name": "Tiongkok",
        "t1": {"id": "chn-liga-1", "name": "Chinese Super League", "promo": 0, "releg": 2},
        "t2": {"id": "chn-liga-2", "name": "China League One", "promo": 2, "releg": 2},
        "t1Clubs": [
            mk_club("shanghai-port", "Shanghai Port", "SHP", "Shanghai", "Pudong Football Stadium", 37000, "#C8102E", "#FFFFFF", 88, 79, "Shanghai Port F.C."),
            mk_club("shanghai-shenhua", "Shanghai Shenhua", "SHS", "Shanghai", "Shanghai Stadium", 72000, "#0038A8", "#C8102E", 87, 78, "Shanghai Shenhua F.C."),
            mk_club("chengdu-rongcheng", "Chengdu Rongcheng", "CDR", "Chengdu", "Phoenix Hill Stadium", 50695, "#C8102E", "#FFFFFF", 84, 77, "Chengdu Rongcheng F.C."),
            mk_club("beijing-guoan", "Beijing Guoan", "BJG", "Beijing", "Workers' Stadium", 68000, "#00843D", "#F4C430", 86, 77, "Beijing Guoan F.C."),
            mk_club("shandong-taishan", "Shandong Taishan", "SDT", "Jinan", "Jinan Olympic Sports Center", 56808, "#F26522", "#FFFFFF", 86, 77, "Shandong Taishan F.C."),
            mk_club("tianjin-jinmen", "Tianjin Jinmen Tiger", "TJT", "Tianjin", "TEDA Football Stadium", 36390, "#0055A4", "#FFFFFF", 80, 74, "Tianjin Jinmen Tiger F.C."),
            mk_club("zhejiang", "Zhejiang FC", "ZJF", "Hangzhou", "Huanglong Sports Center", 51971, "#00843D", "#FFFFFF", 80, 74, "Zhejiang Professional F.C."),
            mk_club("henan", "Henan FC", "HNF", "Zhengzhou", "Hanghai Stadium", 29860, "#C8102E", "#FFFFFF", 78, 73, "Henan F.C."),
            mk_club("changchun", "Changchun Yatai", "CCY", "Changchun", "Changchun Stadium", 38500, "#C8102E", "#F4C430", 77, 73, "Changchun Yatai F.C."),
            mk_club("qingdao-west", "Qingdao West Coast", "QWC", "Qingdao", "West Coast University City", 27000, "#0055A4", "#FFFFFF", 75, 72, "Qingdao West Coast F.C."),
            mk_club("wuhan-three", "Wuhan Three Towns", "WTT", "Wuhan", "Wuhan Sports Center", 56201, "#0055A4", "#FFFFFF", 78, 73, "Wuhan Three Towns F.C."),
            mk_club("qingdao-hainiu", "Qingdao Hainiu", "QHN", "Qingdao", "Qingdao Youth Stadium", 50000, "#F26522", "#FFFFFF", 75, 71, "Qingdao Hainiu F.C."),
            mk_club("shenzhen-peng", "Shenzhen Peng City", "SPC", "Shenzhen", "Bao'an Stadium", 40000, "#3895D3", "#FFFFFF", 75, 71, "Shenzhen Peng City F.C."),
            mk_club("yunnan-yukun", "Yunnan Yukun", "YNK", "Yuxi", "Yuxi Plateau Sports Center", 25000, "#F26522", "#FFFFFF", 73, 71),
        ],
        "t2Clubs": [
            mk_club("dalian-yingbo", "Dalian Yingbo", "DLY", "Dalian", "Dalian Suoyuwan Stadium", 63671, "#0038A8", "#FFFFFF", 73, 70),
            mk_club("guangzhou-fc", "Guangzhou FC", "GZF", "Guangzhou", "Huadu Stadium", 13395, "#C8102E", "#F4C430", 74, 70),
            mk_club("chongqing-tongliang", "Chongqing Tonglianglong", "CQT", "Chongqing", "Tongliang Long Stadium", 20000, "#C8102E", "#FFFFFF", 71, 69),
            mk_club("liaoning-tieren", "Liaoning Tieren", "LNT", "Shenyang", "Shenyang Olympic Center", 60000, "#C8102E", "#111111", 71, 69),
            mk_club("suzhou-dongwu", "Suzhou Dongwu", "SZD", "Suzhou", "Suzhou Olympic Center", 45000, "#C8102E", "#FFFFFF", 69, 68),
            mk_club("shijiazhuang", "Shijiazhuang Gongfu", "SJZ", "Shijiazhuang", "Yutong International Center", 38000, "#0038A8", "#FFFFFF", 69, 68),
            mk_club("guangxi-pingguo", "Guangxi Pingguo Haliao", "GXP", "Pingguo", "Pingguo Stadium", 30000, "#C8102E", "#FFFFFF", 69, 68),
            mk_club("nanjing-city", "Nanjing City", "NJC", "Nanjing", "Wutaishan Stadium", 18500, "#0055A4", "#FFFFFF", 68, 67),
            mk_club("foshan-nanshi", "Foshan Nanshi", "FSN", "Foshan", "Nanhai Sports Center", 20000, "#F26522", "#FFFFFF", 67, 67),
            mk_club("shanghai-jiading", "Shanghai Jiading Huilong", "SJH", "Shanghai", "Jiading Stadium", 9704, "#0038A8", "#FFFFFF", 67, 67),
            mk_club("yanbian-longding", "Yanbian Longding", "YBL", "Yanji", "Yanji Nationwide Stadium", 30000, "#C8102E", "#FFFFFF", 67, 66),
            mk_club("nantong-zhiyun", "Nantong Zhiyun", "NTZ", "Rugao", "Rugao Olympic Center", 14603, "#0038A8", "#FFFFFF", 70, 68),
        ],
    },
    {
        "code": "hkg", "fifa": "HKG", "name": "Hong Kong",
        "t1": {"id": "hkg-liga-1", "name": "Hong Kong Premier League", "promo": 0, "releg": 1},
        "t2": {"id": "hkg-liga-2", "name": "Hong Kong First Division", "promo": 1, "releg": 0},
        "t1Clubs": [
            mk_club("lee-man", "Lee Man FC", "LMN", "Hong Kong", "Tseung Kwan O Sports Ground", 3500, "#F4C430", "#111111", 75, 70, "Lee Man FC"),
            mk_club("kitchee", "Kitchee SC", "KIT", "Hong Kong", "Mong Kok Stadium", 6664, "#0055A4", "#FFFFFF", 77, 71, "Kitchee SC"),
            mk_club("eastern-hk", "Eastern SC", "EST", "Hong Kong", "Mong Kok Stadium", 6664, "#0038A8", "#FFFFFF", 74, 69, "Eastern Sports Club"),
            mk_club("tai-po", "Tai Po FC", "TPO", "Tai Po", "Tai Po Sports Ground", 3200, "#00843D", "#FFFFFF", 73, 69, "Tai Po FC"),
            mk_club("southern-hk", "Southern District", "SOU", "Aberdeen", "Aberdeen Sports Ground", 4000, "#C8102E", "#FFFFFF", 70, 67, "Southern District FC"),
            mk_club("rangers-hk", "BC Rangers", "BCR", "Hong Kong", "Tsing Yi Sports Ground", 1500, "#0055A4", "#FFFFFF", 69, 66, "Hong Kong Rangers FC"),
            mk_club("north-district", "North District FC", "NDF", "Sheung Shui", "North District Sports Ground", 2500, "#00843D", "#FFFFFF", 66, 65, "North District FC"),
            mk_club("kowloon-city", "Kowloon City", "KWC", "Kowloon", "Sham Shui Po Sports Ground", 2194, "#0055A4", "#F4C430", 66, 65),
            mk_club("hkfc", "Hong Kong FC", "HKFC", "Happy Valley", "HKFC Stadium", 2750, "#0038A8", "#FFFFFF", 65, 64, "Hong Kong Football Club"),
            mk_club("sham-shui-po", "Sham Shui Po SA", "SSP2", "Kowloon", "Sham Shui Po Sports Ground", 2194, "#00843D", "#FFFFFF", 64, 63),
        ],
        "t2Clubs": [
            mk_club("south-china", "South China AA", "SCA", "Hong Kong", "Causeway Bay Ground", 4000, "#C8102E", "#FFFFFF", 66, 63),
            mk_club("citizen-aa", "Citizen AA", "CTZ", "Hong Kong", "Po Kong Village Road", 2000, "#00843D", "#FFFFFF", 61, 61),
            mk_club("central-western", "Central & Western", "CWD", "Hong Kong", "Happy Valley Ground", 2000, "#0038A8", "#FFFFFF", 61, 61),
            mk_club("yuen-long", "Yuen Long FC", "YLF", "Yuen Long", "Yuen Long Stadium", 5000, "#F26522", "#FFFFFF", 61, 60),
            mk_club("shatin-sa", "Shatin SA", "SHT", "Sha Tin", "Sha Tin Sports Ground", 3000, "#C8102E", "#FFFFFF", 60, 60),
            mk_club("wing-yee", "Wing Yee FT", "WYG", "Hong Kong", "Kowloon Bay Park", 1200, "#0055A4", "#FFFFFF", 59, 59),
            mk_club("hoi-king", "Hoi King SA", "HKS", "Hong Kong", "Sham Shui Po Ground", 2194, "#E91E63", "#FFFFFF", 59, 59),
            mk_club("wong-tai-sin", "Wong Tai Sin", "WTS", "Kowloon", "Hammer Hill Road", 2200, "#F4C430", "#111111", 59, 59),
        ],
    },
    # ------------------ PHASE 2: WEST & SOUTH ASIA ------------------
    {
        "code": "sau", "fifa": "SAU", "name": "Arab Saudi",
        "t1": {"id": "sau-liga-1", "name": "Saudi Pro League", "promo": 0, "releg": 3},
        "t2": {"id": "sau-liga-2", "name": "Saudi First Division", "promo": 3, "releg": 3},
        "t1Clubs": [
            mk_club("al-hilal", "Al-Hilal", "HIL", "Riyadh", "Kingdom Arena", 26000, "#0038A8", "#FFFFFF", 94, 84, "Al Hilal SFC"),
            mk_club("al-nassr", "Al-Nassr", "NSR", "Riyadh", "Al-Awwal Park", 25000, "#F4C430", "#0038A8", 93, 83, "Al-Nassr FC"),
            mk_club("al-ittihad", "Al-Ittihad", "ITT", "Jeddah", "King Abdullah Sports City", 62345, "#F4C430", "#111111", 92, 83, "Al-Ittihad Club (Jeddah)"),
            mk_club("al-ahli-sa", "Al-Ahli Saudi", "AHL", "Jeddah", "King Abdullah Sports City", 62345, "#00843D", "#FFFFFF", 91, 82, "Al-Ahli Saudi FC"),
            mk_club("al-qadsiah", "Al-Qadsiah", "QAD", "Khobar", "Prince Mohamed bin Fahd", 26000, "#C8102E", "#F4C430", 86, 79, "Al-Qadsiah FC"),
            mk_club("al-shabab", "Al-Shabab", "SHB2", "Riyadh", "Al-Shabab Club Stadium", 15000, "#111111", "#FFFFFF", 85, 78, "Al-Shabab FC (Riyadh)"),
            mk_club("al-ettifaq", "Al-Ettifaq", "ETT", "Dammam", "EGO Stadium", 15000, "#00843D", "#C8102E", 83, 77, "Al-Ettifaq FC"),
            mk_club("al-taawoun", "Al-Taawoun", "TWN", "Buraidah", "King Abdullah Sport City", 25000, "#F4C430", "#0038A8", 82, 76, "Al-Taawoun FC"),
            mk_club("al-fateh", "Al-Fateh", "FTH", "Al-Hasa", "Al-Fateh Club Stadium", 11000, "#0055A4", "#FFFFFF", 80, 75, "Al-Fateh SC"),
            mk_club("al-fayha", "Al-Fayha", "FAY", "Al Majma'ah", "Al Majma'ah Sports City", 7000, "#F26522", "#0038A8", 79, 74, "Al-Fayha FC"),
            mk_club("damac", "Damac FC", "DAM", "Khamis Mushait", "Damac Club Stadium", 5000, "#C8102E", "#F4C430", 79, 74, "Damac FC"),
            mk_club("al-khaleej", "Al-Khaleej", "KHL", "Saihat", "Prince Mohamed bin Fahd", 26000, "#F4C430", "#00843D", 78, 74, "Al-Khaleej FC"),
            mk_club("al-riyadh", "Al-Riyadh", "RIY", "Riyadh", "Prince Faisal bin Fahd", 22188, "#C8102E", "#111111", 77, 73, "Al-Riyadh SC"),
            mk_club("al-raed", "Al-Raed", "RAE", "Buraidah", "King Abdullah Sport City", 25000, "#C8102E", "#111111", 77, 73, "Al-Raed FC"),
            mk_club("al-wehda", "Al-Wehda", "WEH", "Mecca", "King Abdulaziz Stadium", 38000, "#C8102E", "#FFFFFF", 77, 73, "Al-Wehda FC"),
            mk_club("al-okhdood", "Al-Okhdood", "OKH", "Najran", "Prince Hathloul Stadium", 12000, "#0055A4", "#FFFFFF", 75, 72, "Al-Okhdood Club"),
            mk_club("al-orobah", "Al-Orobah", "ORO", "Sakakah", "Al-Orobah Club Stadium", 7000, "#F4C430", "#00843D", 74, 71, "Al-Orobah FC"),
            mk_club("al-kholood", "Al-Kholood", "KHO", "Ar Rass", "Al-Hazem Club Stadium", 8000, "#C8102E", "#111111", 74, 71, "Al-Kholood Club"),
        ],
        "t2Clubs": [
            mk_club("neom-sc", "NEOM SC", "NEOM", "Tabuk", "King Khalid Sport City", 12000, "#00843D", "#D4AF37", 79, 74),
            mk_club("al-hazem", "Al-Hazem", "HAZ", "Ar Rass", "Al-Hazem Club Stadium", 8000, "#C8102E", "#F4C430", 74, 71),
            mk_club("abha", "Abha Club", "ABH", "Abha", "Prince Sultan bin Abdulaziz", 20000, "#C8102E", "#0038A8", 73, 70),
            mk_club("al-tai", "Al-Tai", "TAI", "Ha'il", "Prince Abdul Aziz Stadium", 12250, "#111111", "#FFFFFF", 73, 70),
            mk_club("al-najma-sa", "Al-Najma", "NAJ", "Unaizah", "Al-Najma Club Stadium", 7000, "#00843D", "#FFFFFF", 71, 69),
            mk_club("al-adalah", "Al-Adalah", "ADA", "Al-Hasa", "Prince Abdullah bin Jalawi", 26000, "#C8102E", "#0038A8", 71, 69),
            mk_club("al-bukiryah", "Al-Bukiryah", "BUK", "Al Bukayriyah", "Al-Bukiryah Stadium", 5000, "#8B0029", "#FFFFFF", 70, 68),
            mk_club("al-arabi-sa", "Al-Arabi Saudi", "ARS2", "Unaizah", "Department of Education", 10000, "#C8102E", "#FFFFFF", 70, 68),
            mk_club("al-jabalain", "Al-Jabalain", "JAB", "Ha'il", "Prince Abdul Aziz Stadium", 12250, "#8B0029", "#FFFFFF", 70, 68),
            mk_club("jeddah-club", "Jeddah Club", "JED", "Jeddah", "King Abdullah Reserve", 5000, "#0038A8", "#C8102E", 69, 67),
            mk_club("al-batin", "Al-Batin", "BAT", "Hafar al-Batin", "Al-Batin Club Stadium", 6000, "#3895D3", "#FFFFFF", 69, 67),
            mk_club("al-faisaly", "Al-Faisaly", "FAI", "Harmah", "Al Majma'ah Sports City", 7000, "#8B0029", "#FFFFFF", 72, 69),
            mk_club("al-zulfi", "Al-Zulfi", "ZUL", "Al Zulfi", "Al-Zulfi Stadium", 4000, "#F26522", "#FFFFFF", 68, 67),
            mk_club("al-ain-sa", "Al-Ain Saudi", "AIN2", "Al Bahah", "King Saud Sport City", 10000, "#F4C430", "#111111", 68, 66),
        ],
    },
    {
        "code": "uae", "fifa": "UAE", "name": "Uni Emirat Arab",
        "t1": {"id": "uae-liga-1", "name": "UAE Pro League", "promo": 0, "releg": 2},
        "t2": {"id": "uae-liga-2", "name": "UAE First Division", "promo": 2, "releg": 2},
        "t1Clubs": [
            mk_club("shabab-al-ahli", "Shabab Al Ahli", "SAA", "Dubai", "Rashid Stadium", 12000, "#C8102E", "#00843D", 89, 80, "Shabab Al Ahli Club"),
            mk_club("al-ain-uae", "Al Ain FC", "AIN", "Al Ain", "Hazza bin Zayed Stadium", 25000, "#5E2A84", "#FFFFFF", 90, 81, "Al Ain FC"),
            mk_club("al-wasl", "Al Wasl FC", "WAS", "Dubai", "Zabeel Stadium", 8439, "#F4C430", "#111111", 87, 79, "Al Wasl F.C."),
            mk_club("sharjah", "Sharjah FC", "SHJ", "Sharjah", "Sharjah Stadium", 18000, "#FFFFFF", "#C8102E", 86, 78, "Sharjah FC"),
            mk_club("al-jazira", "Al Jazira", "JAZ", "Abu Dhabi", "Mohammed bin Zayed", 37500, "#111111", "#FFFFFF", 85, 78, "Al Jazira Club"),
            mk_club("al-wahda-uae", "Al Wahda", "WAH", "Abu Dhabi", "Al Nahyan Stadium", 15000, "#8B0029", "#FFFFFF", 84, 77, "Al Wahda FC"),
            mk_club("al-nasr-dubai", "Al Nasr Dubai", "NAS", "Dubai", "Al Maktoum Stadium", 15000, "#0038A8", "#FFFFFF", 82, 76, "Al-Nasr SC (Dubai)"),
            mk_club("baniyas", "Baniyas Club", "BAN", "Abu Dhabi", "Baniyas Stadium", 9000, "#3895D3", "#FFFFFF", 78, 74, "Baniyas Club"),
            mk_club("ajman", "Ajman Club", "AJM", "Ajman", "Rashid bin Saeed Stadium", 5537, "#F26522", "#FFFFFF", 77, 73, "Ajman Club"),
            mk_club("khor-fakkan", "Khor Fakkan", "KHF", "Khor Fakkan", "Saqr bin Mohammad Stadium", 7500, "#00843D", "#FFFFFF", 76, 72, "Khor Fakkan Club"),
            mk_club("kalba", "Kalba FC", "KLB", "Kalba", "Ittihad Kalba Stadium", 8500, "#F4C430", "#111111", 76, 72, "Al-Ittihad Kalba SC"),
            mk_club("al-bataeh", "Al Bataeh", "BTH", "Al Bataeh", "Khalid bin Mohammed", 10000, "#C8102E", "#FFFFFF", 74, 71, "Al Bataeh Club"),
            mk_club("dibba-hisn", "Dibba Al-Hisn", "DBH", "Dibba Al-Hisn", "Saqr bin Mohammad", 7500, "#00843D", "#FFFFFF", 72, 70),
            mk_club("al-urooba", "Al Urooba", "URO", "Fujairah", "Fujairah Club Stadium", 10645, "#00843D", "#FFFFFF", 72, 70),
        ],
        "t2Clubs": [
            mk_club("al-dhafra", "Al Dhafra FC", "DHF", "Madinat Zayed", "Hamdan bin Zayed Stadium", 5020, "#F4C430", "#111111", 72, 70),
            mk_club("emirates-club", "Emirates Club", "EMR", "Ras Al Khaimah", "Emirates Club Stadium", 5200, "#00843D", "#FFFFFF", 72, 70),
            mk_club("hatta-club", "Hatta Club", "HAT", "Hatta", "Hamdan bin Rashid Stadium", 5000, "#0038A8", "#FFFFFF", 71, 69),
            mk_club("dibba-fujairah", "Dibba Al Fujairah", "DBF", "Dibba", "Dibba Stadium", 9000, "#3895D3", "#FFFFFF", 71, 69),
            mk_club("fujairah-fc", "Fujairah FC", "FUJ2", "Fujairah", "Fujairah Stadium", 10645, "#C8102E", "#FFFFFF", 70, 68),
            mk_club("al-hamriyah", "Al Hamriyah", "HMR", "Al Hamriyah", "Al Hamriyah Stadium", 5000, "#8B0029", "#FFFFFF", 68, 67),
            mk_club("al-arabi-uae", "Al Arabi UAE", "ARU", "Umm Al Quwain", "Umm Al Quwain Stadium", 3000, "#C8102E", "#FFFFFF", 68, 67),
            mk_club("masafi", "Masafi SC", "MSF", "Masafi", "Masafi Stadium", 2000, "#0038A8", "#FFFFFF", 67, 66),
            mk_club("dubai-united", "Dubai United FC", "DUD", "Dubai", "Dubai Sports City", 5000, "#111111", "#D4AF37", 69, 68),
            mk_club("gulf-united", "Gulf United FC", "GLF", "Dubai", "The Sevens Stadium", 4000, "#00843D", "#FFFFFF", 68, 67),
        ],
    },
    {
        "code": "qat", "fifa": "QAT", "name": "Qatar",
        "t1": {"id": "qat-liga-1", "name": "Qatar Stars League", "promo": 0, "releg": 2},
        "t2": {"id": "qat-liga-2", "name": "Qatari Second Division", "promo": 2, "releg": 0},
        "t1Clubs": [
            mk_club("al-sadd", "Al Sadd SC", "SAD", "Doha", "Jassim bin Hamad Stadium", 15000, "#111111", "#FFFFFF", 90, 81, "Al Sadd SC"),
            mk_club("al-duhail", "Al-Duhail SC", "DUH", "Doha", "Abdullah bin Khalifa", 10000, "#C8102E", "#FFFFFF", 88, 80, "Al-Duhail SC"),
            mk_club("al-gharafa", "Al-Gharafa SC", "GHR", "Al Rayyan", "Thani bin Jassim Stadium", 21175, "#F4C430", "#0038A8", 85, 78, "Al-Gharafa SC"),
            mk_club("al-rayyan", "Al-Rayyan SC", "RAY", "Al Rayyan", "Ahmad bin Ali Stadium", 45032, "#C8102E", "#111111", 86, 78, "Al-Rayyan SC"),
            mk_club("al-wakrah", "Al-Wakrah SC", "WAK", "Al Wakrah", "Al Janoub Stadium", 44325, "#3895D3", "#FFFFFF", 82, 76, "Al-Wakrah SC"),
            mk_club("al-arabi-qat", "Al-Arabi Doha", "ARQ", "Doha", "Al Thumama Stadium", 44400, "#C8102E", "#FFFFFF", 83, 76, "Al-Arabi SC (Qatar)"),
            mk_club("umm-salal", "Umm Salal SC", "UMS", "Umm Salal", "Al Bayt Stadium", 68895, "#F26522", "#FFFFFF", 78, 74, "Umm Salal SC"),
            mk_club("qatar-sc", "Qatar SC", "QSC", "Doha", "Suheim bin Hamad Stadium", 15000, "#F4C430", "#111111", 79, 74, "Qatar SC"),
            mk_club("al-ahli-doha", "Al-Ahli Doha", "AHD", "Doha", "Al Thumama Stadium", 44400, "#00843D", "#FFFFFF", 79, 74, "Al Ahli SC (Doha)"),
            mk_club("al-shamal", "Al-Shamal SC", "SHM", "Madinat ash Shamal", "Al Bayt Stadium", 68895, "#C8102E", "#FFFFFF", 76, 72, "Al-Shamal SC"),
            mk_club("al-khor", "Al-Khor SC", "KHO2", "Al Khor", "Al-Khor SC Stadium", 12000, "#0038A8", "#FFFFFF", 74, 71, "Al-Khor SC"),
            mk_club("al-shahania", "Al-Shahania SC", "SHH", "Al-Shahaniya", "Suheim bin Hamad", 15000, "#0055A4", "#FFFFFF", 74, 71, "Al-Shahania SC"),
        ],
        "t2Clubs": [
            mk_club("al-sailiya", "Al-Sailiya SC", "SLY", "Doha", "Hamad bin Khalifa", 12000, "#0038A8", "#FFFFFF", 73, 70),
            mk_club("al-markhiya", "Al-Markhiya SC", "MRK", "Doha", "Al-Markhiya Stadium", 5000, "#8B0029", "#FFFFFF", 72, 69),
            mk_club("muaither", "Muaither SC", "MUA", "Al Rayyan", "Khalifa International", 45857, "#F4C430", "#111111", 71, 69),
            mk_club("al-kharaitiyat", "Al-Kharaitiyat SC", "KHR", "Al Khor", "Al-Khor Stadium", 12000, "#0038A8", "#FFFFFF", 70, 68),
            mk_club("lusail-sc", "Lusail SC", "LUS", "Lusail", "Lusail Reserve", 5000, "#00843D", "#D4AF37", 69, 68),
            mk_club("al-waab", "Al-Waab SC", "WAB", "Doha", "Suheim bin Hamad", 15000, "#C8102E", "#FFFFFF", 68, 67),
            mk_club("al-bidda", "Al-Bidda SC", "BID", "Doha", "Grand Hamad Stadium", 13000, "#0055A4", "#FFFFFF", 68, 67),
            mk_club("mesaimeer", "Mesaimeer SC", "MSM", "Mesaimeer", "Mesaimeer Stadium", 5000, "#F26522", "#FFFFFF", 68, 67),
        ],
    },
    {
        "code": "irn", "fifa": "IRN", "name": "Iran",
        "t1": {"id": "irn-liga-1", "name": "Persian Gulf Pro League", "promo": 0, "releg": 2},
        "t2": {"id": "irn-liga-2", "name": "Azadegan League", "promo": 2, "releg": 2},
        "t1Clubs": [
            mk_club("persepolis", "Persepolis FC", "PRS2", "Tehran", "Azadi Stadium", 78116, "#C8102E", "#FFFFFF", 88, 79, "Persepolis F.C."),
            mk_club("esteghlal", "Esteghlal FC", "EST2", "Tehran", "Azadi Stadium", 78116, "#0038A8", "#FFFFFF", 87, 78, "Esteghlal F.C."),
            mk_club("sepahan", "Sepahan SC", "SEP", "Isfahan", "Naghsh-e Jahan Stadium", 75000, "#F4C430", "#111111", 86, 78, "Sepahan S.C."),
            mk_club("tractor", "Tractor SC", "TRC", "Tabriz", "Yadegar-e Emam Stadium", 66833, "#C8102E", "#FFFFFF", 86, 78, "Tractor S.C."),
            mk_club("foolad", "Foolad FC", "FOO", "Ahvaz", "Foolad Arena", 30655, "#C8102E", "#F4C430", 81, 75, "Foolad F.C."),
            mk_club("gol-gohar", "Gol Gohar Sirjan", "GLG", "Sirjan", "Shahid Qasem Soleimani", 9000, "#0038A8", "#FFFFFF", 80, 75, "Gol Gohar Sirjan F.C."),
            mk_club("malavan", "Malavan FC", "MLV", "Bandar-e Anzali", "Sirous Ghayeghran", 8000, "#FFFFFF", "#0038A8", 78, 73, "Malavan F.C."),
            mk_club("aluminium-arak", "Aluminium Arak", "ALU", "Arak", "Imam Khomeini Stadium", 15000, "#00843D", "#FFFFFF", 77, 73, "Aluminium Arak F.C."),
            mk_club("zob-ahan", "Zob Ahan Esfahan", "ZOB", "Isfahan", "Fooladshahr Stadium", 15000, "#00843D", "#FFFFFF", 78, 73, "Zob Ahan Esfahan F.C."),
            mk_club("mes-rafsanjan", "Mes Rafsanjan", "MES", "Rafsanjan", "Shohadaye Mes Stadium", 10000, "#F26522", "#111111", 76, 72, "Mes Rafsanjan F.C."),
            mk_club("shams-azar", "Shams Azar Qazvin", "SHZ", "Qazvin", "Sardar Azadegan Stadium", 15000, "#00843D", "#FFFFFF", 75, 72, "Shams Azar F.C."),
            mk_club("nassaji", "Nassaji Mazandaran", "NAS2", "Qaem Shahr", "Vatani Stadium", 15000, "#C8102E", "#0038A8", 76, 72, "F.C. Nassaji Mazandaran"),
            mk_club("kheybar", "Kheybar Khorramabad", "KHY", "Khorramabad", "Takhti Stadium", 8900, "#00843D", "#FFFFFF", 74, 71),
            mk_club("chadormalu", "Chadormalu Ardakan", "CHD", "Yazd", "Shahid Nassiri Stadium", 15000, "#0055A4", "#F26522", 74, 71),
            mk_club("esteghlal-khz", "Esteghlal Khuzestan", "EKH", "Ahvaz", "Ghadir Stadium", 38900, "#0038A8", "#FFFFFF", 74, 71, "Esteghlal Khuzestan F.C."),
            mk_club("havadar", "Havadar SC", "HAV", "Tehran", "Dastgerdi Stadium", 8250, "#5E2A84", "#FFFFFF", 73, 70, "Havadar S.C."),
        ],
        "t2Clubs": [
            mk_club("fajr-sepasi", "Fajr Sepasi Shiraz", "FAJ", "Shiraz", "Hafezieh Stadium", 20000, "#F4C430", "#111111", 73, 70),
            mk_club("paykan", "Paykan FC", "PAY", "Tehran", "Shahr-e Qods Stadium", 18000, "#0055A4", "#FFFFFF", 73, 70),
            mk_club("sanat-naft", "Sanat Naft Abadan", "SNT", "Abadan", "Takhti Stadium Abadan", 10000, "#F4C430", "#111111", 73, 70),
            mk_club("saipa", "Saipa FC", "SAI", "Tehran", "Dastgerdi Stadium", 8250, "#F26522", "#FFFFFF", 72, 69),
            mk_club("mes-kerman", "Mes Kerman", "MSK2", "Kerman", "Shahid Bahonar Stadium", 15430, "#F26522", "#111111", 71, 69),
            mk_club("pars-jonoubi", "Pars Jonoubi Jam", "PJJ", "Jam", "Takhti Jam Stadium", 15000, "#F4C430", "#0038A8", 70, 68),
            mk_club("naft-masjed", "Naft Masjed Soleyman", "NMS", "Masjed Soleyman", "Behnam Mohammadi", 8000, "#F4C430", "#111111", 70, 68),
            mk_club("damash", "Damash Gilan", "DMG", "Rasht", "Sardar Jangal Stadium", 15000, "#0038A8", "#FFFFFF", 69, 67),
            mk_club("mes-shahr-babak", "Mes Shahr Babak", "MSB", "Shahr-e Babak", "Shohada Stadium", 5000, "#F26522", "#FFFFFF", 69, 67),
            mk_club("palayesh-naft", "Palayesh Naft Bandar Abbas", "PNB", "Bandar Abbas", "Khalij Fars Stadium", 20000, "#0055A4", "#FFFFFF", 68, 67),
            mk_club("naft-gachsaran", "Naft Gachsaran", "NGC", "Dogonbadan", "Shohada Naft Stadium", 7500, "#00843D", "#FFFFFF", 68, 67),
            mk_club("shahrdari-astara", "Shahrdari Astara", "SHA", "Astara", "Vahdat Stadium", 5000, "#C8102E", "#FFFFFF", 67, 66),
        ],
    },
    {
        "code": "ind", "fifa": "IND", "name": "India",
        "t1": {"id": "ind-liga-1", "name": "Indian Super League", "promo": 0, "releg": 1},
        "t2": {"id": "ind-liga-2", "name": "I-League", "promo": 1, "releg": 2},
        "t1Clubs": [
            mk_club("mohun-bagan", "Mohun Bagan SG", "MBSG", "Kolkata", "Salt Lake Stadium", 68000, "#006B3F", "#8B0029", 82, 74, "Mohun Bagan Super Giant"),
            mk_club("mumbai-city", "Mumbai City FC", "MCFC", "Mumbai", "Mumbai Football Arena", 6600, "#3895D3", "#FFFFFF", 81, 74, "Mumbai City FC"),
            mk_club("fc-goa", "FC Goa", "FCG", "Margao", "Fatorda Stadium", 19000, "#F26522", "#0038A8", 80, 73, "FC Goa"),
            mk_club("bengaluru", "Bengaluru FC", "BFC2", "Bengaluru", "Sree Kanteerava Stadium", 25810, "#0038A8", "#FFFFFF", 80, 73, "Bengaluru FC"),
            mk_club("odisha-fc", "Odisha FC", "OFC", "Bhubaneswar", "Kalinga Stadium", 15000, "#5E2A84", "#111111", 78, 72, "Odisha FC"),
            mk_club("kerala-blasters", "Kerala Blasters", "KBFC", "Kochi", "Jawaharlal Nehru Stadium", 41000, "#F4C430", "#0038A8", 79, 72, "Kerala Blasters FC"),
            mk_club("northeast-utd", "NorthEast United", "NEU", "Guwahati", "Indira Gandhi Athletic", 24627, "#C8102E", "#111111", 76, 71, "NorthEast United FC"),
            mk_club("jamshedpur", "Jamshedpur FC", "JFC", "Jamshedpur", "JRD Tata Sports Complex", 24424, "#C8102E", "#0038A8", 76, 71, "Jamshedpur FC"),
            mk_club("east-bengal", "East Bengal FC", "EBFC", "Kolkata", "Salt Lake Stadium", 68000, "#C8102E", "#F4C430", 78, 71, "East Bengal FC"),
            mk_club("chennaiyin", "Chennaiyin FC", "CFC", "Chennai", "Marina Arena", 40000, "#0038A8", "#FFFFFF", 75, 70, "Chennaiyin FC"),
            mk_club("punjab-fc", "Punjab FC", "PFC", "New Delhi", "Jawaharlal Nehru Stadium", 60000, "#F26522", "#111111", 73, 69, "Punjab FC"),
            mk_club("hyderabad-fc", "Hyderabad FC", "HFC", "Hyderabad", "G.M.C. Balayogi Stadium", 30000, "#F4C430", "#111111", 72, 68, "Hyderabad FC"),
            mk_club("mohammedan", "Mohammedan SC", "MSC", "Kolkata", "Kishore Bharati Krirangan", 12000, "#111111", "#FFFFFF", 72, 68, "Mohammedan SC (Kolkata)"),
            mk_club("inter-kashi", "Inter Kashi", "IKFC", "Varanasi", "Kalyani Stadium", 20000, "#F26522", "#FFFFFF", 71, 68),
        ],
        "t2Clubs": [
            mk_club("churchill-bros", "Churchill Brothers", "CBFC", "Margao", "Tilak Maidan", 5000, "#C8102E", "#FFFFFF", 70, 67),
            mk_club("gokulam-kerala", "Gokulam Kerala", "GKFC", "Kozhikode", "EMS Stadium", 50000, "#00843D", "#111111", 70, 67),
            mk_club("sreenidi-deccan", "Sreenidi Deccan", "SDFC", "Hyderabad", "Deccan Arena", 5000, "#00843D", "#F4C430", 69, 66),
            mk_club("real-kashmir", "Real Kashmir FC", "RKFC", "Srinagar", "TRC Turf Ground", 10000, "#F4C430", "#111111", 69, 66),
            mk_club("rajasthan-utd", "Rajasthan United", "RUFC", "Jaipur", "Vidyadhar Nagar Stadium", 10000, "#E91E63", "#FFFFFF", 67, 65),
            mk_club("aizawl-fc", "Aizawl FC", "AFC", "Aizawl", "Rajiv Gandhi Stadium", 20000, "#C8102E", "#FFFFFF", 68, 65),
            mk_club("shillong-lajong", "Shillong Lajong", "SLFC", "Shillong", "Jawaharlal Nehru Stadium", 30000, "#C8102E", "#FFFFFF", 68, 65),
            mk_club("namdhari-fc", "Namdhari FC", "NFC", "Bhaini Sahib", "Namdhari Stadium", 5000, "#FFFFFF", "#0038A8", 67, 65),
            mk_club("dempo-sc", "Dempo SC", "DEM", "Panaji", "Fatorda Stadium", 19000, "#0038A8", "#FFFFFF", 69, 66),
            mk_club("delhi-fc", "Delhi FC", "DFC", "New Delhi", "Ambedkar Stadium", 15000, "#C8102E", "#111111", 67, 65),
        ],
    },
]

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def http_get_json(url: str, timeout: int = 10) -> dict[str, Any] | None:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    try:
        with urllib.request.urlopen(req, timeout=timeout, context=SSL_CTX) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except Exception:
        return None


def download_logo(url: str, club_id: str) -> str | None:
    LOGOS_DIR.mkdir(parents=True, exist_ok=True)
    ext = os.path.splitext(urllib.parse.urlparse(url).path)[1].lower()
    if ext not in (".png", ".svg", ".webp", ".jpg", ".jpeg"):
        ext = ".png"
    target = LOGOS_DIR / f"{club_id}{ext}"
    if target.exists() and target.stat().st_size > 200:
        return f"/logos/{club_id}{ext}"
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    try:
        with urllib.request.urlopen(req, timeout=10, context=SSL_CTX) as resp:
            data = resp.read()
            if len(data) < 200:
                return None
            target.write_bytes(data)
            return f"/logos/{club_id}{ext}"
    except Exception:
        return None


def fetch_wiki_club(wiki_title: str, club_id: str, default_nat: str) -> tuple[list[dict[str, str]], str | None]:
    if not wiki_title:
        return [], None
    encoded = urllib.parse.quote(wiki_title)
    url = (
        f"https://en.wikipedia.org/w/api.php"
        f"?action=query&prop=revisions|pageimages&rvprop=content&rvslots=main"
        f"&piprop=thumbnail&pithumbsize=256&redirects=1&format=json&titles={encoded}"
    )
    data = http_get_json(url)
    if not data:
        return [], None
    pages = data.get("query", {}).get("pages", {})
    logo_path: str | None = None
    players: list[dict[str, str]] = []
    for page in pages.values():
        if "missing" in page:
            continue
        thumb = page.get("thumbnail", {}).get("source")
        if thumb:
            logo_path = download_logo(thumb, club_id)
        revs = page.get("revisions", [])
        if not revs:
            continue
        wikitext = revs[0].get("slots", {}).get("main", {}).get("*", "")
        loan_idx = re.search(r"===\s*Out on loan\s*===", wikitext, re.IGNORECASE)
        if loan_idx:
            wikitext = wikitext[:loan_idx.start()]
        fs_matches = re.findall(r"\{\{\s*[Ff]s[_ ]player\s*\|([^}]+)\}\}", wikitext)
        seen: set[str] = set()
        for raw in fs_matches:
            parts: list[str] = []
            buf: list[str] = []
            depth = 0
            i = 0
            while i < len(raw):
                if raw[i:i+2] == "[[":
                    depth += 1
                    buf.append("[[")
                    i += 2
                elif raw[i:i+2] == "]]" and depth > 0:
                    depth -= 1
                    buf.append("]]")
                    i += 2
                elif raw[i] == "|" and depth == 0:
                    parts.append("".join(buf))
                    buf = []
                    i += 1
                else:
                    buf.append(raw[i])
                    i += 1
            if buf:
                parts.append("".join(buf))
            fields: dict[str, str] = {}
            for p in parts:
                if "=" in p:
                    k, v = p.split("=", 1)
                    fields[k.strip().lower()] = v.strip()
            raw_name = fields.get("name", "")
            clean = re.sub(r"\[\[[^|\]]+\|([^\]]+)\]\]", r"\1", raw_name)
            clean = re.sub(r"\[\[([^\]]+)\]\]", r"\1", clean)
            clean = re.sub(r"\{\{[^}]+\}\}", "", clean)
            clean = re.sub(r"<[^>]+>", "", clean)
            clean = re.sub(r"\s*\([^)]*(?:football|soccer|born|\d{4})[^)]*\)", "", clean, flags=re.IGNORECASE)
            clean = re.sub(r"[\[\]\{\}]", "", clean)
            clean = re.sub(r"\s+", " ", clean).strip()
            if not clean or len(clean) < 3 or clean.lower() in seen:
                continue
            seen.add(clean.lower())
            pos = fields.get("pos", "MF").upper()[:2]
            nat = fields.get("nat", default_nat).upper()[:3]
            if not (len(nat) == 3 and nat.isalpha()):
                nat = default_nat
            players.append({
                "name": clean,
                "macroPos": pos if pos in ("GK", "DF", "MF", "FW") else "MF",
                "nationality": nat,
            })
    return players, logo_path


def det_rng(seed: str) -> random.Random:
    return random.Random(int(hashlib.sha256(seed.encode("utf-8")).hexdigest()[:16], 16))


def assign_pos(macro: str, counters: dict[str, int]) -> str:
    if macro == "GK":
        return "GK"
    cycles = {
        "DF": ["CB", "CB", "LB", "RB", "CB", "LB", "RB", "CB"],
        "MF": ["CDM", "CM", "CAM", "CM", "LM", "RM", "CDM", "CM"],
        "FW": ["ST", "LW", "RW", "ST", "CF", "LW", "RW"],
    }
    arr = cycles.get(macro, cycles["MF"])
    idx = counters.get(macro, 0)
    counters[macro] = idx + 1
    return arr[idx % len(arr)]


def make_player(pid: str, cid: str, name: str, nat: str, pos: str, tier_score: int, rng: random.Random, starter: bool) -> dict[str, Any]:
    age = rng.choices(
        [18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34],
        weights=[3, 4, 5, 6, 7, 8, 9, 9, 9, 8, 7, 6, 5, 4, 3, 2, 1],
        k=1,
    )[0]
    ovr = max(48, min(86, tier_score + (rng.randint(1, 4) if starter else rng.randint(-5, 2))))
    pot = min(91, ovr + (rng.randint(6, 15) if age <= 21 else (rng.randint(2, 7) if age <= 25 else 0)))
    pool = SECONDARY_POOLS.get(pos, [])
    sec_cnt = 0 if not pool else rng.choices([0, 1, 2, min(3, len(pool))], weights=[15, 35, 32, 18], k=1)[0]
    sec = rng.sample(pool, sec_cnt) if sec_cnt > 0 else []
    adapt = max(42, min(95, 54 + sec_cnt * 10 + rng.randint(-10, 14)))

    clamp = lambda v: max(20, min(99, v))
    if pos == "GK":
        stats = {"atk": clamp(ovr - 34), "mid": clamp(ovr - 24), "def": clamp(ovr - 20), "gk": clamp(ovr + 1)}
    elif pos in ("CB", "LB", "RB"):
        stats = {"atk": clamp(ovr - 16), "mid": clamp(ovr - 8), "def": clamp(ovr + 2), "gk": 16}
    elif pos in ("CDM", "CM", "CAM", "LM", "RM"):
        stats = {"atk": clamp(ovr - 7), "mid": clamp(ovr + 2), "def": clamp(ovr - 8), "gk": 16}
    else:
        stats = {"atk": clamp(ovr + 3), "mid": clamp(ovr - 8), "def": clamp(ovr - 24), "gk": 16}

    age_f = 1.25 if age <= 24 else (1.0 if age <= 29 else 0.65)
    mv = max(20000, int(round((((max(ovr - 42, 4)) ** 2.35) * 140 * age_f) / 5000) * 5000))
    # Balanced realistic wage (~mv / 210)
    wage = max(250, int(round((mv / 210) / 50) * 50))

    return {
        "id": pid, "clubId": cid, "name": name, "age": age, "nationality": nat,
        "position": pos, "secondaryPositions": sec, "adaptability": adapt, "stats": stats,
        "overall": ovr, "potential": pot, "stamina": rng.randint(86, 100),
        "morale": rng.randint(66, 84), "form": rng.randint(60, 80),
        "marketValue": mv, "wage": wage, "contractYears": rng.randint(1, 4),
        "injuryWeeks": 0, "yellowCards": 0, "redCards": 0, "suspendedMatches": 0,
        "seasonStats": {"appearances": 0, "goals": 0, "assists": 0, "cleanSheets": 0, "avgRating": 0},
    }


def pick_lineup(squad: list[dict[str, Any]]) -> tuple[dict[str, str], list[str]]:
    used: set[str] = set()
    lineup: dict[str, str] = {}
    for sk, tpos in FORMATION_SLOTS_433:
        best = None
        best_s = -1.0
        for p in squad:
            if p["id"] in used:
                continue
            mult = 1.0 if p["position"] == tpos else (0.92 if tpos in p["secondaryPositions"] else (0.35 if tpos == "GK" or p["position"] == "GK" else 0.72))
            sc = p["overall"] * mult
            if sc > best_s:
                best_s = sc
                best = p
        if best:
            lineup[sk] = best["id"]
            used.add(best["id"])
    bench = [p["id"] for p in sorted(squad, key=lambda x: x["overall"], reverse=True) if p["id"] not in used][:9]
    return lineup, bench


def build_country_pack(spec: dict[str, Any]) -> dict[str, Any]:
    code = spec["code"]
    fifa = spec["fifa"]
    fnames, lnames = LOCAL_NAMES[fifa]

    all_clubs_spec: list[tuple[dict[str, Any], str, bool]] = []
    for c in spec["t1Clubs"]:
        all_clubs_spec.append((c, spec["t1"]["id"], True))
    for c in spec["t2Clubs"]:
        all_clubs_spec.append((c, spec["t2"]["id"], False))

    scraped: dict[str, tuple[list[dict[str, str]], str | None]] = {}
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        fmap = {
            pool.submit(fetch_wiki_club, c["wiki"], c["id"], fifa): c["id"]
            for c, _, _ in all_clubs_spec
            if c.get("wiki")
        }
        for fut in concurrent.futures.as_completed(fmap):
            cid = fmap[fut]
            try:
                scraped[cid] = fut.result()
            except Exception:
                scraped[cid] = ([], None)

    clubs: list[dict[str, Any]] = []
    players: list[dict[str, Any]] = []
    real_total = 0

    for c_cfg, lid, is_t1 in all_clubs_spec:
        cid = c_cfg["id"]
        rng = det_rng(f"{code}-{cid}-2025")
        sp_list, logo_url = scraped.get(cid, ([], None))
        real_total += len(sp_list)

        squad: list[dict[str, Any]] = []
        pos_c: dict[str, int] = {}
        used_names: set[str] = set()

        for idx, sp in enumerate(sp_list[:24]):
            dpos = assign_pos(sp["macroPos"], pos_c)
            squad.append(make_player(f"{cid}-p{idx+1:02d}", cid, sp["name"], sp["nationality"], dpos, c_cfg["tierScore"], rng, idx < 13))
            used_names.add(sp["name"].lower())

        # Fill missing positions to >= 22 players
        have: dict[str, int] = {}
        for p in squad:
            have[p["position"]] = have.get(p["position"], 0) + 1
        req: dict[str, int] = {}
        for pos in TARGET_SQUAD_POSITIONS:
            req[pos] = req.get(pos, 0) + 1

        next_i = len(squad) + 1
        for pos, cnt in req.items():
            for _ in range(max(0, cnt - have.get(pos, 0))):
                is_for = rng.random() < (0.14 if is_t1 else 0.06)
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
                squad.append(make_player(f"{cid}-p{next_i:02d}", cid, nm, nat, pos, c_cfg["tierScore"], rng, len(squad) < 11))
                next_i += 1

        lineup, bench = pick_lineup(squad)
        total_w = sum(p["wage"] for p in squad)
        rep = c_cfg["rep"]
        budget = max(180_000, int(round((((max(rep - 45, 5)) ** 2) * (1500 if is_t1 else 650)) / 10000) * 10000))
        club_obj: dict[str, Any] = {
            "id": cid, "name": c_cfg["name"], "shortCode": c_cfg["shortCode"],
            "leagueId": lid, "city": c_cfg["city"], "stadiumName": c_cfg["stadium"],
            "stadiumCapacity": c_cfg["capacity"], "primaryColor": c_cfg["primary"],
            "secondaryColor": c_cfg["secondary"], "reputation": rep,
            "budget": budget, "wageBudget": max(8000, int(round((total_w * 1.35) / 500) * 500)),
            "facilities": {
                "stadium": 3 if c_cfg["capacity"] >= 30000 else (2 if c_cfg["capacity"] >= 15000 else 1),
                "training": 4 if rep >= 85 else (3 if rep >= 76 else (2 if rep >= 66 else 1)),
                "academy": 4 if rep >= 85 else (3 if rep >= 76 else (2 if rep >= 65 else 1)),
            },
            "tactics": {"formation": "4-3-3", "mentality": "BAL", "lineup": lineup, "bench": bench},
        }
        if logo_url:
            club_obj["logoUrl"] = logo_url
        clubs.append(club_obj)
        players.extend(squad)

    leagues = [
        {"id": spec["t1"]["id"], "name": spec["t1"]["name"], "country": spec["name"], "tier": 1, "format": "ROUND_ROBIN", "promotionSpots": 0, "relegationSpots": spec["t1"]["releg"]},
        {"id": spec["t2"]["id"], "name": spec["t2"]["name"], "country": spec["name"], "tier": 2, "format": "ROUND_ROBIN", "promotionSpots": spec["t2"]["promo"], "relegationSpots": spec["t2"]["releg"]},
    ]
    print(f"  [{code.upper()}] {spec['name']:<14} clubs={len(clubs):>2} | players={len(players):>4} (real scraped: {real_total})")
    return {"code": code, "country": spec["name"], "leagues": leagues, "clubs": clubs, "players": players}


def main() -> None:
    PACKS_DIR.mkdir(parents=True, exist_ok=True)
    index_entries: list[dict[str, Any]] = []

    # 1) Copy Indonesia pack from existing scraped database.json
    if IDN_DB.exists():
        idn_data = json.loads(IDN_DB.read_text(encoding="utf-8"))
        idn_pack = {
            "code": "idn",
            "country": "Indonesia",
            "leagues": idn_data["leagues"],
            "clubs": idn_data["clubs"],
            "players": idn_data["players"],
        }
        (PACKS_DIR / "idn.json").write_text(json.dumps(idn_pack, ensure_ascii=False), encoding="utf-8")
        index_entries.append({
            "code": "idn", "country": "Indonesia", "file": "/data/packs/idn.json",
            "leagues": len(idn_pack["leagues"]), "clubs": len(idn_pack["clubs"]), "players": len(idn_pack["players"]),
        })
        print(f"  [IDN] Indonesia      clubs={len(idn_pack['clubs']):>2} | players={len(idn_pack['players']):>4} (copied from database.json)")

    # 2) Build remaining 8 ASEAN + East Asia packs
    for spec in COUNTRY_SPECS:
        pack = build_country_pack(spec)
        out_file = PACKS_DIR / f"{spec['code']}.json"
        out_file.write_text(json.dumps(pack, ensure_ascii=False), encoding="utf-8")
        index_entries.append({
            "code": spec["code"], "country": spec["name"], "file": f"/data/packs/{spec['code']}.json",
            "leagues": len(pack["leagues"]), "clubs": len(pack["clubs"]), "players": len(pack["players"]),
        })

    manifest = {
        "version": "2.0.0",
        "season": "2025/2026",
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "packs": index_entries,
    }
    (PACKS_DIR / "index.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    total_c = sum(e["clubs"] for e in index_entries)
    total_p = sum(e["players"] for e in index_entries)
    print("-" * 70)
    print(f"AFC Phase 1 Packs Ready! {len(index_entries)} countries | {len(index_entries)*2} leagues | {total_c} clubs | {total_p} players")


if __name__ == "__main__":
    main()
