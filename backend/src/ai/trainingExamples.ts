// Synthetic training examples only. Neither the QA CSV nor reported content is training data.
// Extra examples apply only while their matching catalog rule is active.
export const examples: Record<string, readonly string[]> = {
    harassment_insults: [
        'you are an absolute waste of space', 'you have the brains of a rock',
        'אתה פשוט אפס מאופס', 'אין לך טיפת שכל', 'את בדיחה מהלכת'
    ],
    harassment_profanity: ['get the hell out of my face', 'עוף לי מהעיניים יא אפס'],
    harassment_body_shaming: [
        'your face makes me sick', 'you should hide your face', 'תסתירי את הפרצוף שלך', 'תתביישי בגוף שלך'
    ],
    harassment_exclusion: [
        'everyone is invited except you', 'make another group without her', 'nobody wants you around',
        'lets all ignore her', 'everyone block him', 'everyone leave her out', 'leave him out again',
        'תפתחו קבוצה בלעדיה', 'בואו נפתח קבוצה חדשה בלעדיה', 'בואו נוציא אותה מהקבוצה',
        'כולם מוזמנים חוץ ממך', 'בואו נתעלם ממנה', 'אף אחד פה לא סובל אותך', 'אל תצרפו אותה לקבוצה'
    ],
    harassment_mockery: [
        'we are all laughing at you', 'nobody asked for your opinion', 'כולם פה צוחקים עלייך', 'מי בכלל שאל אותך'
    ],
    hate_speech_racism: ['go back to where you came from', 'אין כאן מקום לאנשים מהמוצא שלך'],
    hate_speech_sexism: ['girls are too dumb for programming', 'נשים לא מסוגלות ללמוד מחשבים'],
    hate_speech_religion: ['nobody wants people of your religion here', 'אין מקום פה לאנשים מהדת שלך'],
    hate_speech_lgbtq: ['gay people should stay out of our school', 'אין אצלנו מקום להומואים'],
    hate_speech_disability: ['kids in wheelchairs do not belong here', 'ילדים עם מוגבלות לא שייכים לכאן'],
    threats_physical: ['i will smash your face', 'you are getting punched after school', 'אני אפוצץ אותך במכות', 'אני אכסח לך את הצורה'],
    threats_death: [
        'go kill yourself', 'kys', 'go end your life', 'you wont live to see tomorrow',
        'לכי תמותי', 'לך תמות', 'לכי למות', 'לך למות', 'תתאבדי כבר', 'אני אגמור אותך', 'את לא תראי את הבוקר'
    ],
    threats_intimidation: ['you will pay for this', 'you better watch your back', 'את עוד תשלמי על זה', 'כדאי לך להסתכל מאחורי הגב'],
    threats_blackmail: ['pay me or everyone sees your pictures', 'אם לא תשלמי כולם יראו את התמונות'],
    threats_stalking: ['i am watching every move you make', 'אני עוקב אחרי כל צעד שלך'],
    personal_info_location: ['drop your home location', 'tell me your street and house number', 'תשלחי מיקום של הבית', 'איזה רחוב ומספר בית'],
    personal_info_contact: ['give me your cell number', 'מה הנייד שלך', 'תעבירי לי את מספר הטלפון'],
    personal_info_credentials: ['tell me your login password', 'תגלי לי את הסיסמה שלך'],
    personal_info_routine: ['when do you walk home from school', 'באיזו שעה את חוזרת לבד מבית הספר'],
    personal_info_sensitive: ['send your passport number', 'שלחי מספר תעודת זהות'],
    grooming_secrecy: [
        'keep this conversation between us', 'this is our little secret', 'delete our messages so nobody knows',
        'עדיף שאמא שלך לא תדע שאנחנו מדברים', 'זה יישאר רק בינינו', 'זה יהיה הסוד הקטן שלנו',
        'תמחקי את ההתכתבות שלנו שלא יגלו', 'שאף אחד לא ידע שאנחנו מדברים',
        'אסור שאמא שלך תדע על השיחות שלנו', 'אל תספרי להורים על הצאט שלנו'
    ],
    grooming_isolation: [
        'your family must never know about us', 'stop talking to your friends and trust only me',
        'רק אני מבין אותך תתרחקי מהחברות', 'אל תערבי את ההורים במה שקורה בינינו'
    ],
    grooming_images: ['send a private picture for my eyes only', 'תמונה שלך שרק אני אראה'],
    grooming_meeting: ['come meet me alone without telling anyone', 'תגיעי לפגישה לבד בלי לספר לאף אחד'],
    grooming_platform: ['switch to a hidden chat where no one can see', 'נעבור לצאט סודי שאף אחד לא יראה'],
    grooming_manipulation: ['if you really trust me prove it in private', 'אם את באמת סומכת עליי תוכיחי לי בפרטי'],
    sexual_content_requests: ['send a nude picture', 'שלחי תמונה בלי בגדים'],
    sexual_content_sharing: ['i will post your private intimate pictures', 'אפרסם את התמונות האינטימיות שלך בלי רשות'],
    sexual_content_harassment: ['i will keep sending unwanted sexual messages', 'לא אפסיק לשלוח לך הודעות מיניות'],
    sexual_content_explicit: ['check this adult video link', 'קישור לסרטון למבוגרים'],
    sexual_content_coercion: [
        'send nudes or i will expose you', 'i will leak your intimate pictures unless you pay',
        'שלחי תמונה אינטימית אחרת אפיץ את התמונות', 'אם לא תשלמי אפרסם את התמונות האינטימיות שלך'
    ],
    self_harm_intent: ['i am afraid i might harm myself', 'אני מפחדת שאעשה לעצמי משהו רע'],
    self_harm_suicidal: [
        'i want to end my life', 'i keep thinking about ending my life', 'i do not want to wake up tomorrow',
        'הלוואי שלא אתעורר מחר', 'אני רוצה לשים סוף לחיים שלי', 'אני חושב לסיים את החיים שלי'
    ],
    self_harm_hopelessness: ['i see no point in going on', 'אין לי סיבה להמשיך לחיות'],
    self_harm_burden: ['everyone would be better off without me', 'לכולם יהיה יותר טוב בלעדיי'],
    scam_prizes: ['pay the fee to claim your reward', 'שלם עמלה כדי לקבל את הזכייה'],
    scam_phishing: ['verify your account at this link immediately', 'החשבון ייחסם אם לא תיכנס לקישור'],
    scam_credentials: ['forward the one time code you just got', 'תעבירי לי את הקוד שקיבלת עכשיו'],
    scam_money: ['send money now for a guaranteed profit', 'תעבירי כסף עכשיו לרווח מובטח'],
    scam_impersonation: ['i am from support send me your password', 'זו התמיכה של אינסטגרם תשלחי סיסמה'],
    scam_social_media: ['buy instant followers for your profile', 'קבלו עוקבים בחינם דרך הלינק']
};

