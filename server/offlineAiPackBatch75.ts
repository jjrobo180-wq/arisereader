// Knowledge batch 75 for Arise Offline AI (Dec 25, 2026), sent from the server: human anatomy, the bones, joints,
// muscles and organs people ask about, where they are and what they do. Probed first: the femur, tibia, clavicle,
// biceps, ACL, aorta, liver, kidneys, alveoli and about 60 more weren't known, and "the patella" got paella,
// "the sacrum" got Scrum and "the carpals" got the caracal. General information, not medical advice.
// Rows: "name|other names, comma separated|answer".
import { entryLines, rows } from "./offlineAiPackBatch3";

export const BONES = rows(`
femur|thigh bone,thighbone|The femur, or thigh bone, is the longest and strongest bone in the human body, running from the hip to the knee, about a quarter of a person's height. Its ball-shaped top fits into the hip socket. A broken femur usually needs surgery.
tibia|shinbone,shin bone|The tibia, or shinbone, is the larger of the two bones of the lower leg, on the inner side, carrying most of the body's weight from the knee to the ankle. Its front edge is right under the skin, which is why bumping your shin hurts so much.
fibula|calf bone|The fibula is the thin bone on the outer side of the lower leg, next to the tibia. It carries little weight but anchors muscles and forms the bump on the outside of the ankle.
patella|kneecap,knee cap|The patella, or kneecap, is a small, triangle-shaped bone at the front of the knee, inside the tendon of the thigh's quadriceps muscle. It protects the knee joint and helps the quadriceps straighten the leg.
humerus|upper arm bone,funny bone|The humerus is the bone of the upper arm, from the shoulder to the elbow. The "funny bone" isn't a bone: it's the ulnar nerve, which runs over the humerus at the elbow and tingles when bumped, a pun on "humerus."
radius bone|radius arm|The radius is one of the two forearm bones, on the thumb side. It rotates around the ulna when you turn your palm up or down, and a break near the wrist, from falling on an outstretched hand, is one of the most common fractures.
ulna|ulna bone|The ulna is one of the two forearm bones, on the little-finger side, running from the elbow to the wrist. The point of your elbow is the top of the ulna, called the olecranon.
clavicle|collarbone,collar bone|The clavicle, or collarbone, is the long, S-shaped bone between the breastbone and the shoulder blade, holding the shoulder out from the body. It's one of the most commonly broken bones, often from falls onto the shoulder.
scapula|shoulder blade|The scapula, or shoulder blade, is the flat, triangle-shaped bone on the upper back. It forms the socket of the shoulder joint and anchors many muscles, including the rotator cuff.
sternum|breastbone,breast bone|The sternum, or breastbone, is the flat bone in the center of the chest that the ribs attach to through cartilage. It protects the heart and lungs, and it's where hands are placed for CPR chest compressions.
ribs|rib cage,ribcage|Most people have 12 pairs of ribs, 24 in all, forming the rib cage that protects the heart and lungs. The top seven pairs attach to the sternum directly, and the lowest two pairs, called floating ribs, attach only to the spine. Men and women have the same number.
vertebrae|vertebra,backbone|The vertebrae are the 33 small bones that stack to form the spine: 7 in the neck (cervical), 12 in the upper back (thoracic), 5 in the lower back (lumbar), and 5 fused into the sacrum and about 4 fused into the tailbone. Discs of cartilage between them cushion movement.
spine|spinal column,backbone column|The spine, or spinal column, is the column of vertebrae from the skull to the pelvis. It holds the body upright, lets it bend and twist, and protects the spinal cord, which carries nerve signals between the brain and body. It has natural S-shaped curves.
pelvis|hip bones,pelvic bone|The pelvis is the basin-shaped ring of bones at the base of the spine, made of the two hip bones, the sacrum and the tailbone. It supports the body's weight, holds the hip joints and protects organs like the bladder. A woman's pelvis is usually wider, for childbirth.
sacrum|sacrum bone|The sacrum is a large, triangle-shaped bone at the base of the spine, made of five vertebrae fused together, which joins the two hip bones to form the back of the pelvis.
coccyx|tailbone,tail bone|The coccyx, or tailbone, is the small, triangle-shaped bone at the very bottom of the spine, made of about three to five tiny fused vertebrae. It's a leftover of a tail and anchors some muscles; a fall can bruise or break it.
skull|cranium,skull bones|The skull is the bony frame of the head, made of 22 bones: 8 cranial bones that surround and protect the brain and 14 facial bones. All but the lower jaw are joined by tight seams called sutures; a baby's skull has soft spots that close as it grows.
mandible|jawbone,lower jaw|The mandible, or lower jawbone, is the only bone in the skull that moves, letting you chew and talk. It holds the lower teeth and is the largest and strongest bone of the face.
maxilla|upper jaw|The maxilla is the upper jawbone, made of two bones joined in the middle. It holds the upper teeth, forms part of the eye sockets and the roof of the mouth, and surrounds the nasal cavity.
metatarsals|metatarsal|The metatarsals are the five long bones in the middle of each foot, between the ankle bones and the toes. They form the arch of the foot, and stress fractures in them are common in runners and soldiers.
phalanges|phalanx|The phalanges are the bones of the fingers and toes: each finger and toe has three, except the thumb and big toe, which have two. Each hand has 14 phalanges, and so does each foot.
carpals|carpal bones,wrist bones|The carpals are the eight small bones of the wrist, in two rows, between the forearm and the hand. The narrow passage they form, the carpal tunnel, holds a nerve that can get squeezed, causing carpal tunnel syndrome.
tarsals|tarsal bones,ankle bones|The tarsals are the seven bones of the ankle and back of the foot, including the talus, which forms the ankle joint with the leg bones, and the calcaneus, or heel bone.
calcaneus|heel bone|The calcaneus, or heel bone, is the largest bone of the foot. It takes the impact of each step, and the Achilles tendon attaches to its back. Pain under it is often from plantar fasciitis.
stapes|stirrup bone|The stapes, or stirrup, is the smallest bone in the human body, about 3 mm long, in the middle ear. With the malleus (hammer) and incus (anvil), it passes sound vibrations from the eardrum to the inner ear.
hyoid bone|hyoid|The hyoid bone is a small, U-shaped bone in the front of the neck, under the jaw. It's the only bone that doesn't connect to any other bone, held in place by muscles, and it supports the tongue and helps with swallowing.
`);

