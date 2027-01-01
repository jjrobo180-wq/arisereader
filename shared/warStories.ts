// Where things stood, for the History plugins other than World War II (its own are in shared/wartime.ts): each war in
// stretches, end to end, so every day of it can say where things stood; what came before and after; and a question to
// sit with for each front. The day-by-day stories themselves are in shared/wars/*.ts.
import type { Phase } from "./warEngine";

type Story = { phases: Phase[]; before: { title: string; text: string }; after: { title: string; text: string }; prompts: Record<string, string[]> };

export const WW1_STORY: Story = {
  phases: [
    { from: "1914-07-28", to: "1914-09-12", title: "The guns of August", text: "Austria-Hungary attacks Serbia, and within a week Germany, Russia, France and Britain are at war. German armies sweep through Belgium toward Paris until the French and British stop them at the Marne." },
    { from: "1914-09-13", to: "1914-12-31", title: "The race to the sea", text: "Each side tries to get around the other's flank until the trenches run from the North Sea to Switzerland. In the East, Russia has been beaten at Tannenberg. The Ottoman Empire joins Germany's side." },
    { from: "1915-01-01", to: "1915-05-22", title: "Gas, Gallipoli and the Lusitania", text: "Poison gas is used at Ypres, the Allies land at Gallipoli to knock out the Ottomans, and a U-boat sinks the liner Lusitania. The trenches in France barely move." },
    { from: "1915-05-23", to: "1916-02-20", title: "Italy joins, Russia falls back", text: "Italy enters on the Allied side and fights in the Alps. Russia's armies retreat hundreds of miles, Serbia is overrun, and the Allies give up at Gallipoli." },
    { from: "1916-02-21", to: "1916-06-30", title: "Verdun", text: "Germany attacks the French fortress city of Verdun to bleed France white. The fleets meet at Jutland, Ireland rises at Easter, and Russia strikes back in the Brusilov offensive." },
    { from: "1916-07-01", to: "1916-12-31", title: "The Somme", text: "The British and French attack on the Somme. The first day is the bloodiest in the British Army's history, tanks appear in September, and after months the line has moved only a few miles." },
    { from: "1917-01-01", to: "1917-04-05", title: "U-boats and revolution", text: "Germany declares unrestricted submarine war, and its secret offer to Mexico is made public. In Russia, revolution topples the tsar." },
    { from: "1917-04-06", to: "1917-11-06", title: "America joins the war", text: "The United States declares war on Germany and starts building an army. France's spring attack fails and its soldiers mutiny, the British fight in the mud at Passchendaele, and Italy is routed at Caporetto." },
    { from: "1917-11-07", to: "1918-03-20", title: "Russia leaves the war", text: "The Bolsheviks take power in Russia and make peace with Germany at Brest-Litovsk. British forces take Jerusalem. Germany moves its armies west for one last try." },
    { from: "1918-03-21", to: "1918-07-17", title: "Germany's last gamble", text: "Germany's spring offensives break through the Allied lines and reach the Marne again. American troops join the fighting at Cantigny and Belleau Wood, and the attack runs out of strength." },
    { from: "1918-07-18", to: "1918-11-11", title: "The Hundred Days", text: "The Allies strike back and do not stop. Bulgaria, the Ottomans and Austria-Hungary give up, the Kaiser abdicates, and at 11 a.m. on November 11 the guns fall silent." },
  ],
  before: { title: "The road to war", text: "An archduke's murder in Sarajevo on June 28, 1914 sets Europe's alliances moving. In a month, Austria-Hungary, Serbia, Russia, Germany, France and Britain slide toward war." },
  after: { title: "After the armistice", text: "The guns are silent. The peace is made in Paris, and Germany signs the Treaty of Versailles on June 28, 1919, five years to the day after Sarajevo." },
  prompts: {
    west: ["What would you have written home from the trenches that night?", "How do people keep going when the front hasn't moved in months?"],
    east: ["What would you have carried with you if the armies came through your town?", "How would you have felt hearing that the front had moved a hundred miles?"],
    south: ["What would it be like to fight high in the mountains, in the snow?", "How would you have felt hearing this news?"],
    mideast: ["What would surprise you most about fighting so far from home?", "Whose story from this day do you think gets left out most often?"],
    sea: ["Weeks at sea, never knowing when a torpedo might come: how would you have coped?", "What does courage look like when there's nowhere to run?"],
    air: ["Would you have volunteered to fly one of the first warplanes?", "What do you think a pilot thought about before taking off that day?"],
    home: ["What would you have given up at home to help the war effort?", "How would your family's day have changed when this news came?"],
    leaders: ["If you had been in the room, what would you have argued for?", "Which decision made that day still shapes the world now?"],
    any: ["What would you have done that day?", "What do you think people hoped for that night?"],
  },
};

