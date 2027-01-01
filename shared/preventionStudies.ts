// The studies, guidelines, videos and daily tips in Prevention & Health Screenings (shared/prevention.ts). Every study
// is real and published; "find" opens it on PubMed by its title. Videos and guides are the National Library of
// Medicine's MedlinePlus pages, each with a "Videos and Tutorials" section. Plain words, no numbers beyond the paper's.
export type StudyTopic = "cancer" | "dementia" | "heart" | "diabetes" | "everyday";
export const STUDY_TOPICS: { id: StudyTopic; name: string }[] = [
  { id: "cancer", name: "Cancer" }, { id: "dementia", name: "Dementia" }, { id: "heart", name: "Heart" }, { id: "diabetes", name: "Diabetes" }, { id: "everyday", name: "Everyday habits" },
];
export type Study = { id: string; topic: StudyTopic; kind: "Study" | "Guideline" | "Report"; year: number; where: string; title: string; found: string; means: string; search: string };
const pubmed = (q: string) => `https://pubmed.ncbi.nlm.nih.gov/?term=${encodeURIComponent(q)}`;

export const STUDIES: Study[] = [
  { id: "lancet-dementia-2024", topic: "dementia", kind: "Report", year: 2024, where: "The Lancet", title: "Nearly half of dementia cases may be preventable or delayed",
    found: "The Lancet Commission reviewed the evidence and named 14 risk factors that can be changed, from hearing loss and high blood pressure to inactivity, smoking and loneliness. Together they account for nearly half of dementia cases worldwide.",
    means: "What you do in midlife matters for your brain later. Each factor you work on helps.", search: "Dementia prevention, intervention, and care: 2024 report of the Lancet standing Commission" },
  { id: "finger-2015", topic: "dementia", kind: "Study", year: 2015, where: "The Lancet", title: "Diet, exercise and brain training together helped memory",
    found: "In the FINGER trial in Finland, 1,260 people aged 60 to 77 got two years of healthy eating, exercise, brain training and checkups on blood pressure and blood sugar. Their thinking scores held up better than the group given only general health advice.",
    means: "Several healthy habits at once seem to protect thinking better than one alone.", search: "A 2 year multidomain intervention of diet, exercise, cognitive training, and vascular risk monitoring versus control to prevent cognitive decline FINGER" },
  { id: "sprint-mind-2019", topic: "dementia", kind: "Study", year: 2019, where: "JAMA", title: "Lower blood pressure, fewer memory problems",
    found: "In SPRINT MIND, adults with high blood pressure who were treated to a top number under 120 had fewer cases of mild cognitive impairment than those treated to under 140.",
    means: "Keeping blood pressure in range protects your brain as well as your heart.", search: "Effect of Intensive vs Standard Blood Pressure Control on Probable Dementia SPRINT MIND" },
  { id: "achieve-2023", topic: "dementia", kind: "Study", year: 2023, where: "The Lancet", title: "Hearing aids slowed memory decline in people at higher risk",
    found: "In the ACHIEVE trial, older adults with hearing loss got hearing aids and counseling or health education. Over three years, hearing care slowed decline in thinking by about half among those at higher risk, though not in the whole group.",
    means: "If your hearing has slipped, get it checked. Treating it is easy and may help your brain.", search: "Hearing intervention versus health education control to reduce cognitive decline in older adults with hearing loss ACHIEVE" },
  { id: "steps-2022", topic: "everyday", kind: "Study", year: 2022, where: "The Lancet Public Health", title: "More steps a day, a longer life, up to a point",
    found: "Combining 15 studies of 47,471 adults, more daily steps went with a lower risk of dying early. The benefit leveled off around 6,000 to 8,000 steps for adults 60 and older, and 8,000 to 10,000 for younger adults.",
    means: "You don't need 10,000 every day. Adding steps from where you are now is what counts.", search: "Daily steps and all-cause mortality: a meta-analysis of 15 international cohorts" },
  { id: "dpp-2002", topic: "diabetes", kind: "Study", year: 2002, where: "New England Journal of Medicine", title: "Lifestyle changes cut new diabetes by more than half",
    found: "In the Diabetes Prevention Program, adults with prediabetes who aimed to lose 7% of their weight and walk 150 minutes a week were 58% less likely to get type 2 diabetes than those given a placebo pill.",
    means: "If your blood sugar is creeping up, modest weight loss and walking work, often better than medicine.", search: "Reduction in the incidence of type 2 diabetes with lifestyle intervention or metformin" },
  { id: "nlst-2011", topic: "cancer", kind: "Study", year: 2011, where: "New England Journal of Medicine", title: "Yearly CT scans lowered lung cancer deaths in heavy smokers",
    found: "In the National Lung Screening Trial, current and former heavy smokers screened with low-dose CT scans had 20% fewer lung cancer deaths than those screened with chest X-rays.",
    means: "If you smoked a lot, ask whether you qualify for a yearly lung scan.", search: "Reduced lung-cancer mortality with low-dose computed tomographic screening" },
  { id: "nordicc-2022", topic: "cancer", kind: "Study", year: 2022, where: "New England Journal of Medicine", title: "Colonoscopy lowered colon cancer risk",
    found: "In the NordICC trial, people invited to a colonoscopy had an 18% lower risk of colon cancer over 10 years than those not invited, and the benefit was larger for those who actually went.",
    means: "Screening only works if you do it. Any recommended test beats no test.", search: "Effect of Colonoscopy Screening on Risks of Colorectal Cancer and Related Death NordICC" },
  { id: "hpv-2020", topic: "cancer", kind: "Study", year: 2020, where: "New England Journal of Medicine", title: "The HPV vaccine before 17 cut cervical cancer by about 90%",
    found: "In Sweden, among 1.7 million girls and women, those vaccinated against HPV before age 17 had 88% lower rates of cervical cancer than those not vaccinated.",
    means: "Getting kids the HPV vaccine on time prevents cancer later.", search: "HPV Vaccination and the Risk of Invasive Cervical Cancer" },
  { id: "activity-cancer-2016", topic: "cancer", kind: "Study", year: 2016, where: "JAMA Internal Medicine", title: "Being active went with lower risk of 13 cancers",
    found: "Pooling data on 1.44 million adults, people with the most leisure-time exercise had lower risk of 13 kinds of cancer than people with the least.",
    means: "Exercise isn't only for your heart and weight.", search: "Association of Leisure-Time Physical Activity With Risk of 26 Types of Cancer in 1.44 Million Adults" },
  { id: "predimed-2018", topic: "heart", kind: "Study", year: 2018, where: "New England Journal of Medicine", title: "A Mediterranean diet meant fewer heart attacks and strokes",
    found: "In PREDIMED in Spain, adults at high heart risk who ate a Mediterranean diet with extra olive oil or nuts had about 30% fewer heart attacks, strokes and heart deaths than those told to eat low fat.",
    means: "Olive oil, nuts, fish, vegetables and beans are a proven way to eat for your heart.", search: "Primary Prevention of Cardiovascular Disease with a Mediterranean Diet Supplemented with Extra-Virgin Olive Oil or Nuts" },
  { id: "quit-2013", topic: "heart", kind: "Study", year: 2013, where: "New England Journal of Medicine", title: "Quitting smoking before 40 wins back most of the lost years",
    found: "In a U.S. study of over 200,000 adults, smokers lost more than 10 years of life. Those who quit before 40 avoided about 90% of the extra risk of dying.",
    means: "It's never too late, and the earlier you quit the more you get back.", search: "21st-century hazards of smoking and benefits of cessation in the United States" },
  { id: "uspstf-breast-2024", topic: "cancer", kind: "Guideline", year: 2024, where: "U.S. Preventive Services Task Force", title: "Mammograms every 2 years now start at 40",
    found: "The Task Force now advises women 40 to 74 to get a mammogram every 2 years, starting 10 years earlier than its last advice.",
    means: "If you're a woman in your 40s, you don't have to wait until 50.", search: "Screening for Breast Cancer: US Preventive Services Task Force Recommendation Statement 2024" },
  { id: "uspstf-crc-2021", topic: "cancer", kind: "Guideline", year: 2021, where: "U.S. Preventive Services Task Force", title: "Colon cancer screening now starts at 45",
    found: "The Task Force advises screening for everyone 45 to 75, by a yearly stool test, a colonoscopy every 10 years, or other approved tests.",
    means: "A stool test at home counts. The best test is the one you'll actually do.", search: "Screening for Colorectal Cancer: US Preventive Services Task Force Recommendation Statement 2021" },
];
export const studyLink = (s: Study) => pubmed(s.search);