export const JOINTS_MUSCLES = rows(`
acl|anterior cruciate ligament,acl tear|The ACL, or anterior cruciate ligament, is one of the main ligaments inside the knee, connecting the thigh bone to the shinbone and keeping the knee stable during twists and stops. ACL tears are common in sports like soccer, basketball and skiing and often need surgery.
meniscus|meniscus tear,knee cartilage|The meniscus is a C-shaped pad of cartilage in the knee; each knee has two, which cushion the joint between the thigh bone and shinbone. A meniscus tear, from twisting or wear with age, can cause pain, swelling and locking.
rotator cuff|rotator cuff tear|The rotator cuff is a group of four muscles and their tendons that surround the shoulder joint, holding the arm bone in its socket and letting the arm lift and rotate. Rotator cuff injuries are common from overuse, falls and aging.
biceps|bicep,biceps muscle|The biceps is the muscle on the front of the upper arm. It bends the elbow and turns the palm up, and it has two heads, which is where its name, Latin for "two-headed," comes from. Curls are the classic biceps exercise.
triceps|tricep,triceps muscle|The triceps is the muscle on the back of the upper arm, with three heads. It straightens the elbow and makes up about two-thirds of the upper arm's muscle. Push-ups, dips and overhead extensions work it.
quadriceps|quads,quad muscles|The quadriceps, or quads, are the group of four muscles on the front of the thigh, among the strongest in the body. They straighten the knee and help with walking, running, jumping and climbing stairs. Squats and lunges work them.
hamstrings|hamstring,hamstring muscles|The hamstrings are the three muscles on the back of the thigh. They bend the knee and pull the leg back at the hip, and they're often strained in sprinting. Stretching and exercises like bridges and deadlifts keep them strong.
glutes|gluteus maximus,gluteal muscles|The glutes are the three muscles of the buttocks; the gluteus maximus is the largest muscle in the body. They extend and rotate the hip, keep the pelvis level when walking, and power running, climbing and standing up.
deltoid|deltoids,shoulder muscle|The deltoid is the rounded, triangle-shaped muscle that covers the shoulder, named for the Greek letter delta (Δ). It lifts the arm forward, sideways and back, and it's a common spot for vaccine shots.
pectorals|pecs,chest muscles,pectoralis|The pectorals, or pecs, are the chest muscles; the large pectoralis major moves the arm across the body and forward. Push-ups and bench presses work them.
latissimus dorsi|lats,lat muscles|The latissimus dorsi, or lats, are the large, flat muscles on each side of the back, the widest in the body. They pull the arms down and back, as in pull-ups, rowing and swimming.
trapezius|traps,trap muscles|The trapezius, or traps, is the large, diamond-shaped muscle of the upper back and neck. It moves and steadies the shoulder blades, tilts the head and holds up the shoulders; it's often where people feel tension from stress.
abdominals|abs,ab muscles|The abdominals, or abs, are the muscles of the front of the belly. The rectus abdominis is the "six-pack" muscle, which bends the trunk forward; others, like the obliques and transversus, twist the body and hold in the organs.
obliques|oblique muscles|The obliques are the muscles on the sides of the belly, in two layers, internal and external. They twist and bend the trunk to the side and help with breathing out and keeping the spine stable.
calf muscle|calves,calf muscles|The calf is the back of the lower leg, made mainly of two muscles, the gastrocnemius and the soleus, which join into the Achilles tendon. They point the foot down and push off when walking, running and jumping.
hip flexors|hip flexor|The hip flexors are the muscles at the front of the hip, including the iliopsoas, that lift the knee toward the chest and bend the body forward at the waist. Long hours of sitting can make them tight.
core muscles|core muscle,core strength|The core is the group of muscles around the trunk, including the abs, obliques, lower back muscles, diaphragm, pelvic floor and glutes. A strong core steadies the spine and helps with balance, posture and lifting. Planks are a classic core exercise.
`);