export const CIVIL_WAR_STORY: Story = {
  phases: [
    { from: "1861-04-12", to: "1861-07-21", title: "Fort Sumter and the first battle", text: "Confederate guns fire on Fort Sumter and Lincoln calls for volunteers. Four more states leave the Union, and the rout at Bull Run ends any hope of a short war." },
    { from: "1861-07-22", to: "1862-04-05", title: "Building armies", text: "Both sides raise armies bigger than any America has seen. The Union blockades Southern ports, Grant takes Forts Henry and Donelson, and ironclads fight for the first time." },
    { from: "1862-04-06", to: "1862-09-17", title: "Shiloh to Antietam", text: "The slaughter at Shiloh shocks the country. New Orleans falls, Lee takes command and drives the Union back from Richmond, then invades Maryland. At Antietam, the bloodiest single day in American history, he is stopped." },
    { from: "1862-09-18", to: "1863-04-30", title: "Emancipation", text: "Lincoln announces that enslaved people in the rebelling states will be free, and on January 1, 1863 the Emancipation Proclamation takes effect. The Union loses badly at Fredericksburg, and Grant closes in on Vicksburg." },
    { from: "1863-05-01", to: "1863-07-12", title: "Gettysburg and Vicksburg", text: "Lee wins at Chancellorsville but loses Stonewall Jackson, then invades the North and is beaten at Gettysburg. The next day Vicksburg surrenders, and the Union holds the whole Mississippi." },
    { from: "1863-07-13", to: "1864-05-03", title: "A harder war", text: "Draft riots shake New York and Black soldiers prove themselves at Fort Wagner. The Confederates win at Chickamauga, the Union breaks out at Chattanooga, Lincoln speaks at Gettysburg, and Grant is put in charge of every Union army." },
    { from: "1864-05-04", to: "1864-09-01", title: "Grant against Lee", text: "Grant fights Lee every day from the Wilderness to Cold Harbor and then settles in to besiege Petersburg. Sherman pushes toward Atlanta, and the North grows weary of the war." },
    { from: "1864-09-02", to: "1865-01-31", title: "Atlanta falls, Lincoln wins", text: "Sherman takes Atlanta and marches to the sea, Sheridan wins in the Shenandoah Valley, and Lincoln is re-elected. Congress passes the 13th Amendment to end slavery." },
    { from: "1865-02-01", to: "1865-04-09", title: "The road to Appomattox", text: "Sherman marches through the Carolinas. Petersburg and Richmond fall, and Lee, surrounded, surrenders to Grant at Appomattox Court House." },
    { from: "1865-04-10", to: "1865-05-26", title: "The last surrenders", text: "Lincoln is assassinated five days after Appomattox. The remaining Confederate armies surrender one by one, and Jefferson Davis is captured in Georgia." },
  ],
  before: { title: "The road to war", text: "Abraham Lincoln is elected in November 1860, and over the winter seven Deep South states leave the Union and form the Confederacy. Both sides wait to see who will fire first." },
  after: { title: "After the war", text: "The armies go home. The country begins to rebuild and to decide what freedom will mean for four million people who were enslaved; the 13th Amendment ends slavery in December 1865." },
  prompts: {
    east: ["What would you have written home the night after the battle?", "What do you think a soldier thought about while waiting to march?"],
    west: ["How would you have felt marching hundreds of miles from home?", "What would you have carried in your knapsack?"],
    transmiss: ["What would it be like to fight so far from the big battles, on the frontier?", "Whose story from this day do you think gets left out most often?"],
    sea: ["Would you have served on one of the new ironclad ships?", "What does courage look like when there's nowhere to run?"],
    home: ["How would your family's day have changed when this news came?", "What would you have done to help at home?"],
    freedom: ["What would freedom have meant to you on this day?", "Why is it important to remember the people behind this day?"],
    leaders: ["If you had been in the room, what would you have argued for?", "Which decision made that day still shapes the country now?"],
    any: ["What would you have done that day?", "What do you think people hoped for that night?"],
  },
};

