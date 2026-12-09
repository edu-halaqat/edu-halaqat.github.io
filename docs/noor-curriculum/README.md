# Noor Al-Bayan curriculum correction
Verified using the exact 98-page PDF served by the existing platform (PDF page indices, not printed page numbers).
- 25–27 alif; 28 small alif.
- 63–66 shadda + fathah; 67–70 shadda + kasrah; 71–75 shadda + dammah (including review); 76–77 shadda + tanwin. Keep existing generic shadda introduction and existing assessment IDs and titles. Old tanwin lesson URLs corrected to the shared actual tanwin pages.
- Stable primary keys: existing 1–34 unchanged. New 35–38 placed pedagogically using a shared rank; no student records changed.
- Release order: publish client and verify fresh client update before SQL activation. Do not run curriculum.sql on production until isolated tests and fresh teacher client verification succeed. SQL transaction changes only the catalog and the three existing authorized advancement/correction functions, preserving grants, access guards and signatures.
- Do not apply rollback-functions.sql alone after students have used new IDs (would change order); deactivate/rollback only through reviewed migration which preserves history. SQL transaction rolls back automatically if it fails.
- No new per-student data or extra reads. No public grants.
- Full book audit: pages 3–77 foundational; lesson titles reflect actual letter ranges, positional forms, movement reviews, madd, sukun, tanwin and shadda. Pages 78–89 (recitation rules) and 90–96 (Quranic/orthographic script) are optional read-only enrichment links, excluded from required completion, placement, and personal pacing. No new database queries or student records for enrichment.
