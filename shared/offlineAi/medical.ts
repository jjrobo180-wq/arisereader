// Arise Offline AI: health conditions and common medicines (Dec 24, 2026). General information only, in plain words,
// never doses: every answer about medicine points to the label, a pharmacist or a doctor. Emergencies say 911.
import { findEntity, addVocab } from "./fuzzy";

// Condition | other names | what it is | common signs | usual care | get help when
const CONDITIONS = `
acne|pimples, zits|a skin condition where hair follicles clog with oil and dead skin|pimples, blackheads and whiteheads, usually on the face, chest and back|gentle washing, benzoyl peroxide or salicylic acid products, and not picking; a doctor can prescribe stronger treatments|it's severe, painful, scarring or not improving after a few months of over-the-counter care
eczema|atopic dermatitis|a long-lasting skin condition that makes skin dry, itchy and inflamed|dry, itchy, red or rough patches, often in skin folds|fragrance-free moisturizer several times a day, mild soap, short lukewarm baths, and anti-itch or prescription creams|it's infected (oozing, crusting, fever), very widespread, or keeps you up at night
psoriasis|plaque psoriasis|an immune condition that speeds up skin cell growth, causing thick patches|raised red patches with silvery scales, often on elbows, knees and scalp|moisturizers, medicated creams, light therapy, and prescription pills or injections for severe cases|patches spread, joints hurt or swell, or it affects daily life
rosacea|adult acne|a skin condition causing redness and visible blood vessels on the face|facial flushing, redness, small bumps and visible veins|avoiding triggers (sun, heat, spicy food, alcohol), gentle skincare and prescription creams|it affects the eyes or gets worse
hives|urticaria|raised, itchy welts on the skin, often from an allergic reaction|itchy red or skin-colored welts that come and go|antihistamines, cool compresses and avoiding the trigger|there's trouble breathing or swelling of the lips, tongue or throat (call 911)
shingles|herpes zoster|a painful rash caused by the chickenpox virus waking up again later in life|burning pain, then a blistering rash in a band on one side of the body|antiviral medicine started early, pain relief, and keeping the rash covered; a vaccine (Shingrix) helps prevent it for adults 50+|you suspect it (antivirals work best within 3 days), or it's near the eye
cold sore|fever blister, oral herpes|small blisters on or around the lips caused by the herpes simplex virus|tingling, then painful fluid-filled blisters that crust over|they heal in 1 to 2 weeks; antiviral creams or pills can shorten them|they're frequent, very large, near the eyes, or you have a weak immune system
athlete's foot|tinea pedis|a fungal infection of the skin on the feet|itchy, scaly, cracked skin between the toes|over-the-counter antifungal cream or powder, and keeping feet dry|it spreads, doesn't improve in 2 weeks, or you have diabetes
ringworm|tinea|a fungal skin infection (not a worm)|a round, red, itchy patch with a clearer center|antifungal cream for 2 to 4 weeks|it's on the scalp, very widespread or not getting better
lice|head lice|tiny insects that live in hair and feed on the scalp|itchy scalp, and lice or tiny eggs (nits) stuck near the roots|lice shampoo or lotion following the label, plus combing with a fine-toothed nit comb|treatments don't work after two tries
dandruff|seborrheic dermatitis|flaking of the scalp skin|white or yellow flakes, an itchy scalp|shampoos with zinc pyrithione, selenium sulfide or ketoconazole|it's red, painful or spreading
warts|common warts|small rough skin growths caused by HPV|rough bumps, often on hands or feet|over-the-counter salicylic acid or freezing kits; many go away on their own|they change, bleed, hurt, or are on the face or genitals
sunburn|sun burn|skin damage from too much ultraviolet light|red, hot, painful skin, sometimes blisters|cool showers, aloe or moisturizer, water and shade|blisters cover a large area, or there's fever, chills or confusion
heat exhaustion|overheating|the body overheating from heat and fluid loss|heavy sweating, weakness, dizziness, nausea, headache, cool clammy skin|move somewhere cool, sip water, loosen clothes and use cool cloths|symptoms get worse or last over an hour, or there's confusion or a very high temperature (that may be heatstroke: call 911)
heatstroke|heat stroke|a life-threatening rise in body temperature|a temperature of 103°F or higher, confusion, hot red skin, fast pulse, passing out|call 911, move them somewhere cool and cool them with water and fanning while you wait|always: it's an emergency
hypothermia|too cold|a dangerous drop in body temperature|shivering, confusion, slurred speech, drowsiness|get somewhere warm, remove wet clothes, warm the body center with blankets|always for anything beyond mild shivering: call 911
frostbite|frost bite|freezing of the skin and tissue|numb, white or grayish-yellow, hard or waxy skin|get warm, soak the area in warm (not hot) water, don't rub it|skin stays numb, blisters or turns dark
dehydration|dehydrated|not having enough fluid in the body|thirst, dark pee, dry mouth, tiredness, dizziness|drink water or an oral rehydration drink|there's confusion, fainting, no pee in 8 hours, or a baby with fewer wet diapers
food poisoning|stomach bug from food|illness from food with germs or toxins|nausea, vomiting, diarrhea and cramps, starting hours after eating|rest and small sips of fluids; most cases pass in 1 to 3 days|there's blood in stool, a high fever, signs of dehydration, or it lasts over 3 days
stomach flu|gastroenteritis, norovirus|an infection of the gut, usually viral (often norovirus)|vomiting, diarrhea, cramps, sometimes fever|fluids in small sips, rest, bland food when ready; wash hands well|you can't keep fluids down, there's blood, or signs of dehydration
constipation|backed up|having fewer or harder bowel movements than normal|fewer than 3 bowel movements a week, hard stools, straining|more fiber, water and activity; over-the-counter fiber or stool softeners|there's blood, severe pain, weight loss, or it lasts over 3 weeks
diarrhea|loose stools|loose, watery stools three or more times a day|watery stools, cramps, urgency|fluids with salts and sugar, bland foods; it usually passes in a few days|it lasts more than 2 days (1 day for kids), there's blood, high fever or dehydration
irritable bowel syndrome|ibs|a common gut disorder affecting how the bowel works|belly pain, bloating, and diarrhea, constipation or both|diet changes (like a low-FODMAP plan), fiber, stress management and medicine|there's weight loss, blood, anemia or symptoms that wake you at night
acid reflux|gerd, heartburn|stomach acid flowing back into the esophagus|burning chest pain after eating, sour taste, cough|smaller meals, not lying down after eating, avoiding triggers, and antacids or acid reducers|it happens twice a week or more, or there's trouble swallowing or weight loss
ulcer|stomach ulcer, peptic ulcer|a sore in the lining of the stomach or small intestine|burning stomach pain, bloating, nausea|acid-reducing medicine and antibiotics if caused by H. pylori bacteria; avoid NSAIDs|there's black or bloody stool, vomiting blood, or sudden severe pain (emergency)
gallstones|gallbladder attack|hard deposits that form in the gallbladder|sudden pain in the upper right belly, often after fatty meals, sometimes nausea|a doctor may suggest diet changes or surgery to remove the gallbladder|pain lasts several hours, or there's fever or yellow skin
appendicitis|appendix pain|inflammation of the appendix|pain that starts near the belly button and moves to the lower right, fever, nausea|it usually needs surgery|you suspect it: go to the ER
hemorrhoids|piles|swollen veins in the lower rectum or anus|itching, discomfort, bright red blood on toilet paper|fiber, water, not straining, warm baths and over-the-counter creams|bleeding is heavy, or doesn't improve in a week
lactose intolerance|dairy intolerance|trouble digesting lactose, the sugar in milk|bloating, gas, cramps or diarrhea after dairy|lactose-free products, smaller amounts, or lactase pills|symptoms are severe or you're unsure of the cause
celiac disease|gluten intolerance|an immune reaction to gluten that damages the small intestine|diarrhea, bloating, weight loss, tiredness, anemia|a strict lifelong gluten-free diet|you suspect it: get tested before going gluten-free
diabetes type 2|type 2 diabetes|a condition where the body doesn't use insulin well, so blood sugar runs high|thirst, frequent peeing, tiredness, blurry vision, slow-healing sores (or no signs at first)|healthy eating, activity, weight loss if needed, and medicines like metformin or insulin|blood sugar is very high or low, or you feel very sick
diabetes type 1|type 1 diabetes|an autoimmune condition where the pancreas makes little or no insulin|thirst, frequent peeing, weight loss, tiredness|insulin every day, blood sugar checks and carb counting|there's vomiting, fruity breath or confusion (possible ketoacidosis: emergency)
prediabetes|borderline diabetes|blood sugar higher than normal but not yet diabetes|usually none|more activity, weight loss of 5–7% and healthier eating can often reverse it|your doctor recommends follow-up tests
high blood pressure|hypertension|blood pushing too hard against artery walls|usually no signs, which is why it's called the silent killer|less salt, exercise, healthy weight, less alcohol, and medicine if needed|a reading is 180/120 or higher, especially with chest pain, vision changes or weakness (call 911)
low blood pressure|hypotension|blood pressure lower than normal|dizziness, lightheadedness, fainting, blurry vision|stand up slowly, drink fluids, and talk to a doctor about the cause|you faint, or it comes with chest pain or confusion
high cholesterol|hyperlipidemia|too much cholesterol (especially LDL) in the blood|no signs; found with a blood test|diet changes, exercise, weight loss and medicines like statins|your doctor recommends it, especially with heart disease in the family
heart disease|coronary artery disease|narrowing of the heart's arteries from plaque buildup|chest pain or pressure, shortness of breath, tiredness, or none until a heart attack|healthy diet, exercise, not smoking, and medicines or procedures|there's chest pain (call 911 if it's sudden or severe)
heart failure|congestive heart failure|the heart not pumping as well as it should|shortness of breath, swollen legs, tiredness, weight gain from fluid|medicines, less salt, monitoring weight and sometimes devices|breathing gets worse suddenly, or weight jumps 2–3 lb in a day
atrial fibrillation|afib|an irregular, often fast heartbeat|fluttering heartbeat, tiredness, dizziness, shortness of breath|medicines to control rate and rhythm, blood thinners to prevent stroke, or procedures|there's chest pain, fainting or stroke signs (call 911)
stroke|brain attack|blood flow to part of the brain is blocked or a vessel bursts|BE FAST: balance loss, eye trouble, face drooping, arm weakness, speech trouble|emergency treatment; every minute matters|always: call 911 right away
heart attack|myocardial infarction|blood flow to part of the heart is blocked|chest pain or pressure, pain in arm, back, neck or jaw, shortness of breath, cold sweat, nausea|emergency treatment; call 911 and chew an aspirin if told to by the 911 operator|always: call 911 right away
anemia|low iron, low blood count|not enough healthy red blood cells to carry oxygen|tiredness, weakness, pale skin, shortness of breath, cold hands|treating the cause, often iron-rich food or supplements as advised by a doctor|you're very tired or short of breath, or there's heavy bleeding
asthma|asthma attack|swelling and narrowing of the airways|wheezing, coughing, chest tightness, shortness of breath|avoiding triggers, controller inhalers and a rescue inhaler|the rescue inhaler isn't helping, lips turn blue, or it's hard to talk (call 911)
copd|emphysema, chronic bronchitis|a long-term lung disease that makes it hard to breathe, mostly from smoking|shortness of breath, chronic cough, mucus, wheezing|quitting smoking, inhalers, pulmonary rehab and vaccines|breathing gets much worse, or lips turn blue
bronchitis|chest cold|inflammation of the airways in the lungs, usually from a virus|cough (often with mucus), chest discomfort, tiredness|rest, fluids and a humidifier; it usually clears in about 3 weeks|there's a high fever, trouble breathing, or a cough lasting more than 3 weeks
pneumonia|lung infection|an infection that fills air sacs in the lungs with fluid|cough with mucus, fever, chills, shortness of breath, chest pain when breathing|antibiotics if bacterial, rest and fluids; severe cases need the hospital|always see a doctor; get urgent care for trouble breathing or confusion
sinus infection|sinusitis|swelling of the sinuses, usually from a cold|stuffy nose, thick mucus, face pressure, headache|saline rinses, steam, decongestants briefly; most clear in 10 days|it lasts over 10 days, gets worse after improving, or there's high fever or eye swelling
allergies|hay fever, seasonal allergies|the immune system reacting to harmless things like pollen, dust or pets|sneezing, runny or stuffy nose, itchy eyes|avoiding triggers, antihistamines, nasal steroid sprays|over-the-counter medicine doesn't help
food allergy|allergic to food|an immune reaction to a food, most often peanuts, tree nuts, milk, eggs, fish, shellfish, wheat, soy or sesame|hives, swelling, vomiting, trouble breathing within minutes|strictly avoiding the food and carrying epinephrine if prescribed|there's any breathing trouble or throat swelling: use epinephrine and call 911
strep throat|strep|a bacterial throat infection|sudden sore throat, pain swallowing, fever, swollen glands, often no cough|a doctor's test and antibiotics|you suspect it: it needs a test
tonsillitis|swollen tonsils|inflammation of the tonsils|sore throat, red swollen tonsils, fever|rest, fluids, pain relief; antibiotics if it's strep|there's trouble swallowing or breathing, or a high fever
ear infection|otitis media|an infection behind the eardrum|ear pain, fever, fussiness in kids, trouble hearing|pain relief; many clear in 2–3 days; antibiotics if a doctor advises|there's a high fever, fluid draining, or it lasts over 2–3 days
swimmer's ear|otitis externa|an infection of the ear canal|itchy, painful ear that hurts more when the ear is pulled|prescription ear drops; keep the ear dry|always see a doctor for drops
pink eye|conjunctivitis|inflammation of the clear layer over the eye|red, itchy, watery or crusty eye|warm or cool compresses; antibiotic drops if bacterial; wash hands|there's eye pain, vision changes or light sensitivity
stye|sty|a red, painful bump on the eyelid from a blocked oil gland|a tender bump at the edge of the eyelid|warm compresses several times a day; don't squeeze it|it doesn't improve in a week or affects vision
dry eye|dry eyes|not enough good-quality tears|gritty, burning, tired eyes|artificial tears, screen breaks and a humidifier|it's severe or doesn't improve
glaucoma|eye pressure|damage to the optic nerve, often from high eye pressure|usually no early signs; side vision slowly fades|eye drops, laser or surgery; regular eye exams catch it|sudden eye pain, headache and blurred vision (emergency)
cataracts|cloudy lens|clouding of the eye's lens, common with age|blurry or dim vision, glare, faded colors|stronger glasses at first, then simple surgery to replace the lens|vision affects daily life or driving
migraine|migraines|a strong recurring headache, often with nausea and sensitivity to light and sound|throbbing pain on one side, nausea, sometimes an aura (vision changes) before|rest in a dark room, pain relievers early, and prescription treatments|it's the worst headache of your life, sudden, or comes with fever, stiff neck, weakness or confusion (emergency)
tension headache|stress headache|the most common headache, often from stress or muscle tension|a tight band of pressure around the head|rest, water, over-the-counter pain relief, stretching|headaches are frequent or change pattern
concussion|head injury|a mild brain injury from a blow or jolt to the head|headache, confusion, dizziness, nausea, memory trouble|rest from physical and screen-heavy activity, then gradual return|there's repeated vomiting, worsening headache, seizures, or unequal pupils (emergency)
epilepsy|seizures|a brain condition causing repeated seizures|staring spells, jerking movements, loss of awareness|anti-seizure medicine and avoiding triggers|a seizure lasts over 5 minutes, or the person is hurt or doesn't wake up (call 911)
insomnia|can't sleep|trouble falling or staying asleep|lying awake, waking early, feeling tired during the day|a regular schedule, no screens before bed, a cool dark room, less caffeine; CBT for insomnia works well|it lasts more than 3 months or affects your days
sleep apnea|snoring and stopping breathing|breathing that stops and starts during sleep|loud snoring, gasping, daytime sleepiness, morning headaches|weight loss, a CPAP machine or other devices|you or a partner notice pauses in breathing
anxiety|anxiety disorder|ongoing worry or fear that's hard to control|worry, restlessness, racing heart, trouble sleeping|therapy (like CBT), exercise, sleep, and sometimes medicine|it affects daily life; call or text 988 if you're in crisis
depression|major depression|a mood disorder causing persistent sadness or loss of interest|sadness, loss of interest, sleep and appetite changes, low energy, hopelessness|therapy, medicine, activity, sleep and support from others|it lasts 2+ weeks or you have thoughts of self-harm (call or text 988)
adhd|attention deficit|a brain difference affecting attention, focus and impulse control|trouble focusing, forgetfulness, restlessness, acting on impulse|behavior strategies, coaching, therapy and sometimes medicine|it affects school, work or relationships
autism|autism spectrum disorder|a developmental difference in how people communicate, interact and experience the world|differences in social communication, focused interests, sensory sensitivities|support that fits the person: therapies, school supports and acceptance|you have questions about development: ask a pediatrician
dementia|memory loss|a decline in memory and thinking that affects daily life; Alzheimer's is the most common cause|forgetting recent events, getting lost, trouble with words, mood changes|medicines may help some symptoms; routines, safety and caregiver support matter|memory changes are new or worsening
alzheimer's disease|alzheimers|the most common cause of dementia, slowly damaging memory and thinking|memory loss, confusion, trouble with tasks, personality changes|medicines, routines and support; newer drugs may slow early disease|you notice memory problems in yourself or a loved one
parkinson's disease|parkinsons|a brain disorder affecting movement|tremor, stiffness, slow movement, balance problems|medicines like levodopa, exercise and therapy|symptoms start or change
arthritis|joint pain|inflammation of the joints; osteoarthritis (wear and tear) is most common|joint pain, stiffness and swelling|exercise, weight control, heat or cold, and pain relievers|a joint is red, hot and swollen, or there's fever
rheumatoid arthritis|ra|an autoimmune disease that attacks the joints|painful, swollen joints on both sides of the body, morning stiffness|medicines that calm the immune system, started early|you have swollen joints for several weeks
gout|gout attack|a type of arthritis from uric acid crystals in a joint|sudden, severe pain, redness and swelling, often in the big toe|anti-inflammatory medicine, rest, ice, water; less alcohol and red meat|it's your first attack, or there's fever
osteoporosis|weak bones|bones becoming thin and fragile|often none until a fracture; height loss, stooped posture|calcium, vitamin D, weight-bearing exercise and medicine|you're over 65 (women) or have risk factors: ask about a bone density scan
back pain|lower back pain|pain in the lower back, usually from muscle strain|aching or stiffness in the lower back|stay gently active, heat, and over-the-counter pain relief; most improves in weeks|there's numbness in the groin, loss of bladder or bowel control, leg weakness, or fever (emergency)
sciatica|pinched nerve|pain along the sciatic nerve, from the lower back down a leg|shooting pain, numbness or tingling down one leg|gentle movement, heat or ice, pain relief and physical therapy|there's leg weakness or loss of bladder or bowel control (emergency)
carpal tunnel syndrome|carpal tunnel|pressure on a nerve in the wrist|numbness, tingling or weakness in the thumb and fingers|wrist splints, breaks from repetitive tasks, and sometimes surgery|it doesn't improve or your grip weakens
tendinitis|tendonitis|inflammation of a tendon, often from overuse|pain and tenderness near a joint (shoulder, elbow, knee, heel)|rest, ice, gentle stretching|it doesn't improve in a couple of weeks
plantar fasciitis|heel pain|inflammation of the band of tissue under the foot|stabbing heel pain, worst with the first steps in the morning|stretching, supportive shoes, ice and rest|it lasts several months
sprain|sprained ankle|a stretched or torn ligament|pain, swelling, bruising and trouble moving the joint|RICE: rest, ice, compression and elevation|you can't put weight on it, or it doesn't improve in a few days
kidney stones|kidney stone|hard mineral deposits that form in the kidneys|severe pain in the side or back, pain when peeing, blood in urine|lots of water and pain relief; large stones may need treatment|there's fever, vomiting, or unbearable pain
urinary tract infection|uti, bladder infection|an infection in the bladder or urinary tract|burning when peeing, needing to go often, cloudy or strong-smelling pee|antibiotics from a doctor and plenty of water|there's fever, back pain or vomiting (possible kidney infection)
yeast infection|candida|an overgrowth of yeast, often vaginal|itching, irritation and thick white discharge|over-the-counter antifungal treatments, or a doctor's prescription|it's your first one, or they keep coming back
covid-19|covid, coronavirus|an illness caused by the SARS-CoV-2 virus|fever, cough, sore throat, congestion, tiredness, loss of taste or smell|rest, fluids, fever relief; antivirals for people at higher risk|there's trouble breathing, chest pain, confusion or bluish lips (call 911)
flu|influenza|a contagious respiratory virus|sudden fever, aches, chills, cough, sore throat, tiredness|rest, fluids, fever relief; antivirals work best within 2 days|there's trouble breathing, chest pain, confusion, or symptoms improve then get worse
common cold|cold|a mild viral infection of the nose and throat|runny or stuffy nose, sneezing, sore throat, mild cough|rest, fluids, honey (over age 1) and saline; it passes in 7–10 days|it lasts over 10 days, or there's high fever or trouble breathing
rsv|respiratory syncytial virus|a common respiratory virus that's usually mild but can be serious for babies and older adults|runny nose, cough, fever, wheezing|rest and fluids; vaccines are recommended for adults 75+ and for younger adults at higher risk, and there's protection for babies (a shot, or a vaccine in pregnancy)|a baby has trouble breathing, poor feeding or fewer wet diapers
mono|mononucleosis, kissing disease|an infection, usually from the Epstein-Barr virus|extreme tiredness, fever, sore throat, swollen glands|rest and fluids; avoid contact sports for at least a month (spleen risk)|there's sharp left upper belly pain or trouble breathing
measles|rubeola|a highly contagious viral illness|high fever, cough, runny nose, red eyes, then a spreading rash|supportive care; the MMR vaccine prevents it|you suspect it: call ahead before going to a clinic so others aren't exposed
chickenpox|varicella|a contagious viral illness|itchy blistering rash, fever, tiredness|anti-itch care and rest; the varicella vaccine prevents most cases|the rash is near the eyes, gets infected, or there's trouble breathing
hand foot and mouth disease|hfmd|a common viral illness in young kids|fever, mouth sores and a rash on hands and feet|fluids and pain relief; it passes in 7–10 days|your child won't drink or seems dehydrated
lyme disease|lyme|an infection spread by deer tick bites|a bull's-eye rash, fever, aches, tiredness|antibiotics, best started early|you get a rash or flu-like symptoms after a tick bite
mrsa|staph infection|a staph bacteria infection resistant to some antibiotics|a red, swollen, painful bump that may drain pus|a doctor may drain it and prescribe specific antibiotics|it spreads, or there's fever
hepatitis|liver inflammation|inflammation of the liver, often from viruses (A, B or C)|tiredness, nausea, yellow skin or eyes, dark urine|depends on the type; vaccines prevent A and B, and hepatitis C is curable with medicine|there's yellowing of the skin or eyes
hiv|human immunodeficiency virus|a virus that attacks the immune system|flu-like illness early, then often no signs for years|daily HIV medicine keeps the virus undetectable, which means it can't be passed sexually|you think you were exposed: PEP medicine works within 72 hours
thyroid underactive|hypothyroidism|the thyroid gland not making enough hormone|tiredness, weight gain, feeling cold, dry skin, constipation|a daily thyroid hormone pill|you have these symptoms: a blood test can check
thyroid overactive|hyperthyroidism|the thyroid making too much hormone|weight loss, fast heartbeat, anxiety, shaking, sweating|medicine, radioactive iodine or surgery|your heart is racing or you're losing weight without trying
kidney disease|chronic kidney disease|the kidneys slowly losing their ability to filter blood|often none early; later swelling, tiredness, changes in peeing|controlling blood pressure and blood sugar, diet changes and medicine|you have diabetes or high blood pressure: get your kidneys checked
endometriosis|endo|tissue like the uterine lining growing outside the uterus|painful periods, pelvic pain, pain during sex, trouble getting pregnant|pain relief, hormone treatments or surgery|periods are severely painful
pcos|polycystic ovary syndrome|a hormone condition affecting the ovaries|irregular periods, acne, extra hair growth, weight gain|lifestyle changes and medicines like birth control or metformin|periods are irregular or you're trying to get pregnant
menopause|the change|the time when periods stop for good, usually around age 51|hot flashes, night sweats, sleep problems, mood changes|lifestyle changes, and hormone or non-hormone treatments|symptoms affect daily life, or there's bleeding after menopause
pregnancy nausea|morning sickness|nausea and vomiting in pregnancy, common in the first trimester|nausea (any time of day), vomiting|small frequent meals, crackers, ginger, rest|you can't keep fluids down (possible hyperemesis)
cancer|tumor|a disease where abnormal cells grow out of control|depends on the type; unexplained lumps, weight loss, bleeding or lasting changes can be warning signs|surgery, chemotherapy, radiation, immunotherapy and targeted drugs|you notice a new lump or a lasting unexplained change
skin cancer|melanoma|cancer of the skin, mostly from sun exposure|a new or changing mole: use ABCDE (Asymmetry, Border, Color, Diameter over 6 mm, Evolving)|removal and other treatments; sunscreen and shade prevent it|a mole changes or looks unusual
breast cancer|breast lump|cancer that forms in breast cells|a new lump, skin dimpling, nipple changes or discharge|surgery, radiation, chemotherapy, hormone and targeted therapies|you notice any change; women are generally advised to start mammograms at 40
prostate cancer|prostate|cancer of the prostate gland in men|often none early; later trouble peeing|monitoring, surgery, radiation or hormone therapy|ask your doctor about screening from around age 50 (earlier if at higher risk)
colon cancer|colorectal cancer|cancer of the colon or rectum|blood in stool, changes in bowel habits, belly pain, weight loss|surgery, chemotherapy; screening (colonoscopy or stool tests) from age 45 helps catch it early|you're 45 or older, or notice blood or lasting changes
lung cancer|lung cancer|cancer that starts in the lungs, mostly from smoking|persistent cough, coughing blood, chest pain, weight loss|surgery, radiation, chemotherapy, targeted and immunotherapy|you have a lasting cough or cough up blood; yearly scans are advised for some heavy smokers 50–80
obesity|overweight|having excess body fat that raises health risks (BMI 30+)|weight gain, joint pain, shortness of breath|healthy eating, activity, sleep, and medicines or surgery for some people|you want help: a doctor can discuss options
eating disorder|anorexia, bulimia, binge eating|serious conditions involving unhealthy eating patterns and body image|restriction, bingeing, purging, intense fear of weight gain|specialized therapy and medical care|you're worried about yourself or someone: in the US, the National Alliance for Eating Disorders helpline is 1-866-662-1235
fever|high temperature, temperature|a body temperature of 100.4°F (38°C) or higher, usually the body fighting an infection|feeling hot, chills, sweating, aches, tiredness|rest, fluids and a fever reducer such as acetaminophen or ibuprofen (follow the label)|it's 103°F (39.4°C) or higher, lasts more than 3 days, comes with a stiff neck, rash, confusion or trouble breathing, or any fever in a baby under 3 months (call the doctor right away)
cough|coughing|the body's way of clearing the airways, often from a cold, allergies or irritation|dry or wet (mucus) cough|fluids, honey (over age 1), humid air and rest; most coughs from colds fade in 1–3 weeks|it lasts over 3 weeks, there's blood, wheezing, trouble breathing or a high fever
sore throat|pharyngitis|pain or scratchiness in the throat, usually from a virus|throat pain, pain swallowing, scratchy voice|warm drinks, salt-water gargles, lozenges and pain relievers|it lasts over a week, there's trouble breathing or swallowing, a high fever, or white patches (could be strep)
vertigo|bppv, dizziness spinning|a feeling that you or the room is spinning, often from an inner-ear problem|spinning dizziness, nausea, trouble balancing, often triggered by head movement|lying still, moving slowly, and head-movement exercises (like the Epley maneuver) a doctor can show you|it comes with a severe headache, slurred speech, weakness, numbness or trouble seeing (call 911)
fainting|syncope, passed out|a short loss of consciousness when blood flow to the brain drops|lightheadedness, sweating, blurry vision, then passing out briefly|lying down with legs raised, drinking fluids and getting up slowly|it happens during exercise, with chest pain or a racing heart, or the person doesn't wake quickly (call 911)
nosebleed|epistaxis|bleeding from blood vessels inside the nose, often from dry air or picking|blood from one or both nostrils|sit up, lean forward and pinch the soft part of the nose for 10–15 minutes|it doesn't stop after 20 minutes, follows a head injury, or happens often
hiccups|hiccough|sudden spasms of the diaphragm|repeated "hic" sounds|holding your breath, sipping cold water, or breathing into cupped hands; they usually stop on their own|they last more than 2 days
motion sickness|car sickness, seasickness|nausea when the eyes and inner ear sense motion differently|nausea, sweating, dizziness, vomiting|looking at the horizon, fresh air, sitting in front, and motion-sickness medicine (follow the label)|it doesn't go away after the trip ends
canker sore|mouth ulcer, aphthous ulcer|a small, painful sore inside the mouth (not contagious)|a round white or yellow sore with a red edge|salt-water rinses, avoiding spicy and acidic food, and numbing gels; most heal in 1–2 weeks|it's very large, lasts over 3 weeks, or comes with a high fever
gingivitis|gum disease|inflamed gums caused by plaque buildup|red, swollen gums that bleed when brushing|brushing twice a day, flossing daily and regular dental cleanings|gums recede, teeth feel loose, or there's pain or pus
cavity|tooth decay|a hole in a tooth made by acid from bacteria|toothache, sensitivity to sweets or cold, visible holes or stains|a dentist fills it; fluoride toothpaste and less sugar help prevent them|there's pain, swelling of the face or a fever (see a dentist soon)
toothache|tooth pain|pain in or around a tooth, often from a cavity, crack or infection|pain when chewing, sensitivity, throbbing|rinsing with warm salt water and a pain reliever until you see a dentist|there's swelling in the face, fever, or trouble swallowing or breathing
dry skin|xerosis|skin that has lost moisture, often in winter|rough, flaky, itchy skin|thick fragrance-free moisturizer after bathing, shorter lukewarm showers, a humidifier|it cracks and bleeds, or itching keeps you awake
poison ivy|poison oak, poison sumac|an itchy rash from an oil (urushiol) in these plants|red, itchy rash with blisters, often in lines|washing the skin and clothes soon, cool compresses, calamine lotion and hydrocortisone cream|it's on the face or genitals, covers a large area, or you have trouble breathing
bee sting|wasp sting|a painful sting from a bee or wasp|pain, redness and swelling at the sting|scrape out the stinger, wash, use ice and an antihistamine|there's trouble breathing, swelling of the face or throat, or dizziness (call 911); use an EpiPen if prescribed
tick bite|deer tick bite|a bite from a tick, which can spread Lyme and other diseases|a small bump; a tick may still be attached|remove the tick with fine tweezers by pulling straight up close to the skin, then wash the area|a bull's-eye rash, fever, aches or tiredness show up in the weeks after
burn|burns, scald|damage to the skin from heat, chemicals or electricity|redness and pain (first degree), blisters (second degree), white or charred skin (third degree)|cool running water for 10–20 minutes, then a clean loose cover; don't use ice or butter|it's larger than your palm, deep, on the face, hands or genitals, or from electricity or chemicals
cuts and scrapes|cut, scrape, laceration|a break in the skin|bleeding and pain|press with a clean cloth to stop bleeding, rinse with water, then cover with a bandage|it gapes open, won't stop bleeding after 10 minutes of pressure, or was from a dirty or rusty object (you may need a tetanus shot)
broken bone|fracture|a crack or break in a bone|pain, swelling, bruising, a bent shape, can't use the limb|keep it still, use ice wrapped in a cloth, and get it checked|the bone shows through the skin, the limb looks deformed, or there's numbness (go to the ER)
whiplash|neck strain|a neck injury from a sudden back-and-forth movement, often in car crashes|neck pain and stiffness, headaches, shoulder pain|rest, ice then heat, pain relievers and gentle movement|there's numbness, weakness, or severe pain
bursitis|inflamed bursa|swelling of the small fluid sacs that cushion joints|joint pain and swelling, often in the shoulder, elbow or hip|rest, ice and pain relievers|the joint is hot and red with a fever
shin splints|medial tibial stress syndrome|pain along the shinbone, common in runners|aching along the inner shin during or after exercise|rest, ice, better shoes, and building up running slowly|pain is in one spot, gets worse, or doesn't improve with rest (could be a stress fracture)
tennis elbow|lateral epicondylitis|overuse damage to the tendons on the outside of the elbow|pain on the outer elbow, weak grip|rest, ice, a brace and stretching exercises|it doesn't get better after several weeks
frozen shoulder|adhesive capsulitis|stiffness and pain in the shoulder joint that slowly gets worse|shoulder pain and losing the ability to move it|physical therapy, stretching and pain relievers|you can't move your arm, or it follows an injury
scoliosis|curved spine|a sideways curve of the spine, often found in childhood|uneven shoulders or hips, a visible curve|checkups; a brace or surgery for bigger curves|the curve gets worse quickly or causes pain or trouble breathing
hernia|inguinal hernia|tissue pushing through a weak spot in the belly muscles|a bulge in the groin or belly, aching when lifting|a doctor's checkup; many need surgery|the bulge becomes painful, hard or can't be pushed back (go to the ER)
diverticulitis|diverticular disease|inflamed or infected pouches in the colon wall|belly pain (often lower left), fever, nausea|a doctor may suggest rest, clear liquids and sometimes antibiotics|there's severe pain, fever or bleeding
crohn's disease|crohn's, ibd|a long-lasting inflammatory bowel disease|belly pain, diarrhea, weight loss, tiredness|medicines from a specialist, diet changes and sometimes surgery|there's blood, severe pain or fever
ulcerative colitis|colitis, ibd|an inflammatory bowel disease that affects the colon's lining|bloody diarrhea, cramps, urgency|medicines from a specialist|there's heavy bleeding, fever or severe pain
pancreatitis|inflamed pancreas|inflammation of the pancreas, often from gallstones or alcohol|severe upper belly pain that spreads to the back, nausea, vomiting|hospital care is often needed|you have sudden severe belly pain (go to the ER)
fatty liver|fatty liver disease, masld|extra fat built up in the liver|usually none early; tiredness or discomfort in the upper right belly|weight loss, exercise, and limiting alcohol and sugar|the skin or eyes turn yellow, or the belly swells
hypoglycemia|low blood sugar|blood sugar that drops too low, often in people taking diabetes medicine|shakiness, sweating, hunger, confusion|eat or drink 15 grams of fast sugar (like 4 oz of juice), then recheck in 15 minutes|the person is confused, can't swallow or passes out (call 911)
gestational diabetes|pregnancy diabetes|diabetes that starts during pregnancy|often no signs; found with a glucose test|diet, exercise, blood sugar checks and sometimes insulin|your doctor finds high readings
preeclampsia|toxemia|high blood pressure during pregnancy that can harm organs|swelling, headaches, vision changes, upper belly pain|close care from a doctor; delivery is the cure|you have a severe headache, vision changes or belly pain while pregnant (call your doctor right away)
postpartum depression|ppd|depression after having a baby, more than the "baby blues"|sadness, anxiety, trouble bonding, hopelessness lasting over 2 weeks|talking with a doctor; therapy and medicine help|you think about harming yourself or the baby (call 988 or 911)
colic|crying baby|long periods of crying in a healthy baby, usually under 4 months|crying 3+ hours a day, 3+ days a week|soothing, rocking, white noise and a calm routine; it passes|the baby has a fever, vomits, won't feed or seems sick
diaper rash|nappy rash|irritated skin in the diaper area|red, sore skin|frequent changes, air time and a zinc oxide cream|it has blisters, pus or doesn't improve in a few days
croup|barking cough|a viral infection that swells the windpipe, mostly in young children|a barking cough, hoarse voice, noisy breathing|cool night air or a steamy bathroom and staying calm|there's trouble breathing, drooling or blue lips (call 911)
whooping cough|pertussis|a very contagious bacterial infection of the airways|severe coughing fits ending in a "whoop," vomiting after coughing|antibiotics from a doctor; vaccines prevent it|a baby has it, or there's trouble breathing
mumps|mumps virus|a viral infection that swells the salivary glands|puffy cheeks and jaw, fever, headache|rest, fluids and pain relief; the MMR vaccine prevents it|there's a stiff neck, severe headache or testicle pain
tetanus|lockjaw|a dangerous infection from bacteria entering a wound|jaw cramping, muscle stiffness and spasms|vaccination prevents it; boosters every 10 years|you get a deep or dirty wound and aren't up to date on shots
rabies|rabies virus|a deadly virus spread by animal bites|fever, then confusion and fear of water once symptoms start|shots right after a bite prevent it|any bat contact or bite from a wild animal or unknown pet (get care the same day)
malaria|malaria parasite|a disease spread by mosquitoes in tropical areas|fever, chills, sweats and aches|prompt testing and treatment; preventive medicine for travelers|you get a fever during or after a trip to a malaria area
tuberculosis|tb|a bacterial infection, usually of the lungs, spread through the air|cough over 3 weeks, coughing blood, night sweats, weight loss|months of antibiotics from a doctor|you have a long cough with fever or weight loss
sepsis|blood infection|the body's extreme reaction to an infection, which can harm organs|fever or low temperature, fast heartbeat, confusion, very sick feeling|emergency treatment in a hospital|you suspect it (call 911)
anaphylaxis|severe allergic reaction|a life-threatening allergic reaction|trouble breathing, throat or tongue swelling, hives, dizziness|use an epinephrine auto-injector if you have one and call 911|always: it's an emergency (call 911)
panic attack|panic disorder|a sudden wave of intense fear with strong body symptoms|racing heart, chest tightness, shortness of breath, shaking|slow breathing, grounding and talking with a doctor about therapy|it's the first time, or chest pain could be a heart problem (call 911)
ptsd|post-traumatic stress disorder|ongoing distress after a frightening event|flashbacks, nightmares, avoidance, feeling on edge|trauma-focused therapy and sometimes medicine|you have thoughts of harming yourself (call or text 988)
bipolar disorder|manic depression|a condition with swings between depression and mania|periods of high energy and little sleep, and periods of deep low mood|medicine and therapy from a specialist|there are thoughts of suicide or risky behavior (call 988)
ocd|obsessive-compulsive disorder|unwanted repeated thoughts and urges to do things over and over|obsessions and rituals that take up time|therapy (exposure and response prevention) and sometimes medicine|it gets in the way of daily life
restless legs syndrome|rls|an urge to move the legs, usually at night|crawling or tingling in the legs that eases when moving|regular sleep, exercise, less caffeine; a doctor can check iron levels|it ruins your sleep
narcolepsy|sleep disorder|a brain condition that causes extreme daytime sleepiness|falling asleep suddenly, sudden muscle weakness with emotions|medicine and planned naps from a sleep doctor|you fall asleep while driving or at dangerous times
bell's palsy|facial palsy|sudden weakness on one side of the face|a drooping face on one side, trouble closing an eye|a doctor may prescribe steroids; most people recover|it comes with weakness in an arm or leg or slurred speech (call 911, it could be a stroke)
multiple sclerosis|ms|a disease where the immune system damages nerve coverings|numbness, vision problems, tiredness, trouble walking|medicines from a neurologist and therapy|new symptoms appear
lupus|sle|an autoimmune disease that can affect many organs|tiredness, joint pain, a butterfly-shaped rash on the face|medicines from a specialist|there's chest pain, swelling or a high fever
fibromyalgia|fibro|long-lasting widespread pain with tiredness|pain all over, tiredness, sleep and memory problems|exercise, good sleep habits, therapy and some medicines|pain gets in the way of daily life
blood clot|dvt, deep vein thrombosis|a clot in a deep vein, usually in the leg|swelling, pain and warmth in one leg|blood thinners from a doctor|there's sudden shortness of breath or chest pain (call 911)
varicose veins|spider veins|swollen, twisted veins, usually in the legs|blue, bulging veins, aching legs|walking, raising the legs and compression stockings|a vein becomes red, hot and painful
`;

