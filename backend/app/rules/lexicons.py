"""Word lists for the deterministic rule engine. Lower-case; Arabic-script entries are matched on whole tokens.

Weights: a plain set entry counts 1.0. Entries in the *_WEAK sets count less. Pan-Arabic interjections
(wallah, inchallah, khoya, salam...) are used by speakers of every language in this market, so they are
deliberately weak: "English with a few Arabizi interjections" must stay English.
"""

# ---------------------------------------------------------------- Latin script
EN = {
    "i", "im", "i'm", "ive", "i've", "ill", "i'll", "id", "the", "an", "is", "are", "was", "were", "be", "been", "to", "of",
    "and", "in", "for", "with", "my", "me", "you", "your", "u", "ur", "it", "its", "it's", "this", "that", "what", "wat",
    "can", "do", "does", "did", "dont", "don't", "doesnt", "doesn't", "not", "yes", "yeah", "have", "has", "need", "want",
    "wanna", "looking", "night", "nights", "nite", "nites", "per", "but", "just", "so", "how", "near", "close", "from",
    "at", "will", "would", "could", "should", "please", "pls", "plz", "thanks", "thank", "think", "about", "abt", "too",
    "much", "more", "like", "still", "already", "we", "our", "us", "they", "there", "here", "if", "or", "any", "anything",
    "some", "something", "all", "get", "go", "book", "booked", "included", "sorry", "sry", "hi", "hello", "hey", "room",
    "rooms", "weekend", "only", "also", "really", "very", "good", "great", "nice", "fine", "anyone", "where", "when",
    "which", "who", "why", "then", "than", "other", "others", "price", "cheaper", "expensive", "lot", "alot", "maybe",
    "let", "lets", "let's", "see", "check", "pay", "paid", "done", "wife", "husband", "kids", "family", "trip", "far",
    "include", "includes", "breakfast", "every", "time", "today", "tomorrow", "friday", "saturday", "sunday", "waiting",
    "answer", "answering", "asked", "said", "told", "wanted", "thinking", "planned", "first", "after", "before", "bit",
    "same", "change", "hotel's", "website", "elsewhere", "anyway", "bye", "okay", "sounds", "looks", "talk", "work",
    "people", "persons", "person", "adults", "kid", "beach", "sea", "view", "pool", "free", "cancel", "cancellation",
}
EN_WEAK = {"ok", "no", "on", "a", "hotel", "max", "budget", "lol", "bro", "plan", "breakfast", "pool", "beach", "sea", "view",
           "room", "rooms", "price", "free", "cancel", "cancellation", "wife", "family", "weekend", "night", "nights", "check", "book",
           "done", "include", "included", "website", "important", "deposit", "online", "wifi", "spa", "taxi", "metro"}

FR = {
    "je", "j", "jsuis", "jvais", "jvé", "jve", "jvoulais", "jvoudrais", "jpensais", "jdisais", "jcherche", "jai", "jcrois",
    "jte", "jle", "jpaye", "jconnai", "jvoi", "le", "les", "des", "de", "du", "un", "une", "et", "est", "pour", "pr",
    "pas", "pa", "ne", "mais", "avec", "sur", "dans", "vous", "tu", "moi", "mon", "mes", "c'est", "cest", "ce", "ca",
    "ça", "oui", "non", "merci", "mrc", "bonjour", "salut", "bonsoir", "svp", "stp", "nuit", "nuits", "bien", "tres",
    "très", "trop", "tro", "cher", "chère", "quoi", "koi", "qui", "que", "ke", "quel", "quelle", "au", "aux", "il",
    "elle", "nous", "où", "si", "donc", "alors", "rien", "tout", "tt", "bcp", "aussi", "deja", "déjà", "encore",
    "voir", "faire", "peux", "veux", "suis", "ai", "avez", "pouvez", "voudrais", "cherche", "besoin", "personnes",
    "adultes", "enfant", "enfants", "femme", "mari", "copine", "copines", "amies", "chambres", "petit", "déjeuner",
    "dej", "inclus", "annulation", "gratuite", "loin", "proche", "près", "pres", "exactement", "quand", "même",
    "meme", "seulement", "seulemnt", "seulmnt", "aucun", "avis", "jamais", "entendu", "parler", "attendu", "journée",
    "matin", "soir", "réserver", "reserver", "réservation", "vais", "va", "sont", "était", "etait", "genre", "pourquoi",
    "pourkoi", "comment", "combien", "ou", "toujours", "d'abord", "dabord", "plaît", "plait", "s'il", "comprends",
    "réponse", "reponse", "répondre", "désolé", "desole", "revoir", "ailleurs", "tant", "pis", "laisse", "tomber",
    "chez", "ici", "sinon", "vraie", "vrai", "réel", "aise", "l'aise", "payer", "avant", "après", "apres", "lui",
    "leur", "votre", "vos", "notre", "mé", "cé", "ct", "kil", "kelque", "kelqu1", "qqch", "t1", "allô", "allo",
    "pourriez", "êtes", "etes", "quelqu'un", "dispo", "disponible", "fait", "passé", "nous", "on", "bah", "ya",
}
FR_WEAK = {"chambre", "hotel", "hôtel", "carte", "prix", "ok", "a", "à", "la", "ma", "plage", "piscine", "nuit", "nuits", "chambres",
           "petit", "dej", "déjeuner", "inclus", "annulation", "gratuite", "personnes", "adultes", "enfant", "enfants", "femme",
           "mari", "dispo", "disponible", "erreur", "important", "exactement", "mais", "ya", "on", "genre", "tt", "bcp", "merci"}
