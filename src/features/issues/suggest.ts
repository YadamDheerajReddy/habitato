import type { Priority } from "@/lib/domain";

/**
 * Keyword rules: a guess from the words, in English, Hindi, Telugu and the way people type them
 * in English letters. A word matches at its start, so "leak" finds "leaking". A final "!" means
 * the whole word only. These also answer when AI is missing or slow (Phase 7).
 */
const words: Record<string, string> = {
  plumbing: "leak drip water tap! taps! pipe drain sink toilet flush bathroom shower tank geyser clog sewage seepage motor!|paani pani! nal! nala! neellu neeru nalla! kulai|पानी नल टपक रिसाव पाइप नाली शौचालय|నీళ్ళు నీళ్లు నీరు నీటి లీక్ పైపు కుళాయి డ్రైనేజ్",
  electrical: "light! lights! lamp bulb tubelight switch socket electric power! wire! wires! wiring fuse mcb! current! voltage spark shock fan! fans! ac! generator|bijli batti pankha karant|बिजली बत्ती लाइट पंखा तार करंट स्विच|కరెంట్ లైట్ ఫ్యాన్ స్విచ్ వైరు విద్యుత్",
  lift: "lift! lifts! elevator|लिफ्ट|లిఫ్ట్",
  security: "security guard! guards! gate! gates! barrier cctv camera theft stolen stole! thief stranger trespass intercom lock! locks!|chor! chori! donga!|चोर चोरी गार्ड गेट सुरक्षा ताला|దొంగ గార్డ్ గేట్ సెక్యూరిటీ తాళం",
  cleaning: "clean dirty dirt! garbage trash waste! rubbish dust smell stink sweep mop! mopped litter cockroach rats! pest mosquito|kachra kachda safai ganda gandagi chetta|कचरा कूड़ा सफाई सफ़ाई गंदा गंदगी गंदी बदबू|చెత్త శుభ్ర మురికి దుర్వాసన దోమ",
  internet: "internet wifi wi-fi broadband router network!|इंटरनेट वाईफाई|ఇంటర్నెట్ వైఫై",
  noise: "noise noisy loud music! shouting barking party! drilling|shor! awaaz gola!|शोर आवाज़ आवाज|శబ్దం గోల",
  parking: "parking parked park! car! cars! bike! bikes! scooter vehicle|gaadi gadi! bandi!|गाड़ी पार्किंग|పార్కింగ్ బండి కారు",
  mess: "mess! food! meal breakfast lunch dinner canteen kitchen rice! curry stale!|khana bhojan annam!|खाना भोजन मेस|భోజనం అన్నం మెస్ ఆహారం",
  furniture: "furniture bed! beds! cot! chair table! desk cupboard almirah wardrobe mattress shelf shelves|kursi palang|कुर्सी मेज पलंग अलमारी बिस्तर|కుర్చీ మంచం బల్ల బీరువా",
};

const urgent = "fire! smoke burning spark shock flood stuck! trapped overflow collaps emergency danger|aag! phas|no water|no power|no electricity|short circuit|gas leak|आग धुआं फंस करंट|మంట మంటలు పొగ ఇరుక్కు షాక్";

/** Never sorted as an ordinary problem. The Safe Desk is for these, and people choose it themselves. */
const personal = "harass ragging ragged! molest assault abuse abusing threat bully bullied stalk suicid|रैगिंग छेड़ धमकी|ర్యాగింగ్ వేధి బెదిరి";

// \b only knows English letters, so the edges of a word are spelled out.
const compile = (list: string) =>
  list.split("|").flatMap((group) => (/^[a-z ]+$/.test(group) && /^(no|short|gas) /.test(group) ? [group] : group.split(" ")))
    .map((word) => new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])${word.replace("!", "")}${word.endsWith("!") ? "(?![\\p{L}\\p{M}\\p{N}])" : ""}`, "u"));

const rules = Object.entries(words).map(([key, list]) => ({ key, patterns: compile(list) }));
const urgentRules = compile(urgent);
const personalRules = compile(personal);
const clean = (text: string) => text.normalize("NFC").toLowerCase();

type Choice = { key: string; default_priority: Priority };

/** The likeliest category among those this community uses. What was written counts first, then where it is. */
export function suggestCategory<T extends Choice>(text: string, place: string, categories: T[]): T | null {
  const said = clean(text);
  if (personalRules.some((rule) => rule.test(said))) return null;
  for (const source of [said, clean(place)]) {
    let best: { key: string; hits: number; at: number } | null = null;
    for (const { key, patterns } of rules) {
      if (!categories.some((category) => category.key === key)) continue;
      const found = patterns.map((pattern) => source.search(pattern)).filter((at) => at >= 0);
      if (found.length === 0) continue;
      const at = Math.min(...found);
      if (!best || found.length > best.hits || (found.length === best.hits && at < best.at)) best = { key, hits: found.length, at };
    }
    if (best) return categories.find((category) => category.key === best.key) ?? null;
  }
  return null;
}

/** The category's usual priority, raised to High when the words sound urgent. Critical comes only from the category. */
export function suggestPriority(text: string, usual: Priority): Priority {
  if (usual === "critical") return usual;
  return urgentRules.some((rule) => rule.test(clean(text))) ? "high" : usual;
}