/** Videos and guides from MedlinePlus (the U.S. National Library of Medicine). */
export type Guide = { id: string; topic: StudyTopic; name: string; url: string };
export const GUIDES: Guide[] = [
  { id: "breast", topic: "cancer", name: "Breast cancer", url: "https://medlineplus.gov/breastcancer.html" },
  { id: "colorectal", topic: "cancer", name: "Colon cancer", url: "https://medlineplus.gov/colorectalcancer.html" },
  { id: "lung", topic: "cancer", name: "Lung cancer", url: "https://medlineplus.gov/lungcancer.html" },
  { id: "cervical", topic: "cancer", name: "Cervical cancer", url: "https://medlineplus.gov/cervicalcancer.html" },
  { id: "prostate", topic: "cancer", name: "Prostate cancer", url: "https://medlineplus.gov/prostatecancer.html" },
  { id: "skin", topic: "cancer", name: "Skin cancer", url: "https://medlineplus.gov/skincancer.html" },
  { id: "dementia", topic: "dementia", name: "Dementia", url: "https://medlineplus.gov/dementia.html" },
  { id: "alzheimers", topic: "dementia", name: "Alzheimer's disease", url: "https://medlineplus.gov/alzheimersdisease.html" },
  { id: "heart", topic: "heart", name: "Heart disease", url: "https://medlineplus.gov/heartdiseases.html" },
  { id: "bp", topic: "heart", name: "High blood pressure", url: "https://medlineplus.gov/highbloodpressure.html" },
  { id: "diabetes", topic: "diabetes", name: "Type 2 diabetes", url: "https://medlineplus.gov/diabetestype2.html" },
  { id: "screening", topic: "everyday", name: "Health screenings", url: "https://medlineplus.gov/healthscreening.html" },
];

