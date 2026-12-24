// Arise Offline AI: flags, which side of the road, and highest points (Dec 24, 2026).
// "what color is the flag of Japan", "which side of the road do they drive on in Ireland", "highest mountain in Peru".
import { findEntity, plainWords, addVocab } from "./fuzzy";
import { DEMONYMS } from "./countries2";

// country | flag | drives on (L = left, R = right) | highest point ("-" when there's no clear one)
const ROWS = `
Afghanistan|black, red and green with a white emblem (the Taliban use a white flag with black writing)|R|Noshaq, 24,580 ft (7,492 m)
Albania|red with a black two-headed eagle|R|Mount Korab, 9,068 ft (2,764 m)
Algeria|green and white halves with a red crescent and star|R|Mount Tahat, 9,541 ft (2,908 m)
Andorra|blue, yellow and red vertical stripes with a coat of arms|R|Coma Pedrosa, 9,665 ft (2,946 m)
Angola|red and black halves with a yellow half gear, machete and star|R|Morro do Moco, 8,596 ft (2,620 m)
Antigua and Barbuda|red with a black, blue and white triangle and a rising yellow sun|L|Mount Obama (Boggy Peak), 1,319 ft (402 m)
Argentina|light blue, white and light blue stripes with a golden Sun of May|R|Aconcagua, 22,838 ft (6,961 m), the highest in the Americas
Armenia|red, blue and orange stripes|R|Mount Aragats, 13,419 ft (4,090 m)
Australia|dark blue with the Union Jack, a large seven-pointed star and the Southern Cross|L|Mount Kosciuszko, 7,310 ft (2,228 m), on the mainland
Austria|red, white and red stripes|R|Grossglockner, 12,461 ft (3,798 m)
Azerbaijan|blue, red and green stripes with a white crescent and star|R|Bazardüzü, 14,652 ft (4,466 m)
Bahamas|aquamarine, gold and aquamarine stripes with a black triangle|L|Mount Alvernia on Cat Island, about 206 ft (63 m)
Bahrain|red with a white band with five points|R|Mountain of Smoke (Jabal ad Dukhan), 443 ft (135 m)
Bangladesh|green with a red circle|L|Saka Haphong, about 3,451 ft (1,052 m), by most measurements
Barbados|blue, gold and blue stripes with a black trident head|L|Mount Hillaby, 1,115 ft (340 m)
Belarus|red and green stripes with a red-and-white pattern by the pole|R|Dzyarzhynskaya Hara, 1,132 ft (345 m)
Belgium|black, yellow and red vertical stripes|R|Signal de Botrange, 2,277 ft (694 m)
Belize|blue with red stripes at top and bottom and a coat of arms in a white circle|R|Doyle's Delight, 3,688 ft (1,124 m)
Benin|green vertical band with yellow and red stripes|R|Mont Sokbaro, 2,159 ft (658 m)
Bhutan|yellow and orange halves with a white dragon|L|Gangkhar Puensum, 24,836 ft (7,570 m), the highest unclimbed mountain
Bolivia|red, yellow and green stripes (with the coat of arms on the state flag)|R|Nevado Sajama, 21,463 ft (6,542 m)
Bosnia and Herzegovina|blue with a yellow triangle and white stars|R|Maglić, 7,828 ft (2,386 m)
Botswana|light blue with a black stripe edged in white|L|-
Brazil|green with a yellow diamond and a blue globe of stars with the motto "Ordem e Progresso"|R|Pico da Neblina, 9,823 ft (2,994 m)
Brunei|yellow with white and black diagonal stripes and a red emblem|L|Bukit Pagon, 6,070 ft (1,850 m)
Bulgaria|white, green and red stripes|R|Musala, 9,596 ft (2,925 m)
Burkina Faso|red and green halves with a yellow star|R|Ténakourou, 2,454 ft (748 m)
Burundi|a white saltire dividing red and green, with three red-and-green stars|R|Mount Heha, 8,760 ft (2,670 m)
Cabo Verde|blue with white and red stripes and a circle of ten yellow stars|R|Pico do Fogo, 9,281 ft (2,829 m)
Cambodia|blue, red and blue stripes with Angkor Wat in white|R|Phnom Aural, 5,948 ft (1,813 m)
Cameroon|green, red and yellow vertical stripes with a yellow star|R|Mount Cameroon, 13,435 ft (4,095 m)
Canada|red and white with a red maple leaf|R|Mount Logan, 19,551 ft (5,959 m)
Central African Republic|blue, white, green and yellow stripes crossed by a red vertical band, with a yellow star|R|Mont Ngaoui, 4,659 ft (1,420 m)
Chad|blue, yellow and red vertical stripes|R|Emi Koussi, 11,204 ft (3,415 m)
Chile|white and red with a blue square holding a white star|R|Ojos del Salado, 22,615 ft (6,893 m), the highest volcano on Earth
China|red with five yellow stars|R|Mount Everest, 29,032 ft (8,849 m), on the border with Nepal
Colombia|yellow (top half), blue and red stripes|R|Pico Cristóbal Colón, about 18,700 ft (5,700 m)
Comoros|yellow, white, red and blue stripes with a green triangle, crescent and stars|R|Mount Karthala, 7,746 ft (2,361 m)
Republic of the Congo|green and red divided by a yellow diagonal stripe|R|Mont Nabemba, 3,343 ft (1,019 m)
Democratic Republic of the Congo|sky blue with a red diagonal stripe edged in yellow and a yellow star|R|Margherita Peak, 16,763 ft (5,109 m)
Costa Rica|blue, white, red (double width), white and blue stripes|R|Cerro Chirripó, 12,533 ft (3,820 m)
Côte d'Ivoire|orange, white and green vertical stripes|R|Mont Nimba, 5,748 ft (1,752 m)
Croatia|red, white and blue stripes with a red-and-white checkered shield|R|Dinara, 6,007 ft (1,831 m)
Cuba|blue and white stripes with a red triangle and white star|R|Pico Turquino, 6,476 ft (1,974 m)
Cyprus|white with a copper-colored map of the island and two olive branches|L|Mount Olympus (Chionistra), 6,401 ft (1,951 m)
Czechia|white and red halves with a blue triangle|R|Sněžka, 5,259 ft (1,603 m)
Denmark|red with a white Nordic cross (the Dannebrog, the oldest national flag still in use)|R|Møllehøj, 561 ft (171 m), in Denmark itself
Djibouti|light blue and green halves with a white triangle and red star|R|Moussa Ali, 6,654 ft (2,028 m)
Dominica|green with a cross of yellow, black and white stripes and a red disc with a parrot|L|Morne Diablotins, 4,747 ft (1,447 m)
Dominican Republic|blue and red squares divided by a white cross with a coat of arms|R|Pico Duarte, 10,164 ft (3,098 m), the highest in the Caribbean
Ecuador|yellow (top half), blue and red stripes with a coat of arms|R|Chimborazo, 20,548 ft (6,263 m); its summit is the farthest point from Earth's center
Egypt|red, white and black stripes with a golden eagle|R|Mount Catherine, 8,668 ft (2,642 m)
El Salvador|blue, white and blue stripes with a coat of arms|R|Cerro El Pital, 8,957 ft (2,730 m)
Equatorial Guinea|green, white and red stripes with a blue triangle and a coat of arms|R|Pico Basilé, 9,878 ft (3,011 m)
Eritrea|a red triangle dividing green and blue, with a gold olive wreath|R|Emba Soira, 9,902 ft (3,018 m)
Estonia|blue, black and white stripes|R|Suur Munamägi, 1,040 ft (318 m)
Eswatini|blue, yellow and red stripes with a black-and-white shield and spears|L|Emlembe, 6,109 ft (1,862 m)
Ethiopia|green, yellow and red stripes with a blue disc and yellow star|R|Ras Dashen, 14,928 ft (4,550 m)
Fiji|light blue with the Union Jack and a coat of arms|L|Mount Tomanivi, 4,341 ft (1,324 m)
Finland|white with a blue Nordic cross|R|Halti, 4,357 ft (1,328 m) on the Finnish side
France|blue, white and red vertical stripes (the Tricolore)|R|Mont Blanc, 15,774 ft (4,808 m)
Gabon|green, yellow and blue stripes|R|Mont Bengoué, 3,510 ft (1,070 m)
Gambia|red, blue and green stripes separated by thin white stripes|R|an unnamed point about 174 ft (53 m)
Georgia|white with a red cross and four small red crosses|R|Shkhara, 17,040 ft (5,193 m)
Germany|black, red and gold stripes|R|Zugspitze, 9,718 ft (2,962 m)
Ghana|red, gold and green stripes with a black star|R|Mount Afadja, 2,904 ft (885 m)
Greece|nine blue and white stripes with a white cross on blue|R|Mount Olympus, 9,570 ft (2,917 m)
Grenada|red border with yellow and green triangles, seven stars and a nutmeg|L|Mount St. Catherine, 2,756 ft (840 m)
Guatemala|light blue, white and light blue vertical stripes with a coat of arms and quetzal bird|R|Volcán Tajumulco, 13,845 ft (4,220 m), the highest in Central America
Guinea|red, yellow and green vertical stripes|R|Mont Nimba, 5,748 ft (1,752 m)
Guinea-Bissau|a red vertical band with a black star, and yellow and green stripes|R|an unnamed point about 984 ft (300 m)
Guyana|green with a white-edged yellow arrowhead and a black-edged red triangle|L|Mount Roraima, 9,222 ft (2,810 m)
Haiti|blue and red halves with a coat of arms|R|Pic la Selle, 8,793 ft (2,680 m)
Honduras|blue, white and blue stripes with five blue stars|R|Cerro Las Minas, 9,347 ft (2,849 m)
Hungary|red, white and green stripes|R|Kékes, 3,327 ft (1,014 m)
Iceland|blue with a red Nordic cross edged in white|R|Hvannadalshnúkur, 6,923 ft (2,110 m)
India|saffron, white and green stripes with a blue wheel (the Ashoka Chakra)|L|Kangchenjunga, 28,169 ft (8,586 m)
Indonesia|red and white halves|L|Puncak Jaya, 16,024 ft (4,884 m)
Iran|green, white and red stripes with a red emblem|R|Mount Damavand, 18,406 ft (5,610 m)
Iraq|red, white and black stripes with green writing ("God is great")|R|Cheekha Dar, 11,847 ft (3,611 m)
Ireland|green, white and orange vertical stripes|L|Carrauntoohil, 3,407 ft (1,039 m)
Israel|white with two blue stripes and a blue Star of David|R|Mount Meron, 3,963 ft (1,208 m)
Italy|green, white and red vertical stripes|R|Mont Blanc (Monte Bianco), on the border with France
Jamaica|a gold diagonal cross with green and black triangles|L|Blue Mountain Peak, 7,402 ft (2,256 m)
Japan|white with a red circle (the Hinomaru)|L|Mount Fuji, 12,388 ft (3,776 m)
Jordan|black, white and green stripes with a red triangle and a white star|R|Jabal Umm al Dami, 6,083 ft (1,854 m)
Kazakhstan|sky blue with a golden sun, eagle and pattern|R|Khan Tengri, about 22,999 ft (7,010 m) with its ice cap
Kenya|black, red and green stripes edged in white with a Maasai shield and spears|L|Mount Kenya, 17,057 ft (5,199 m)
Kiribati|red top with a frigatebird over a rising sun, and blue and white waves|L|a point on Banaba island, about 266 ft (81 m)
North Korea|blue, red and blue stripes edged in white, with a red star in a white circle|R|Paektu Mountain, 9,003 ft (2,744 m)
South Korea|white with a red-and-blue taegeuk circle and four black trigrams|R|Hallasan, 6,388 ft (1,947 m)
Kosovo|blue with a gold map of Kosovo and six white stars|R|Gjeravica (Đeravica), 8,714 ft (2,656 m)
Kuwait|green, white and red stripes with a black trapezoid|R|Mutla Ridge, about 1,004 ft (306 m)
Kyrgyzstan|red with a yellow sun and a yurt crown|R|Jengish Chokusu (Victory Peak), 24,406 ft (7,439 m)
Laos|red, blue (double) and red stripes with a white circle|R|Phou Bia, 9,245 ft (2,818 m)
Latvia|dark red with a white stripe|R|Gaiziņkalns, 1,023 ft (312 m)
Lebanon|red, white and red stripes with a green cedar tree|R|Qurnat as Sawda', 10,131 ft (3,088 m)
Lesotho|blue, white and green stripes with a black hat (mokorotlo)|L|Thabana Ntlenyana, 11,424 ft (3,482 m), the highest in southern Africa
Liberia|eleven red and white stripes with a white star on a blue square|R|Mount Wuteve, 4,724 ft (1,440 m)
Libya|red, black (double) and green stripes with a white crescent and star|R|Bikku Bitti, 7,438 ft (2,267 m)
Liechtenstein|blue and red halves with a gold crown|R|Grauspitz, 8,527 ft (2,599 m)
Lithuania|yellow, green and red stripes|R|Aukštojas Hill, 965 ft (294 m)
Luxembourg|red, white and light blue stripes|R|Kneiff, 1,834 ft (560 m)
Madagascar|a white vertical band with red and green stripes|R|Maromokotro, 9,436 ft (2,876 m)
Malawi|black, red and green stripes with a red rising sun|L|Sapitwa Peak (Mount Mulanje), 9,849 ft (3,002 m)
Malaysia|14 red and white stripes with a yellow crescent and star on blue|L|Mount Kinabalu, 13,435 ft (4,095 m)
Maldives|red with a green rectangle and a white crescent|L|an unnamed point about 8 ft (2.4 m), the lowest high point of any country
Mali|green, gold and red vertical stripes|R|Hombori Tondo, 3,789 ft (1,155 m)
Malta|white and red halves with the George Cross in the corner|L|Ta' Dmejrek, 830 ft (253 m)
Marshall Islands|blue with orange and white diagonal stripes and a white star|R|an unnamed point on Likiep, about 33 ft (10 m)
Mauritania|green with a gold crescent and star and red stripes at top and bottom|R|Kediet ej Jill, 3,002 ft (915 m)
Mauritius|red, blue, yellow and green stripes|L|Piton de la Petite Rivière Noire, 2,717 ft (828 m)
Mexico|green, white and red vertical stripes with an eagle eating a snake on a cactus|R|Pico de Orizaba (Citlaltépetl), 18,491 ft (5,636 m)
Micronesia|light blue with four white stars|R|Mount Nanlaud on Pohnpei, about 2,566 ft (782 m)
Moldova|blue, yellow and red vertical stripes with an eagle|R|Bălănești Hill, 1,407 ft (429 m)
Monaco|red and white halves|R|Chemin des Révoires, 532 ft (162 m)
Mongolia|red, blue and red vertical stripes with a yellow Soyombo symbol|R|Khüiten Peak, 14,350 ft (4,374 m)
Montenegro|red with a gold border and a gold two-headed eagle|R|Zla Kolata, 8,343 ft (2,534 m)
Morocco|red with a green five-pointed star|R|Toubkal, 13,671 ft (4,167 m)
Mozambique|green, black and yellow stripes with a red triangle holding a star, book, hoe and rifle|L|Monte Binga, 7,992 ft (2,436 m)
Myanmar|yellow, green and red stripes with a white star|R|Hkakabo Razi, about 19,295 ft (5,881 m)
Namibia|a red diagonal stripe edged in white, with blue and green triangles and a gold sun|L|Königstein on the Brandberg, 8,550 ft (2,606 m)
Nauru|blue with a thin yellow stripe and a white 12-pointed star|L|Command Ridge, about 233 ft (71 m)
Nepal|two stacked red triangles with a blue border, a moon and a sun (the only non-rectangular national flag)|L|Mount Everest, 29,032 ft (8,849 m), the highest on Earth
Netherlands|red, white and blue stripes|R|Mount Scenery on Saba, 2,910 ft (887 m); Vaalserberg, 1,059 ft (323 m), in the European part
New Zealand|dark blue with the Union Jack and four red stars of the Southern Cross|L|Aoraki/Mount Cook, 12,218 ft (3,724 m)
Nicaragua|blue, white and blue stripes with a coat of arms|R|Mogotón, 6,946 ft (2,117 m)
Niger|orange, white and green stripes with an orange circle|R|Mont Idoukal-n-Taghès, 6,634 ft (2,022 m)
Nigeria|green, white and green vertical stripes|R|Chappal Waddi, 7,936 ft (2,419 m)
North Macedonia|red with a yellow sun and eight rays|R|Mount Korab, 9,068 ft (2,764 m)
Norway|red with a blue Nordic cross edged in white|R|Galdhøpiggen, 8,100 ft (2,469 m)
Oman|white, red and green stripes with a red band and the national emblem|R|Jebel Shams, 9,856 ft (3,004 m)
Pakistan|green with a white crescent and star and a white band by the pole|L|K2, 28,251 ft (8,611 m), the second-highest mountain on Earth
Palau|light blue with a yellow circle (the moon)|R|Mount Ngerchelchuus, 794 ft (242 m)
Palestine|black, white and green stripes with a red triangle|R|Mount Nabi Yunis, about 3,380 ft (1,030 m)
Panama|four quarters: white with a blue star, red, blue, and white with a red star|R|Volcán Barú, 11,401 ft (3,475 m)
Papua New Guinea|red and black halves split diagonally, with a yellow bird-of-paradise and the Southern Cross|L|Mount Wilhelm, 14,793 ft (4,509 m)
Paraguay|red, white and blue stripes with an emblem (different on each side)|R|Cerro Tres Kandú, 2,762 ft (842 m)
Peru|red, white and red vertical stripes|R|Huascarán, 22,205 ft (6,768 m)
Philippines|blue and red stripes with a white triangle, a gold sun and three stars|R|Mount Apo, 9,692 ft (2,954 m)
Poland|white and red halves|R|Rysy, 8,199 ft (2,499 m)
Portugal|green and red with an armillary sphere and shield|R|Mount Pico in the Azores, 7,713 ft (2,351 m)
Qatar|maroon with a white serrated band|R|Qurayn Abu al Bawl, 338 ft (103 m)
Romania|blue, yellow and red vertical stripes|R|Moldoveanu, 8,346 ft (2,544 m)
Russia|white, blue and red stripes|R|Mount Elbrus, 18,510 ft (5,642 m), the highest in Europe
Rwanda|blue, yellow and green stripes with a yellow sun|R|Mount Karisimbi, 14,787 ft (4,507 m)
Saint Kitts and Nevis|a black diagonal stripe edged in yellow, with green and red triangles and two white stars|L|Mount Liamuiga, 3,792 ft (1,156 m)
Saint Lucia|light blue with black, white and yellow triangles (the Pitons)|L|Mount Gimie, 3,117 ft (950 m)
Saint Vincent and the Grenadines|blue, gold and green vertical stripes with three green diamonds|L|La Soufrière, 4,048 ft (1,234 m)
Samoa|red with a blue rectangle holding the Southern Cross in white|L|Mount Silisili, 6,096 ft (1,858 m)
San Marino|white and light blue halves with a coat of arms|R|Monte Titano, 2,425 ft (739 m)
São Tomé and Príncipe|green, yellow and green stripes with a red triangle and two black stars|R|Pico de São Tomé, 6,640 ft (2,024 m)
Saudi Arabia|green with white Arabic writing (the Shahada) and a sword|R|Jabal Sawda, about 10,279 ft (3,133 m)
Senegal|green, yellow and red vertical stripes with a green star|R|an unnamed point near Népen Diakha, 1,906 ft (581 m)
Serbia|red, blue and white stripes with a coat of arms|R|Midžor, 7,116 ft (2,169 m)
Seychelles|five rays of blue, yellow, red, white and green|L|Morne Seychellois, 2,969 ft (905 m)
Sierra Leone|green, white and blue stripes|R|Mount Bintumani, 6,391 ft (1,948 m)
Singapore|red and white halves with a white crescent and five stars|L|Bukit Timah Hill, 538 ft (164 m)
Slovakia|white, blue and red stripes with a coat of arms (a double cross)|R|Gerlachovský štít, 8,711 ft (2,655 m)
Slovenia|white, blue and red stripes with a coat of arms (Mount Triglav)|R|Triglav, 9,396 ft (2,864 m)
Solomon Islands|blue and green triangles divided by a yellow stripe, with five white stars|L|Mount Popomanaseu, 7,661 ft (2,335 m)
Somalia|light blue with a white star|R|Shimbiris, 7,927 ft (2,416 m)
South Africa|a green Y shape edged in white and gold, with red, blue and black|L|Mafadi, 11,320 ft (3,450 m)
South Sudan|black, red and green stripes edged in white, with a blue triangle and a gold star|R|Mount Kinyeti, 10,456 ft (3,187 m)
Spain|red, yellow (double) and red stripes with a coat of arms|R|Mount Teide on Tenerife, 12,198 ft (3,718 m)
Sri Lanka|a gold lion holding a sword on maroon, with green and orange stripes|L|Pidurutalagala, 8,281 ft (2,524 m)
Sudan|red, white and black stripes with a green triangle|R|Deriba Caldera in the Marrah Mountains, about 9,980 ft (3,042 m)
Suriname|green, white, red (double), white and green stripes with a yellow star|L|Julianatop, 4,035 ft (1,230 m)
Sweden|blue with a yellow Nordic cross|R|Kebnekaise, about 6,860 ft (2,091 m)
Switzerland|red square with a white cross|R|Dufourspitze (Monte Rosa), 15,203 ft (4,634 m)
Syria|green, white and black stripes with three red stars (adopted 2025)|R|Mount Hermon, 9,232 ft (2,814 m)
Taiwan|red with a blue rectangle holding a white sun|R|Yushan (Jade Mountain), 12,966 ft (3,952 m)
Tajikistan|red, white (double) and green stripes with a gold crown and seven stars|R|Ismoil Somoni Peak, 24,590 ft (7,495 m)
Tanzania|green and blue triangles divided by a black stripe edged in yellow|L|Mount Kilimanjaro, 19,341 ft (5,895 m), the highest in Africa
Thailand|red, white, blue (double), white and red stripes|L|Doi Inthanon, 8,415 ft (2,565 m)
Timor-Leste|red with a yellow and a black triangle and a white star|L|Tatamailau (Mount Ramelau), 9,721 ft (2,963 m)
Togo|five green and yellow stripes with a red square and white star|R|Mont Agou, 3,235 ft (986 m)
Tonga|red with a white rectangle holding a red cross|L|Kao, 3,389 ft (1,033 m)
Trinidad and Tobago|red with a black diagonal stripe edged in white|L|El Cerro del Aripo, 3,084 ft (940 m)
Tunisia|red with a white circle holding a red crescent and star|R|Jebel ech Chambi, 5,066 ft (1,544 m)
Turkey|red with a white crescent and star|R|Mount Ararat, 16,854 ft (5,137 m)
Turkmenistan|green with a red carpet-pattern band, a crescent and five stars|R|Aýrybaba, 10,299 ft (3,139 m)
Tuvalu|light blue with the Union Jack and nine yellow stars|L|a point on Niulakita, about 15 ft (4.6 m)
Uganda|black, yellow and red stripes (twice) with a crested crane in a white circle|L|Margherita Peak, 16,763 ft (5,109 m)
Ukraine|blue and yellow halves|R|Hoverla, 6,762 ft (2,061 m)
United Arab Emirates|green, white and black stripes with a red vertical band|R|Jebel Jais, 6,345 ft (1,934 m)
United Kingdom|the Union Jack: red and white crosses on blue|L|Ben Nevis in Scotland, 4,413 ft (1,345 m)
United States|13 red and white stripes with 50 white stars on blue|R|Denali in Alaska, 20,310 ft (6,190 m), the highest in North America
Uruguay|nine white and blue stripes with a golden Sun of May|R|Cerro Catedral, 1,686 ft (514 m)
Uzbekistan|blue, white and green stripes edged in red, with a crescent and 12 stars|R|Khazret Sultan, 15,233 ft (4,643 m)
Vanuatu|red and green with a black triangle edged in yellow and a boar's tusk|R|Mount Tabwemasana, 6,165 ft (1,879 m)
Vatican City|yellow and white halves with crossed keys and the papal tiara|R|Vatican Hill, about 246 ft (75 m)
Venezuela|yellow, blue and red stripes with an arc of eight white stars|R|Pico Bolívar, 16,332 ft (4,978 m)
Vietnam|red with a yellow star|R|Fansipan, 10,312 ft (3,143 m)
Yemen|red, white and black stripes|R|Jabal An-Nabi Shu'ayb, 12,028 ft (3,666 m)
Zambia|green with an orange eagle and red, black and orange stripes|L|Mafinga Central, 7,710 ft (2,350 m)
Zimbabwe|green, gold, red and black stripes with a white triangle, a red star and the Zimbabwe Bird|L|Mount Nyangani, 7,513 ft (2,290 m)
England|a red cross (St George's cross) on white|L|Scafell Pike, 3,209 ft (978 m)
Scotland|a white saltire (St Andrew's cross) on blue|L|Ben Nevis, 4,413 ft (1,345 m)
Wales|white and green halves with a red dragon|L|Yr Wyddfa (Snowdon), 3,560 ft (1,085 m)
Northern Ireland|the Union Jack is the official flag|L|Slieve Donard, 2,790 ft (850 m)
Puerto Rico|five red and white stripes with a white star on a blue triangle|R|Cerro de Punta, 4,390 ft (1,338 m)
Greenland|white and red halves with a circle in the opposite colors|R|Gunnbjørn Fjeld, 12,119 ft (3,694 m)
`.trim().split("\n").map((l) => { const [name, flag, drive, high] = l.split("|"); return { name, flag, drive, high }; });