// Medicine | brand names | what it's for | kind | common side effects | cautions
const MEDICINES = `
acetaminophen|tylenol, paracetamol|pain and fever|pain reliever and fever reducer|usually few at normal doses|too much can seriously damage the liver; it's in many cold medicines, so don't double up, and limit alcohol
ibuprofen|advil, motrin|pain, fever and inflammation|NSAID (anti-inflammatory)|upset stomach, heartburn|take with food; can cause stomach bleeding and kidney problems, and isn't for some people with heart, kidney or stomach conditions or late pregnancy
naproxen|aleve|pain, inflammation and fever (it lasts longer than ibuprofen)|NSAID (anti-inflammatory)|upset stomach, heartburn|take with food; same cautions as ibuprofen; don't combine NSAIDs
aspirin|bayer, ecotrin|pain, fever, and (in low doses, if a doctor advises) heart attack and stroke prevention|NSAID and blood thinner|upset stomach, easier bleeding|don't give to children or teens (risk of Reye's syndrome); ask a doctor before daily use
diphenhydramine|benadryl|allergies, hives, itching, and sometimes sleep|antihistamine (older type)|drowsiness, dry mouth, dizziness|don't drive after taking it; older adults may get confused
cetirizine|zyrtec|allergies, hay fever and hives|antihistamine|mild drowsiness in some people, dry mouth|less drowsy than Benadryl, but can still cause sleepiness
loratadine|claritin|allergies and hives|non-drowsy antihistamine|headache, dry mouth|usually non-drowsy
fexofenadine|allegra|allergies and hives|non-drowsy antihistamine|headache|avoid taking with fruit juice, which lowers how much is absorbed
fluticasone|flonase|nasal allergy symptoms|nasal steroid spray|nosebleeds, nasal irritation|works best used daily; may take a few days to help fully
pseudoephedrine|sudafed|stuffy nose and sinus pressure|decongestant|jitters, trouble sleeping, raised heart rate and blood pressure|sold behind the pharmacy counter; ask first if you have high blood pressure or heart problems
phenylephrine|sudafed pe|stuffy nose (oral)|decongestant|mild jitters|the FDA proposed removing oral phenylephrine in 2024 after finding it doesn't work as a decongestant
dextromethorphan|robitussin dm, delsym|dry cough|cough suppressant|drowsiness, dizziness|don't combine with certain antidepressants (MAOIs)
guaifenesin|mucinex|chest congestion: loosens mucus|expectorant|nausea, upset stomach|drink plenty of water with it
loperamide|imodium|diarrhea|anti-diarrheal|constipation, cramps|don't use with bloody diarrhea or high fever; very high doses can harm the heart
bismuth subsalicylate|pepto-bismol|upset stomach, diarrhea, heartburn, nausea|stomach remedy|black tongue or stool (harmless)|contains a salicylate like aspirin: not for children or teens recovering from flu or chickenpox
famotidine|pepcid|heartburn and stomach acid|H2 blocker (acid reducer)|headache, constipation|ask a doctor if you need it for more than 2 weeks
omeprazole|prilosec|frequent heartburn, reflux and ulcers|proton pump inhibitor (acid reducer)|headache, belly pain|over-the-counter courses are 14 days; long-term use should be with a doctor
calcium carbonate|tums|quick heartburn relief|antacid|constipation|don't overuse; can interfere with some medicines
polyethylene glycol|miralax|constipation|osmotic laxative|bloating, gas, cramps|see a doctor if you need it for more than a week
docusate|colace|constipation: softens stool|stool softener|mild cramps|best for preventing constipation
senna|senokot|constipation|stimulant laxative|cramps|for short-term use
melatonin|melatonin|sleep timing, like jet lag|sleep hormone supplement|grogginess, headache, vivid dreams|supplement doses vary widely; ask a doctor before giving to children
hydrocortisone cream|cortizone-10|itching, rashes and bug bites|mild steroid cream|skin thinning with long use|don't use on the face or for long periods without a doctor's advice
antibiotic ointment|neosporin, polysporin|preventing infection in small cuts and scrapes|topical antibiotic|rare skin allergy (especially to neomycin)|clean the wound first; see a doctor for deep or infected wounds
epinephrine|epipen, auvi-q|severe allergic reactions (anaphylaxis)|emergency medicine (auto-injector)|racing heart, shaking|always call 911 after using it; check the expiration date
albuterol|ventolin, proair|quick relief of asthma or COPD symptoms|rescue inhaler (bronchodilator)|shakiness, fast heartbeat|if you need it more than twice a week, talk to your doctor about better control
amoxicillin|amoxil|bacterial infections like ear, throat and sinus infections|penicillin antibiotic|diarrhea, nausea, rash|finish the course as prescribed; tell your doctor about a penicillin allergy
azithromycin|z-pak, zithromax|bacterial infections like some pneumonias and strep|macrolide antibiotic|diarrhea, nausea|antibiotics don't work for colds or flu
cephalexin|keflex|skin, ear and urinary infections|cephalosporin antibiotic|diarrhea, upset stomach|tell your doctor about penicillin allergies
doxycycline|vibramycin|infections like Lyme disease, acne and some pneumonias|tetracycline antibiotic|upset stomach, sun sensitivity|take with plenty of water and stay upright; not for young children or pregnancy
ciprofloxacin|cipro|some urinary and other bacterial infections|fluoroquinolone antibiotic|nausea, diarrhea|rare tendon damage; usually saved for when other antibiotics won't work
metformin|glucophage|type 2 diabetes|blood sugar medicine|upset stomach, diarrhea (often improves)|usually taken with meals; tell doctors before scans with contrast dye
insulin|humalog, lantus, novolog|lowering blood sugar in diabetes|hormone|low blood sugar|know the signs of low blood sugar (shaky, sweaty, confused) and keep fast sugar handy
semaglutide|ozempic, wegovy, rybelsus|type 2 diabetes (Ozempic, Rybelsus) and weight loss (Wegovy)|GLP-1 medicine|nausea, vomiting, diarrhea, constipation|not for people with certain thyroid cancers in the family; only under a doctor's care
tirzepatide|mounjaro, zepbound|type 2 diabetes (Mounjaro) and weight loss (Zepbound)|GLP-1/GIP medicine|nausea, diarrhea, vomiting|only under a doctor's care; same thyroid cancer caution as semaglutide
lisinopril|zestril, prinivil|high blood pressure and heart failure|ACE inhibitor|dry cough, dizziness|rare face or throat swelling is an emergency; not for pregnancy
amlodipine|norvasc|high blood pressure and chest pain|calcium channel blocker|ankle swelling, flushing, headache|stand up slowly at first
losartan|cozaar|high blood pressure|ARB (angiotensin receptor blocker)|dizziness|not for pregnancy
metoprolol|lopressor, toprol xl|high blood pressure, chest pain, heart rhythm problems|beta blocker|tiredness, dizziness, slow heartbeat|don't stop suddenly
hydrochlorothiazide|hctz|high blood pressure and fluid buildup|diuretic (water pill)|peeing more, dizziness, low potassium|take in the morning so it doesn't keep you up
furosemide|lasix|fluid buildup from heart, liver or kidney problems|loop diuretic (water pill)|peeing a lot, dehydration, low potassium|your doctor may check blood tests
atorvastatin|lipitor|high cholesterol and heart disease prevention|statin|muscle aches|tell your doctor about unexplained muscle pain
rosuvastatin|crestor|high cholesterol|statin|muscle aches, headache|tell your doctor about muscle pain
warfarin|coumadin|preventing blood clots|blood thinner|bleeding, bruising|needs regular blood tests; many foods (vitamin K) and medicines interact
apixaban|eliquis|preventing clots and stroke in atrial fibrillation, and treating clots|blood thinner|bleeding, bruising|don't skip doses or stop without your doctor; tell dentists and surgeons
clopidogrel|plavix|preventing heart attack and stroke after stents or clots|antiplatelet (blood thinner)|bleeding, bruising|don't stop without your doctor's okay
levothyroxine|synthroid|underactive thyroid|thyroid hormone|usually none at the right dose|take on an empty stomach, apart from calcium and iron
sertraline|zoloft|depression, anxiety, OCD and PTSD|SSRI antidepressant|nausea, sleep changes, sexual side effects|it takes 4–6 weeks to work fully; don't stop suddenly; get help right away for worsening mood or suicidal thoughts
fluoxetine|prozac|depression, OCD, panic and bulimia|SSRI antidepressant|nausea, trouble sleeping, sexual side effects|takes weeks to work; don't stop suddenly
escitalopram|lexapro|depression and anxiety|SSRI antidepressant|nausea, tiredness, sexual side effects|takes weeks to work; don't stop suddenly
bupropion|wellbutrin, zyban|depression and quitting smoking|antidepressant|dry mouth, trouble sleeping|not for people with seizures or eating disorders
trazodone|desyrel|depression, and often prescribed for sleep|antidepressant|drowsiness, dizziness|don't drive until you know how it affects you
alprazolam|xanax|anxiety and panic|benzodiazepine|drowsiness, dizziness|can be habit-forming; never combine with alcohol or opioids
lorazepam|ativan|anxiety, and seizures in emergencies|benzodiazepine|drowsiness|habit-forming; don't combine with alcohol or opioids
gabapentin|neurontin|nerve pain and seizures|anticonvulsant|dizziness, drowsiness|don't stop suddenly; caution with opioids
methylphenidate|ritalin, concerta|ADHD|stimulant|less appetite, trouble sleeping|controlled medicine; take only as prescribed
amphetamine salts|adderall|ADHD and narcolepsy|stimulant|less appetite, trouble sleeping, faster heartbeat|controlled medicine; take only as prescribed
prednisone|deltasone|inflammation: asthma flares, allergic reactions, arthritis and more|corticosteroid|higher appetite, trouble sleeping, mood changes, high blood sugar|don't stop long courses suddenly
montelukast|singulair|asthma and allergies|leukotriene blocker|headache|the FDA warns about mood and behavior changes: report them
sumatriptan|imitrex|migraine attacks|triptan|tingling, tightness, tiredness|not for people with heart disease
ondansetron|zofran|nausea and vomiting|anti-nausea medicine|headache, constipation|can affect heart rhythm in some people
tamsulosin|flomax|trouble peeing from an enlarged prostate|alpha blocker|dizziness when standing|tell your eye surgeon before cataract surgery
sildenafil|viagra, revatio|erectile dysfunction, and a lung blood pressure condition|PDE5 inhibitor|headache, flushing|never with nitrate heart medicines (dangerous drop in blood pressure)
birth control pill|the pill|preventing pregnancy, and sometimes for periods or acne|hormonal contraceptive|nausea, spotting, breast tenderness|higher clot risk, especially for smokers over 35
oseltamivir|tamiflu|treating and preventing the flu|antiviral|nausea, vomiting|works best started within 48 hours of symptoms
paxlovid|nirmatrelvir and ritonavir|COVID-19 in people at higher risk|antiviral|altered taste, diarrhea|interacts with many medicines: a pharmacist should check your list
valacyclovir|valtrex|cold sores, shingles and genital herpes|antiviral|headache, nausea|start at the first sign of an outbreak
naloxone|narcan|reversing an opioid overdose|opioid antidote|withdrawal symptoms|available without a prescription; always call 911 after using it
nicotine patch|nicoderm|quitting smoking|nicotine replacement|skin irritation, vivid dreams|use as directed; combining with gum or lozenges can help cravings
iron supplement|ferrous sulfate|iron-deficiency anemia|mineral supplement|constipation, dark stools, upset stomach|keep away from children (iron overdose is dangerous for kids)
vitamin d supplement|cholecalciferol, vitamin d3|low vitamin D, bone health|vitamin supplement|rare at normal doses|very high doses can be harmful; ask your doctor about testing
meclizine|antivert, bonine|motion sickness and vertigo|antihistamine|drowsiness, dry mouth|don't drive until you know how it affects you
dimenhydrinate|dramamine|motion sickness|antihistamine|drowsiness|can make you very sleepy
simethicone|gas-x|gas and bloating|anti-gas|rarely any|safe for most people
lansoprazole|prevacid|heartburn and ulcers|proton pump inhibitor|headache, diarrhea|for long-term use, check with a doctor
esomeprazole|nexium|heartburn and acid reflux|proton pump inhibitor|headache, nausea|for long-term use, check with a doctor
benzoyl peroxide|proactiv, clearasil|acne|acne treatment|dry skin, bleaching of fabric|use sunscreen; start with a low strength
minoxidil|rogaine|hair loss|hair growth treatment|scalp itch|keep away from pets (it's very toxic to cats)
clotrimazole|lotrimin|athlete's foot, ringworm and yeast infections|antifungal|mild burning or itching|ask a doctor if it doesn't help in 2 weeks
terbinafine|lamisil|fungal skin and nail infections|antifungal|mild skin irritation; pills can affect the liver|tell your doctor about liver problems
permethrin|nix, elimite|lice and scabies|anti-parasite|itching, mild burning|follow the label exactly
nicotine gum|nicorette|quitting smoking|nicotine replacement|mouth irritation, hiccups|don't use while still smoking
caffeine|no-doz|staying awake|stimulant|jitteriness, trouble sleeping, fast heartbeat|limit caffeine in pregnancy and with heart problems
zinc oxide|desitin|diaper rash and skin protection|skin protectant|rarely any|for outside use only
lidocaine|lidoderm, aspercreme with lidocaine|numbing pain on the skin|local anesthetic|skin irritation|don't use on broken skin unless directed
diclofenac gel|voltaren|joint pain from arthritis|NSAID (anti-inflammatory) gel|skin irritation|avoid with other NSAIDs unless a doctor says so
cyclobenzaprine|flexeril|muscle spasms|muscle relaxant|drowsiness, dry mouth|don't drive or drink alcohol with it
tramadol|ultram|moderate to severe pain|opioid pain reliever|nausea, dizziness, constipation|can be habit-forming; don't mix with alcohol
oxycodone|oxycontin, percocet (with acetaminophen)|severe pain|opioid pain reliever|constipation, drowsiness, nausea|can be habit-forming and slow breathing; keep naloxone on hand
hydrocodone|vicodin, norco (with acetaminophen)|severe pain|opioid pain reliever|constipation, drowsiness|can be habit-forming; never mix with alcohol
meloxicam|mobic|arthritis pain|NSAID (anti-inflammatory)|upset stomach, swelling|can raise risk of stomach bleeding and heart problems
celecoxib|celebrex|arthritis pain|NSAID (COX-2 inhibitor)|upset stomach|tell your doctor about heart problems
duloxetine|cymbalta|depression, anxiety and nerve pain|SNRI antidepressant|nausea, dry mouth, sleepiness|don't stop suddenly
venlafaxine|effexor|depression and anxiety|SNRI antidepressant|nausea, sweating|don't stop suddenly
citalopram|celexa|depression|SSRI antidepressant|nausea, sleepiness|takes weeks to work
paroxetine|paxil|depression, anxiety and panic|SSRI antidepressant|drowsiness, sexual side effects|don't stop suddenly
mirtazapine|remeron|depression|antidepressant|sleepiness, more appetite|can cause weight gain
buspirone|buspar|anxiety|anti-anxiety medicine|dizziness, nausea|takes a few weeks to work
hydroxyzine|atarax, vistaril|anxiety and itching|antihistamine|drowsiness, dry mouth|don't drive until you know how it affects you
quetiapine|seroquel|bipolar disorder and schizophrenia|antipsychotic|drowsiness, weight gain|regular checkups are important
aripiprazole|abilify|schizophrenia, bipolar disorder and depression (added on)|antipsychotic|restlessness, nausea|tell your doctor about unusual urges
lithium|lithobid|bipolar disorder|mood stabilizer|thirst, shaky hands|needs regular blood tests; drink enough fluids
lamotrigine|lamictal|epilepsy and bipolar disorder|anticonvulsant and mood stabilizer|dizziness, headache|a new rash can be serious; call your doctor
levetiracetam|keppra|seizures|anticonvulsant|tiredness, mood changes|don't stop suddenly
topiramate|topamax|seizures and migraine prevention|anticonvulsant|tingling, trouble finding words|drink plenty of water
zolpidem|ambien|insomnia|sleep medicine|drowsiness, sleepwalking|take only when you can sleep 7–8 hours; no alcohol
propranolol|inderal|high blood pressure, fast heartbeat, migraine prevention and stage fright|beta blocker|tiredness, cold hands|don't stop suddenly; can hide low blood sugar
carvedilol|coreg|heart failure and high blood pressure|beta blocker|dizziness, tiredness|don't stop suddenly
spironolactone|aldactone|heart failure, high blood pressure and acne|diuretic|high potassium, breast tenderness|needs blood tests for potassium
pravastatin|pravachol|high cholesterol|statin|muscle aches|report unexplained muscle pain
simvastatin|zocor|high cholesterol|statin|muscle aches|avoid large amounts of grapefruit
rivaroxaban|xarelto|preventing blood clots and stroke|blood thinner|bleeding, bruising|tell every doctor and dentist you take it
nitroglycerin|nitrostat|chest pain (angina)|vasodilator|headache, dizziness|never with sildenafil or tadalafil; call 911 if pain doesn't ease
tadalafil|cialis|erectile dysfunction and enlarged prostate|PDE5 inhibitor|headache, back pain|never with nitroglycerin
finasteride|proscar, propecia|enlarged prostate and hair loss|5-alpha reductase inhibitor|sexual side effects|women who may be pregnant shouldn't handle broken tablets
oxybutynin|ditropan|overactive bladder|anticholinergic|dry mouth, constipation|may cause confusion in older adults
nitrofurantoin|macrobid|bladder infections|antibiotic|nausea, headache|finish the full course
sulfamethoxazole-trimethoprim|bactrim|urinary and other infections|antibiotic|nausea, rash, sun sensitivity|tell your doctor about sulfa allergies
clindamycin|cleocin|skin, dental and other infections|antibiotic|diarrhea|call your doctor about severe or watery diarrhea
metronidazole|flagyl|certain infections, including some vaginal and gut infections|antibiotic|metallic taste, nausea|no alcohol during and for 3 days after
fluconazole|diflucan|yeast infections|antifungal|headache, nausea|tell your doctor about other medicines (many interact)
acyclovir|zovirax|cold sores, herpes and shingles|antiviral|nausea, headache|works best when started early
hydroxychloroquine|plaquenil|lupus and rheumatoid arthritis|antimalarial and immune medicine|nausea; rarely eye problems|needs regular eye exams
methotrexate|trexall|rheumatoid arthritis, psoriasis and some cancers|immune-suppressing medicine|nausea, mouth sores|often taken once a week, not daily; needs blood tests
adalimumab|humira|rheumatoid arthritis, Crohn's, psoriasis and more|biologic (TNF blocker)|injection-site reactions, infections|raises infection risk; tell your doctor about fevers
allopurinol|zyloprim|preventing gout attacks|uric acid lowerer|rash, upset stomach|a rash can be serious; call your doctor
colchicine|colcrys|gout attacks|anti-gout medicine|diarrhea, nausea|many drug interactions
estradiol|estrace|menopause symptoms|hormone (estrogen)|breast tenderness, headache|discuss risks of long-term use with your doctor
medroxyprogesterone|depo-provera|birth control and abnormal bleeding|hormone (progestin)|irregular bleeding|can affect bone density with long use
prenatal vitamins|prenatal vitamin|nutrition before and during pregnancy|vitamin supplement|nausea, constipation|folic acid is the key ingredient
folic acid|folate|preventing birth defects and some anemias|B vitamin|rarely any|recommended for anyone who could become pregnant
vitamin b12|cyanocobalamin|B12 deficiency and some anemias|vitamin|rarely any|vegans and older adults often need it
magnesium|magnesium supplement|low magnesium, constipation and leg cramps|mineral supplement|diarrhea|be careful with kidney disease
probiotics|probiotic|gut health|supplement|gas, bloating at first|check with a doctor if you have a weak immune system
fish oil|omega-3|high triglycerides|supplement|fishy burps, upset stomach|tell your doctor if you take blood thinners
`;