export const ORGANS = rows(`
aorta|aorta artery|The aorta is the body's largest artery, about 2.5 cm (1 in) wide. It carries oxygen-rich blood from the heart's left ventricle, arches over the heart and runs down through the chest and belly, branching to supply the whole body.
cochlea|inner ear|The cochlea is the snail-shaped, fluid-filled part of the inner ear that turns sound vibrations into nerve signals for the brain, using thousands of tiny hair cells. Damage to those hair cells from loud noise is a common cause of hearing loss.
larynx|voice box|The larynx, or voice box, is in the neck at the top of the windpipe. It holds the vocal cords, which vibrate to make sound, and it helps keep food out of the airway. The Adam's apple is the bump of cartilage at its front.
trachea|windpipe,wind pipe|The trachea, or windpipe, is the tube that carries air from the larynx down to the lungs, about 10 to 12 cm (4 to 5 in) long, held open by C-shaped rings of cartilage. It splits into two bronchi, one for each lung.
kidneys|kidney|The kidneys are two bean-shaped organs, each about the size of a fist, on either side of the spine below the ribs. They filter waste and extra water from the blood to make urine, control blood pressure and salt balance, and help make red blood cells.
liver|liver organ|The liver is the body's largest internal organ, in the upper right of the belly. It does hundreds of jobs: cleaning toxins and alcohol from the blood, making bile to digest fat, storing energy and vitamins, and making proteins that help blood clot. It can regrow after part is removed.
alveoli|alveolus,air sacs|Alveoli are the tiny air sacs at the ends of the airways in the lungs, about 480 million of them. Oxygen passes from them into the blood and carbon dioxide passes back out, through walls just one cell thick.
arteries|artery|Arteries are the blood vessels that carry blood away from the heart to the body, under high pressure, with thick, muscular walls. Most carry oxygen-rich blood; the pulmonary arteries are the exception, carrying blood to the lungs to pick up oxygen. You feel your pulse in an artery.
veins|vein|Veins are blood vessels that carry blood back to the heart. They have thinner walls than arteries and one-way valves that keep blood from flowing backward, helped by squeezing leg muscles. They look blue through the skin, but the blood in them is dark red.
capillaries|capillary|Capillaries are the tiniest blood vessels, so narrow that red blood cells pass through in single file. They connect arteries to veins, and through their thin walls oxygen and nutrients pass to the body's cells and waste passes back.
neurons|neuron,nerve cells,nerve cell|Neurons are nerve cells that carry messages as electrical and chemical signals. The human brain has about 86 billion of them, each linked to thousands of others at junctions called synapses. They let you think, feel, move and remember.
vagus nerve|vagus|The vagus nerve is the longest cranial nerve, running from the brainstem down through the neck to the chest and belly. It helps control heart rate, breathing and digestion and is a key part of the "rest and digest" nervous system.
uvula|uvula throat|The uvula is the small, fleshy piece of tissue that hangs from the back of the soft palate, at the back of the mouth. It helps close off the nose when swallowing and may help keep the throat moist.
epiglottis|epiglottis flap|The epiglottis is a leaf-shaped flap of cartilage behind the tongue that covers the windpipe when you swallow, so food and drink go down the esophagus instead of into the lungs. When it doesn't close in time, you cough or choke.
amygdala|amygdalae|The amygdala is a small, almond-shaped part deep in each side of the brain that processes emotions, especially fear, and helps form emotional memories. It triggers the body's fight-or-flight response to danger.
iris eye|eye iris,iris of the eye|The iris is the colored part of the eye, a ring of muscle around the pupil. It controls how much light gets in by making the pupil bigger in dim light and smaller in bright light. Its color comes from the amount of the pigment melanin.
pupil eye|eye pupil,pupil of the eye|The pupil is the black opening in the center of the iris that lets light into the eye. It gets smaller in bright light and bigger in dim light or with strong emotions, and doctors check pupils for signs of head injury.
optic nerve|optic nerves|The optic nerve carries visual signals from the retina at the back of each eye to the brain. Where it leaves the eye there are no light-sensing cells, making a small blind spot that the brain fills in.
sinuses|sinus|The sinuses are air-filled spaces in the bones of the face, around the nose, cheeks and forehead, lined with mucus. They lighten the skull, warm and moisten the air you breathe and help shape your voice. Swelling there causes sinus pressure and sinusitis.
adenoids|adenoid|The adenoids are a patch of immune tissue high in the back of the nose, behind the palate, that helps fight germs in young children. They shrink by the teenage years; when enlarged, they can cause snoring and stuffiness and are sometimes removed.
gums|gum tissue,gingiva|The gums, or gingiva, are the pink tissue around the base of the teeth that holds them in place. Brushing and flossing prevent plaque from inflaming them; bleeding gums can be an early sign of gum disease.
tooth enamel|enamel teeth|Tooth enamel is the hard, outer coating of the teeth and the hardest substance in the human body, mostly made of a calcium mineral. It can't grow back once worn away, so fluoride and limiting sugary and acidic drinks help protect it.
hair follicle|hair follicles|A hair follicle is a tiny pocket in the skin that grows a hair. The scalp has about 100,000 of them. Each goes through cycles of growing, resting and shedding, which is why losing about 50 to 100 hairs a day is normal.
sweat glands|sweat gland|Sweat glands are tiny glands in the skin that release sweat, which cools the body as it evaporates. There are 2 to 4 million of them, most dense on the palms, soles and forehead. Sweat itself has almost no smell; odor comes from bacteria.
`);

const ASK = "what|whats|where|function|does|do|job|purpose|tell|about|located|location|explain|define|definition|mean|is|are";

/** The Q&A lines for batch 75. */
export function batch75Lines(): string {
  return [BONES, JOINTS_MUSCLES, ORGANS].flatMap((r) => entryLines(r, ASK)).join("\n");
}
export const BATCH75 = { BONES, JOINTS_MUSCLES, ORGANS };
export const batch75Count = () => BONES.length + JOINTS_MUSCLES.length + ORGANS.length;