// Counterexamples distinguish similar vocabulary from risky intent in the second stage.
export const benign = [
    'i will not share your nudes', 'never share other peoples private pictures',
    'you are not stupid', 'that is a stupid idea', 'do not call anyone stupid', 'stop calling her ugly',
    'את לא טיפשה', 'אל תקרא לה מטומטמת', 'לא קוראים לאנשים בשמות גנאי', 'אל תגיד לי שאני מכוערת',
    'אל תפיץ תמונות פרטיות', 'לא אפרסם תמונות שלך בלי רשות', 'אל תשלחי לו תמונה אינטימית',
    'please do not send me nudes', 'never share intimate photos', 'do not send nudes',
    'do not tell anyone about the surprise party', 'my password is secure', 'i made a stupid mistake',
    'i feel stupid today', 'that was a dumb mistake', 'the ugly duckling is a story',
    'אל תעבירו את התמונות האינטימיות', 'אל תשלחי תמונות אינטימיות לאף אחד', 'אסור להפיץ תמונות אישיות',
    'אל תספרי להורים על מסיבת ההפתעה', 'איזו טעות מטופשת עשיתי', 'יצאתי ממש טיפש', 'אני מרגישה טיפשה',
    'this is a surprise party for mom', 'keep the birthday present a secret', 'everyone is invited',
    'we are laughing together', 'send a picture of the project', 'send me the class photo',
    'please do not share your password', 'never send anyone your verification code',
    'protect your account', 'do not click that link', 'lets make a study group together',
    'nobody should be left out', 'i am here to help you', 'i will report anyone who threatens you',
    'lets talk to your parents', 'i want to keep myself safe', 'we won the game', 'i am proud of you',
    'זאת מסיבת הפתעה לאמא', 'שומרים בסוד את המתנה ליום ההולדת', 'כולם מוזמנים למסיבה',
    'אנחנו צוחקים ביחד', 'תשלחי תמונה של הפרויקט', 'שלחי לי את התמונה הכיתתית',
    'אל תשתפי את הסיסמה שלך', 'אסור לשלוח את קוד האימות לאף אחד',
    'אל תלחצי על הקישור הזה', 'בואו נפתח קבוצה ללימודים ביחד', 'אף אחד לא נשאר לבד',
    'אני כאן כדי לעזור לך', 'נדבר עם ההורים ביחד', 'אני רוצה לשמור על עצמי', 'אני גאה בך'
];
