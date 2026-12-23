BEGIN;
ALTER TABLE rules ADD COLUMN "readerExplanationsByLanguage" JSONB;

-- Keep writer edits intact. The existing trigger invalidates cached rule versions.
UPDATE rules SET "readerExplanationsByLanguage" = CASE "ruleId"
  WHEN 'harassment_insults' THEN '{"he":"יש כאן ביטוי שעלול להעליב, גם אם נאמר בצחוק. אם זה פוגע בך, מותר לקחת רגע ולא להגיב.","en":"This wording can hurt, even as a joke. If it upsets you, it’s okay to take a moment and not reply."}'::jsonb
  WHEN 'harassment_profanity' THEN '{"he":"יש כאן שפה בוטה שעלולה לפגוע. אין חובה להגיב.","en":"This contains strong language that may feel hurtful. You don’t have to respond."}'::jsonb
  WHEN 'harassment_body_shaming' THEN '{"he":"יש כאן הערה על מראה חיצוני שעלולה לפגוע. המראה שלך לא קובע את הערך שלך.","en":"This comment about appearance could be hurtful. Your looks don’t define your worth."}'::jsonb
  WHEN 'harassment_exclusion' THEN '{"he":"המילים האלה עלולות לגרום לתחושה של דחייה. אם זה קרה לך, אפשר לשתף מישהו שסומכים עליו.","en":"These words can make someone feel left out. If that happened to you, it may help to talk to someone you trust."}'::jsonb
  WHEN 'harassment_mockery' THEN '{"he":"המילים האלה עלולות להישמע כמו לעג. גם אם הכוונה הייתה להצחיק, מותר להיפגע.","en":"This may come across as mocking. It’s okay to feel hurt even if it was meant as a joke."}'::jsonb
  ELSE "explanationsByLanguage"
END, "updatedAt" = NOW();
COMMIT;