FR_ELISION = {"j", "c", "qu", "n", "d", "s", "m", "t"}      # j'ai, c'est, qu'il, n'est, d'abord ...

ARABIZI = {
    "bghit", "bghiti", "bghina", "bgiht", "bghi", "nheb", "nhebb", "n7eb", "wach", "wash", "wesh", "chhal", "ch7al",
    "shhal", "kayn", "kayen", "kayna", "kaynin", "makaynch", "makaynach", "dyal", "dyali", "dyalk", "dyalek", "dyalhom",
    "dyalkom", "dyalo", "mzyan", "mzyana", "mzyanin", "ghadi", "gha", "wakha", "wahka", "safi", "bzaf", "bzf", "bezaf",
    "bzzaf", "daba", "dba", "db", "nta", "nti", "ana", "7na", "hna", "ntoma", "howa", "hiya", "ghir", "ghi", "brk",
    "lila", "lyali", "layali", "nhar", "m3a", "m3ak", "m3aya", "m3ana", "m3ahom", "3la", "3ndi", "3ndk", "3andi",
    "walo", "walou", "mashi", "machi", "mchi", "mochkil", "mouchkil", "rah", "kont", "kant", "galt", "golt", "gelt",
    "nchouf", "nchof", "nchofo", "ghanchof", "nkhlas", "nkhelles", "nkhlles", "tkhlles", "nkhlss", "ndfa3", "ndfe3",
    "wahed", "wahd", "wahda", "jouj", "juj", "zouj", "bach", "hta", "7ta", "mn", "men", "fl", "lfou9", "dakchi",
    "dakshi", "hadchi", "hadshi", "hada", "hadi", "hadik", "had", "chi", "shi", "chno", "chnou", "chnu", "achno", "ach",
    "kifach", "kifash", "fin", "fash", "3lach", "lach", "ila", "wla", "wlla", "ola", "olla", "wela", "walakin", "walakine",
    "lik", "liya", "lia", "lina", "3tini", "3titi", "sifet", "sifetli", "tkteb", "kteb", "khasni", "khassni", "khassek",
    "bghiti", "nqder", "tqder", "tqdar", "t9der", "nqolik", "brit", "lftour", "ltfour", "fetour", "bytat", "byoot",
    "lkol", "kamla", "kamline", "kbir", "sghir", "tfl", "mra", "mrati", "mrti", "mart3i", "rajli", "sahbi", "nas",
    "kolchi", "bla", "bila", "nkhdem", "khdam", "kaykhdem", "makhdamach", "khdamch", "nsewl", "nsewel", "nswl",
    "nsewwel", "nrj3", "nrja3", "nraj3", "fhemt", "fhemtch", "fhmtch", "fhamt", "fhemtini", "fhemtouch", "ma3ndich",
    "smeh", "smehli", "yak", "baraka", "bslama", "tqriban", "7dod", "tsenna", "ntsenna", "ntssana", "tsnna", "ka",
    "kan", "kat", "kay", "momkin", "mumkin", "sa3at", "sa3a", "w7da", "wa7da", "wa7ed", "nkhabrek", "nchouf", "3awd",
    "3awdt", "jrbt", "jarabt", "jrabt", "jerreb", "mat9blch", "ma9blch", "erreur", "l9it", "lqit", "n7jez", "n7ejzo",
    "7ejzo", "nbooki", "kanbghi", "kanhder", "kayhder", "tahder", "nhder", "bdarija", "darija", "3arbiya", "l3arabiya",
    "fiha", "fih", "fihach", "fihom", "mzyanin", "zwin", "zwina", "ghali", "ghalya", "ghalia", "rkhis", "rkhs",
    "chwiya", "chwia", "shwiya", "shwia", "chwi", "mazal", "mazaal", "ma3lich", "aji", "tl9a", "ntl9a", "mchina",
    "ghadin", "jawb", "jawbti", "jawbtini", "jawab", "sowelt", "swelt", "sewelt", "khalini", "khlini", "khelli", "khlliha",
    "khlast", "khlasst", "khlass", "bghina", "nkmmel", "kml", "kmml", "dkhlt", "wslni", "wslnich", "jatni", "jatnich",
    "hadak", "dik", "dak", "lblassa", "blasa", "akhor", "okhra", "khrin", "b3ida", "b3id", "9rib", "qrib", "qrab",
    "3jbathom", "3jbni", "nakhdou", "nahkdou", "ghaleb", "sra7a", "mrta7", "mrtah", "khayf", "nssb", "flous", "3bra",
    "tsift", "7bsli", "7bsouha", "n7bsoha", "3awnni", "kanpayi", "3ndna", "muhim", "mohim", "3a2ila", "lmdina",
    "west", "wast", "chroot", "tafasil", "nakked", "l7ejz", "l7ujuzat", "tcontacti", "nfekker", "n9elleb", "kter",
    "mkhttet", "mkhettet", "matlub", "ma3ndkch", "3lih", "3liha", "3liya", "3lia", "lwl", "lowel", "ba3d", "b3d",
    "qbel", "9bel", "nwsl", "bkri", "ndir", "dir", "sowel", "m3ah", "ra", "f", "w", "o", "l", "b", "wa", "had", "west", "men",
}
ARABIZI_WEAK = {"la", "ma", "ya", "hhh", "hhhh", "ih", "iyeh", "eh", "ah", "had", "west", "men", "l", "b", "o"}
# pan-Arabic / Muslim-world interjections: neutral-ish, they appear in English and French chats too
INTERJECTIONS = {
    "wallah", "wellah", "wallahi", "wlh", "wllh", "wlah", "inchallah", "inshallah", "nchalah", "nchallah", "insha'allah",
    "inshaallah", "khoya", "khouya", "khoui", "salam", "slm", "salamu", "assalam", "shukran", "choukran", "chokran",
    "yallah", "yalla", "habibi", "hamdulillah", "hamdoulah", "mashallah", "machallah", "bismillah", "akhi",
}
# digits used as letters in Arabizi (3=ع 7=ح 9=ق 2=ء 5=خ 8=غ); tokens that are tech/ordinals are excluded
ARABIZI_DIGIT_EXCLUDE = {"3ds", "3d", "2nd", "3rd", "1st", "4th", "5th", "mp3", "mp4", "4x4", "4g", "5g", "3g", "b2b",
                         "2pm", "3pm", "5pm", "7pm", "9pm", "2am", "3am", "5am", "7am", "9am", "24h", "48h", "72h"}