/** One a day, as the morning notification (shared/prevention.ts planPreventionNotifications). */
export const PREVENTION_TIPS: { title: string; body: string }[] = [
  { title: "Your brain likes your walks", body: "Inactivity is one of 14 risk factors for dementia the Lancet Commission says you can change. Tap for today's steps." },
  { title: "Steps add up", body: "In a 2022 study of 47,471 adults, more daily steps meant a lower risk of dying early. Tap for today's goal." },
  { title: "Check your blood pressure", body: "Keeping it in range lowered mild memory problems in the SPRINT MIND trial, and protects your heart." },
  { title: "Hearing matters", body: "Treating hearing loss slowed memory decline in older adults at higher risk in the ACHIEVE trial." },
  { title: "Walking beats diabetes", body: "Walking 150 minutes a week and modest weight loss cut new diabetes by 58% in the Diabetes Prevention Program." },
  { title: "Colon screening from 45", body: "A stool test at home counts. Tap to see what you're due for." },
  { title: "Eat like the Mediterranean", body: "Olive oil, nuts, fish and vegetables meant about 30% fewer heart attacks and strokes in PREDIMED." },
  { title: "Move to lower cancer risk", body: "The most active adults had lower risk of 13 cancers in a study of 1.44 million people." },
  { title: "Call someone today", body: "Social isolation is a dementia risk factor. A call to a friend counts." },
  { title: "Know your family history", body: "Ask a relative what ran in the family and add it. It changes which screenings you need." },
  { title: "Sleep is prevention too", body: "Most adults need 7 or more hours. Tap to see your nights from Apple Health." },
  { title: "Keep learning", body: "Learning new things builds reserve in your brain. Fifteen minutes is enough to start." },
];
