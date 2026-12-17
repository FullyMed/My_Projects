# TDX data collected on 2026-12-17

Input for updating Taiwan Fare Finder. The app doesn't read this folder, but `scripts/update_stations.py build` makes the app's station list and metro fares from `raw/`. "What the app is missing" below describes the app before that update.

## Files

| File | What's in it |
|---|---|
| `stations.csv` | 549 stations: HSR 12, TRA 245, nine metro systems 292. Chinese and English names, city, coordinates, whether TDX has a price for it, whether the app uses it now |
| `metro_fares.csv` | 18,996 station pairs in nine metro systems: adult, student, child, senior and disabled prices, plus minutes and km where TDX has them |
| `hsr_fares.csv` | All 132 HSR pairs: standard, concession, non-reserved and business prices |
| `raw/*.json.gz` | The original TDX answers, plus the official rail and bus API documents (`swagger_*`) |

TRA prices are only samples, from Taipei (1000), Hualien (7000), Taitung (6000), Yilan (7190) and Pingtung (5000). The full table would be about 60 MB.

System codes: TRTC Taipei Metro, NTMC New Taipei Metro (Circular and Sanying lines), TYMC Taoyuan Airport MRT, TMRT Taichung, KRTC Kaohsiung, KLRT Kaohsiung light rail, NTDLRT Danhai light rail, NTALRT Ankeng light rail, TRTCMG Maokong Gondola.

## What the app is missing

- HSR: Nangang (0990).
- TRA: 241 stations have prices and the app uses 12. Four listed stations have no price: 1001 臺北-環島, 枋野, 潮州基地 and 新馬. Leave them out.
- Metro: every station. That includes the two 2026 openings, the Sanying line (LB01 to LB12, opened 30 June) and Guangci/Fengtian Temple (R01, opened 30 August).

## TDX limits (the app uses the free plan)

Source: https://tdx.transportdata.tw/pricing and the rail API document.

- 5 calls a minute per key, 3 points a month.
- 1 point = 1,500 calls, or 150 MB. Calls and data are both counted. At 105% of the monthly points the key stops working until next month or an upgrade.
- So 3 points is at most 450 MB a month. Downloading all 241 TRA tables (60 MB) every 6 hours, the Worker's current cache time, would be about 7 GB. Once a week is about 260 MB. The Worker's cache is also separate in each Cloudflare location, which adds to this.
- TDX says compressed answers lower the usage. One 248 KB TRA table is 16 KB compressed. We haven't confirmed which size is billed.
- The next plan is 200 points for NT$200 a month, at 5 calls a second.
- Guest mode has no key: browser only, 20 calls a day per IP. The metro data here came from it.

## Credit line TDX asks for

TDX's guide says an app must show 資料介接「交通部TDX平臺」 and the TDX logo (https://tdx.transportdata.tw/images/tdxlogo.png). The app names TDX in its Terms, but the exact line and the logo aren't anywhere in `lib/`. Source: https://motc-ptx.gitbook.io/tdx-xin-shou-zhi-yin/api-shi-yong-shuo-ming/zi-liao-shi-yong-chang-jian-wen-ti

## Traps in the data

- The Taipei Metro price table is 12 MB as JSON. Don't send it to phones as it is.
- Each metro company has its own price table. TDX also documents a one-pair lookup that covers Taipei and New Taipei together (`Rail/ODFare/TRTC_NTMC/{from}/to/{to}`, by station name). It wasn't tested.
- NTMC's table has no prices between the Sanying line and the Circular line.
- An interchange has one ID per line (Taipei Main Station is BL12, R10 and A1). The picker should show it once.
- The same name can mean different places: 市政府 is in both Taipei and Taichung.
- Taipei's child fare is only for children registered in Taipei or New Taipei (`CitizenCode` TPE / NWT).
- Student prices exist only for the Sanying line, the Danhai and Ankeng light rails (all the same as adult, so no discount) and the gondola.
- `FareClass` 8 (group) in the Airport MRT table has prices of NT$2. Don't use it.
- KRTC and KLRT prices carry a source date of 2025-08-05.
- Some English names need cleaning: `Zhongli_Taoyuan`, `Zhongli_Yilan`, and the "Station" / 站 ending on Airport MRT and gondola names.

## Rule changes that affect the app

- TRA youth fare: from 12 January 2027, ages 12 to 18 can get 50%, 70% or 80% of the full price on chosen reserved trains, for trips of 50 km or more, with limited seats. University students already have a similar offer. The app's fixed "85% student" estimate doesn't match this. Source: https://www.cna.com.tw/news/ahel/202612110158.aspx
- HSR student discounts also depend on the train. News sites report 50%, 75% or 88% of full price; the official page couldn't be read.
- YouBike 2.0 is reported as NT$10 per 30 minutes for the first 4 hours, NT$20 up to 8 hours, then NT$40. The free first 30 minutes differs by city and sources disagree, so check each city's official page first.

## TDX news

- 2026-12-17 and 18: maintenance, with new Danhai and Ankeng light rail data. Check those two systems again after the 18th. https://tdx.transportdata.tw/news/detail/d7668baa-2b62-4da8-bbad-eb455cf1708a
- 2026-11-23: Korean name fields changed from `Kr` to `Ko`. The app doesn't use them.
- 2026-10-16: stop-to-stop prices announced for city and intercity buses. https://tdx.transportdata.tw/news/detail/9f3c41ac-a103-4706-aaf5-df132928a20e The public bus document lists only prices by route (`Bus/RouteFare/City/{City}`, `Bus/RouteFare/InterCity`), so the new address still has to be found.
- No shutdown notice for v2 was found.
- Taoyuan Green Line, first 7 stations: aiming for the end of 2026. Not in TDX's system list yet.