# ---------------------------------------------------------------- Arabic script
DARIJA_AR = {
    "بغيت", "بغيتي", "بغينا", "واش", "شحال", "ديال", "ديالي", "ديالك", "ديالكم", "ديالو", "ديالها", "د", "مزيان",
    "مزيانة", "كاين", "كاينة", "كاينش", "ماكاينش", "دابا", "دبا", "غادي", "حنا", "بزاف", "عافاك", "عفاك", "شي", "ليا",
    "ليك", "هادشي", "هاد", "هادي", "هادا", "فين", "علاش", "كيفاش", "واخا", "صافي", "خاصني", "خاص", "والو", "ماشي",
    "زوين", "زوينين", "زوينة", "نخلص", "خلصت", "تخلص", "أوطيل", "اوطيل", "أوتيل", "اوتيل", "جوج", "مرتي", "راجلي",
    "نشوف", "بالدارجة", "الدارجة", "ماعنديش", "عنديش", "فهمتش", "مافهمتش", "نقلب", "الماكلة", "البلاج", "الكارط",
    "السمس", "شكون", "انتوما", "سيفطو", "صيفطنا", "صيفط", "لقيت", "نأكد", "ماكسيموم", "غير", "بيت", "بيوت", "ليلتين",
    "عجبني", "ممعمرش", "سمح", "خايب", "الريفيوات", "الريفيوهات", "النصب", "خليني", "ناخدو", "تأكد", "الأداء",
    "كنت", "ناوي", "مانزيدش", "للكل", "طاكسي", "نسمع", "كتعرف", "كنعرف", "تعرف", "ماكانش", "بلا", "حتى", "ولا",
    "داخل", "فالثمن", "الثمن", "ثمن", "معقول", "جا", "جربت", "دخلتو", "قال", "ملي", "عند", "نقدر", "تقدر", "مرحبا",
    "ف", "فالدار", "فكازا", "فدبي", "فمراكش", "فإسطنبول", "فاسطنبول", "فالكورنيش", "فهاد", "فالسمس", "فكوكل",
    "فالمطعم", "فالبيت", "حداك", "قريبة", "شوية", "نرجع", "الجاي", "الجاية", "جوج", "زوج",
}
DARIJA_AR_WEAK = {"غير", "بيت", "بيوت", "ليلتين", "كنت", "تعرف", "بلا", "حتى", "ولا", "داخل", "عند", "نقدر", "تقدر",
                  "مرحبا", "جا", "قال", "الثمن", "ثمن", "معقول", "قريبة", "نرجع", "الجاي", "الجاية", "زوج"}