type Cond = { name: string; names: string[]; what: string; signs: string; care: string; when: string };
const COND: Cond[] = CONDITIONS.trim().split("\n").map((l) => { const [name, other, what, signs, care, when] = l.split("|"); return { name, names: [name, ...other.split(",").map((x) => x.trim())], what, signs, care, when }; });
type Med = { name: string; names: string[]; use: string; kind: string; side: string; caution: string };
const MEDS: Med[] = MEDICINES.trim().split("\n").map((l) => { const [name, brands, use, kind, side, caution] = l.split("|"); return { name, names: [name, ...brands.split(",").map((x) => x.trim())], use, kind, side, caution }; });
export const medicalCount = () => COND.length * 4 + MEDS.length * 4;
const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
addVocab(() => CONDITIONS + MEDICINES);
const NOTE = " This is general information, not medical advice: for doses, follow the label or ask your pharmacist or doctor.";

/** "what is shingles", "symptoms of strep", "how to treat gout", "what is ibuprofen for", "side effects of zoloft". */
export function medicalAnswer(q: string): string | null {
  const t = q.toLowerCase().replace(/\b(symtoms?|symptons?|simptoms?|symptomps?|sympthoms?|symptioms?)\b/g, "symptoms").replace(/\bside affects?\b/g, "side effects");
  if (/\b(dose|dosage|how much|how many (mg|pills|tablets)|mg)\b/.test(t)) {
    const m = findEntity(q, MEDS, (x) => x.names.filter((n) => n.length >= 4), 8);
    if (m) return `I can't give doses offline. Check the label of your ${cap(m.name)} or ask a pharmacist or doctor; for children, the dose depends on weight and age.`;
  }
  const med = findEntity(q, MEDS, (x) => x.names.filter((n) => n.length >= 4), 8);
  if (med && /\b(for|used|use|treat|what is|what's|what does|side effects?|safe|cautions?|warnings?|kind of|type of|class|interact|with alcohol)\b/.test(t)) {
    const n = cap(med.names.find((x) => t.includes(x.toLowerCase())) ?? med.name);
    if (/\bside effects?\b/.test(t)) return `Common side effects of ${n}: ${med.side}. Also: ${med.caution}.${NOTE}`;
    if (/\b(safe|caution|warning|interact|alcohol|dangerous)\b/.test(t)) return `${n}: ${med.caution}.${NOTE}`;
    if (/\b(kind of|type of|class)\b/.test(t)) return `${n} is a ${med.kind}.`;
    return `${n}${n.toLowerCase() !== med.name ? ` (${med.name})` : ""} is a ${med.kind} used for ${med.use}. Common side effects: ${med.side}.${NOTE}`;
  }
  const c = findEntity(q, COND, (x) => x.names.filter((n) => n.length >= 3), 8);
  if (!c) return null;
  const n = c.name;
  if (/\b(symptoms?|signs?|feel like|how do i know|do i have)\b/.test(t)) return `Common signs of ${n}: ${c.signs}. See a doctor if ${c.when}.`;
  if (/\b(treat|treatment|cure|get rid|help|remedy|remedies|fix|heal|relief|what to do|manage)\b/.test(t)) return `For ${n}: ${c.care}. Get medical help if ${c.when}.${/emergency|911/.test(c.when) ? "" : " (General information, not medical advice.)"}`;
  if (/\b(doctor|er|emergency|urgent|serious|worried|when to)\b/.test(t)) return `See a doctor for ${n} if ${c.when}.`;
  if (/\b(what is|what's|what are|whats|define|mean|explain|tell me about)\b/.test(t)) return `${cap(n)} is ${c.what}. Common signs: ${c.signs}.`;
  return null;
}