const ALIASES: Record<string, string[]> = { "United States": ["usa", "us", "america", "united states of america"], "United Kingdom": ["uk", "britain", "great britain"], "Czechia": ["czech republic"], "Côte d'Ivoire": ["ivory coast"], "Eswatini": ["swaziland"], "Myanmar": ["burma"], "Timor-Leste": ["east timor"], "Cabo Verde": ["cape verde"], "Netherlands": ["holland"] };
addVocab(() => ROWS);
export const countries3Count = () => ROWS.length + ROWS.filter((r) => r.high !== "-").length;

export function countries3Answer(q: string): string | null {
  const t = plainWords(q).join(" ");
  const flag = /\bflag\b/.test(t), drive = /\b(drive|driving|side of the road|left side|right side|drive on)\b/.test(t), high = /\b(highest|tallest) (point|mountain|peak|place)\b|\bhighest elevation\b/.test(t);
  if ((!flag && !drive && !high) || /\b(word for|how do you say|translate|in (spanish|french|german|italian|portuguese|japanese|chinese|mandarin|korean|russian|arabic|hindi|dutch|swedish|polish|turkish|indonesian|vietnamese|greek|swahili))\b/.test(t)) return null;
  const demo = DEMONYMS.find(([d]) => new RegExp(`\\b${d.toLowerCase()}\\b`).test(t));
  const c = findEntity(q, ROWS, (x) => [x.name, ...(ALIASES[x.name] ?? [])].filter((n) => n.length >= 2), 6) ?? (demo ? ROWS.find((r) => r.name === demo[1]) ?? null : null);
  if (!c) return null;
  const nm = /^(United|Netherlands|Bahamas|Gambia|Philippines|Maldives|Marshall|Solomon|Central|Dominican|Czech|Republic|Democratic)/.test(c.name) ? `the ${c.name}` : c.name;
  if (flag) return `The flag of ${nm}: ${c.flag}.`;
  if (drive) return `In ${nm}, people drive on the ${c.drive === "L" ? "left" : "right"}.`;
  if (c.high === "-") return null;
  return `The highest point in ${nm} is ${c.high}.`;
}
