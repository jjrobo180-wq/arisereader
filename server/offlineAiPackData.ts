// Arise Offline AI's knowledge pack, the part that ships with the server (server/offlineAi.ts serves it at
// GET /api/offline-ai/pack). Editing this file and deploying the server puts new knowledge and news on every phone
// the next time it's online, with no app build: it's data (Q&A lines and dated news), read by code the app has.
// Keep news neutral and checked against a reliable source. Q&A lines use the same format as shared/offlineAi/qa.ts.

// year|month|what happened (newest last). Checked against CNN's "2026 in review" (Dec 18, 2026).
export const PACK_NEWS = `
2026|8|A 7.4-magnitude earthquake struck Colombia on August 10, killing at least 335 people.
2026|8|A landslide on the Nepal–China border on August 26 caused flash floods that killed more than 1,300 people.
2026|9|Elena Rybakina and Alexander Zverev won the US Open tennis titles (the tournament ended September 13).
2026|9|Diesel fuel topped $6 a gallon in the US for the first time on September 11.
2026|9|Morocco's king named Fatima Ezzahra El Mansouri the country's first woman prime minister on September 29.
2026|10|Navi Pillay, the former UN human rights chief, won the Nobel Peace Prize.
2026|10|Pope Leo XIV recovered from surgery to remove a lung nodule (the Vatican said on October 13).
2026|10|Lula da Silva was reelected to a fourth term as Brazil's president on October 25.
2026|10|A high-speed train crash south of Madrid on October 25 killed at least 68 people.
2026|10|The Milwaukee Brewers won the World Series over the Tampa Bay Rays on October 28.
2026|10|The Golden State Valkyries won the WNBA championship on October 31.
2026|11|Kimi Antonelli clinched the Formula 1 world title in Mexico City on November 1, the youngest champion ever.
2026|11|Nvidia CEO Jensen Huang resigned on November 12.
2026|11|All US flights were grounded for hours on November 13 after a systems failure.
2026|12|Benjamin Netanyahu was ousted as Israel's prime minister on December 10 after losing a confidence vote to Gadi Eisenkot.
2026|12|Ohio State's Jeremiah Smith won the Heisman Trophy on December 12.
2026|12|Russia and Ukraine began their largest prisoner exchange of the war on December 15.
2026|12|UK Prime Minister Andy Burnham announced plans on December 17 to replace the House of Lords with an elected senate.
`;

export const PACK_QA = `
# Late 2026, from the server's knowledge pack
heisman 2026 ; who won heisman => Ohio State receiver Jeremiah Smith won the 2026 Heisman Trophy on December 12.
wnba champion 2026 ; who won wnba => The Golden State Valkyries won the 2026 WNBA championship on October 31.
us open 2026 tennis ; who won us open => Elena Rybakina and Alexander Zverev won the 2026 US Open singles titles.
nobel peace prize 2026 => Navi Pillay, the former UN High Commissioner for Human Rights, won the 2026 Nobel Peace Prize.
israel prime minister ; prime minister of israel => Benjamin Netanyahu lost a confidence vote to Gadi Eisenkot on December 10, 2026, and Eisenkot moved to form a new government. Switch to Online for the latest.
brazil president ; president of brazil => Luiz Inácio Lula da Silva, reelected to a fourth term on October 25, 2026.
`;