AR = {
    "أبي", "ابي", "ابغى", "أبغى", "أريد", "اريد", "هل", "لو", "سمحت", "وين", "الحين", "زين", "وايد", "واجد", "لين",
    "شلون", "ليش", "مب", "مو", "هذا", "هذه", "هاذا", "هالشهر", "هالتاريخ", "تبي", "تبون", "يبي", "ابيه", "حلو", "كذا",
    "عشان", "علشان", "ايش", "إيش", "شو", "كم", "الذي", "التي", "لكن", "أبحث", "ابحث", "لمدة", "ابتداءً", "ابتداء", "نعم",
    "مشمول", "يشمل", "الإفطار", "دزيت", "اوكي", "طيب", "هلا", "السعر", "سعر", "غرفة", "غرفه", "غرفتين", "فندق",
    "الفندق", "أنت", "انت", "روبوت", "تنصحون", "عندكم", "بالضبط", "بصراحه", "بصراحة", "الاجمالي", "الإجمالي", "مواقف",
    "سيارة", "بالمره", "احسن", "أحسن", "الحجز", "الغاء", "إلغاء", "مجاني", "مجانا", "ماتسوى", "يسوى", "معي", "العيال",
    "زوجي", "زوجتي", "اسال", "أسأل", "برجع", "اتفاهم", "فاضي", "قوقل", "اسمع", "ماسمعت", "الثاني", "ثاني", "يقول",
    "ما", "في", "من", "إلى", "الى", "على", "عن", "مع", "أو", "او", "يعني", "بس", "شي", "ولا",
}
AR_WEAK = {"غرفة", "غرفه", "غرفتين", "فندق", "الفندق", "أنت", "انت", "ما", "في", "من", "إلى", "الى", "على", "عن", "مع",
           "أو", "او", "يعني", "بس", "شي", "ولا", "السعر", "سعر", "الحجز", "عندكم", "الثاني", "ثاني"}
AR_INTERJECTIONS = {"سلام", "السلام", "عليكم", "والله", "الله", "شاء", "ان", "إن", "شكرا", "شكراً", "تمام", "اوك", "ok"}