export const KOREA_STORY: Story = {
  phases: [
    { from: "1950-06-25", to: "1950-09-14", title: "Invasion and the Pusan Perimeter", text: "North Korea's army crosses the 38th parallel and takes Seoul in days. The United Nations votes to help the South, but the first American troops are pushed back to a small corner around the port of Pusan." },
    { from: "1950-09-15", to: "1950-10-24", title: "Inchon and the drive north", text: "MacArthur lands behind the enemy at Inchon and Seoul is retaken. UN forces cross the 38th parallel, take Pyongyang and race toward the Chinese border." },
    { from: "1950-10-25", to: "1951-01-24", title: "China enters the war", text: "Hundreds of thousands of Chinese soldiers attack in the mountains. UN forces retreat in bitter cold from the Chosin Reservoir and the Yalu, evacuate by sea at Hungnam, and lose Seoul again." },
    { from: "1951-01-25", to: "1951-07-09", title: "Back to the 38th parallel", text: "General Ridgway's counterattacks push north and retake Seoul. Truman fires MacArthur, China's spring offensives fail, and the front settles near where the war began." },
    { from: "1951-07-10", to: "1952-04-30", title: "Talking and fighting", text: "Truce talks begin at Kaesong and move to Panmunjom, but the fighting goes on for hills with names like Bloody Ridge and Heartbreak Ridge, in trenches like the last war's." },
    { from: "1952-05-01", to: "1953-03-04", title: "The prisoner question", text: "The talks stall over whether prisoners can refuse to go home. The hill battles go on, bombers hit the North's power plants, and Eisenhower is elected promising to go to Korea." },
    { from: "1953-03-05", to: "1953-07-27", title: "The last battles and the armistice", text: "Stalin dies and wounded prisoners are exchanged. China launches one last offensive, and on July 27 the armistice is signed at Panmunjom." },
  ],
  before: { title: "A divided country", text: "Korea is split at the 38th parallel in 1945, the Soviets in the north and the Americans in the south. By 1948 there are two Korean governments, each claiming the whole peninsula." },
  after: { title: "After the armistice", text: "The shooting stops along a demilitarized zone near where it began. Prisoners are exchanged, but no peace treaty is ever signed." },
  prompts: {
    ground: ["How do you keep going on a frozen hill, far from home?", "What do you think the soldiers wrote home about that night?"],
    air: ["What do you think a pilot thought about before taking off that day?", "Would you have volunteered to fly the new jets?"],
    sea: ["What would you have said to your family before shipping out?", "What does courage look like when there's nowhere to run?"],
    civilians: ["What would you have carried with you if you had to leave home that day?", "How do families stay together when a war moves through?"],
    pow: ["How do people keep their hope alive as prisoners?", "What would you want to hear first when you came home?"],
    home: ["How would your family's day have changed when this news came?", "Why do you think this war is sometimes called the forgotten war?"],
    leaders: ["If you had been in the room, what would you have argued for?", "Which decision made that day still shapes the world now?"],
    any: ["What would you have done that day?", "What do you think people hoped for that night?"],
  },
};

export const VIETNAM_STORY: Story = {
  phases: [
    { from: "1955-11-01", to: "1959-12-31", title: "Two Vietnams", text: "After France's defeat, Vietnam is split in two. Ngo Dinh Diem leads the South with American help and cancels the elections meant to unite the country; the North decides to fight for the South." },
    { from: "1960-01-01", to: "1963-11-22", title: "Advisers and the Viet Cong", text: "The Viet Cong grow in the South's villages. President Kennedy sends thousands of American advisers, Buddhist protests shake Saigon, and Diem is killed in a coup weeks before Kennedy is shot." },
    { from: "1963-11-23", to: "1965-03-07", title: "The Gulf of Tonkin", text: "President Johnson takes over. After clashes with North Vietnamese boats in the Gulf of Tonkin, Congress lets him use force, and American planes begin bombing the North." },
    { from: "1965-03-08", to: "1967-12-31", title: "America's war", text: "US Marines land at Da Nang, and by the end of 1967 nearly half a million Americans are in Vietnam. Big battles like the Ia Drang come and go, and the protests at home grow." },
    { from: "1968-01-01", to: "1968-12-31", title: "1968: Tet", text: "The Tet Offensive strikes every city in the South and the siege of Khe Sanh holds the headlines. Johnson says he won't run again, Martin Luther King Jr. and Robert Kennedy are killed, and Nixon is elected." },
    { from: "1969-01-01", to: "1970-12-31", title: "Vietnamization", text: "Nixon begins bringing troops home and handing the fighting to South Vietnam. Ho Chi Minh dies, millions protest, the draft lottery begins, and the move into Cambodia sets off the Kent State shootings." },
    { from: "1971-01-01", to: "1973-03-29", title: "Leaving Vietnam", text: "The Pentagon Papers are published. The North's Easter Offensive is stopped with heavy bombing, the Paris Peace Accords are signed, prisoners of war come home, and the last American combat troops leave." },
    { from: "1973-03-30", to: "1975-04-30", title: "The fall of Saigon", text: "The war goes on between North and South without American troops. Congress cuts aid and Nixon resigns. In the spring of 1975 the South collapses, helicopters lift the last Americans out, and tanks roll into Saigon." },
  ],
  before: { title: "The French war ends", text: "The Viet Minh defeat France at Dien Bien Phu in 1954, and the Geneva conference divides Vietnam at the 17th parallel, with elections promised for 1956." },
  after: { title: "After the war", text: "Vietnam is one country under the North's government. Many who served the South are sent to re-education camps, and hundreds of thousands flee by sea." },
  prompts: {
    south: ["What do you think the soldiers wrote home about that night?", "How do you keep going in the heat and the jungle, far from home?"],
    north: ["What do you think a pilot thought about before taking off that day?", "How do people live with bombs falling night after night?"],
    laos: ["Why do you think this part of the war was kept so quiet?", "Whose story from this day do you think gets left out most often?"],
    sea: ["What would it be like to patrol the rivers day after day?", "What does courage look like when there's nowhere to run?"],
    home: ["If you had been there, would you have marched, or stayed home?", "How would your family's day have changed when this news came?"],
    civilians: ["What would you have carried with you if you had to leave home that day?", "Why is it important to remember the people behind this day?"],
    leaders: ["If you had been in the room, what would you have argued for?", "Which decision made that day still shapes the world now?"],
    any: ["What would you have done that day?", "What do you think people hoped for that night?"],
  },
};
