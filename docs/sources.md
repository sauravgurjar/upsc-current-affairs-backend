# Source register

Review date 13 December 2026 IST. See [URL and robots results](access.txt) and [policy checks](policy-checks.txt). Availability depends on region and client. A successful GET alone is insufficient evidence of reuse permission. The registry contains 15 entries. Only three have adapter code. An API key cannot add arbitrary URLs or override the code allowlist.

| Source | Decision and evidence |
| --- | --- |
| ISRO | Enabled for the [press listing](https://www.isro.gov.in/Press.html). [Website policy](https://www.isro.gov.in/Website_Policy.html) permits accurate attributed reproduction subject to exclusions. Robots returned 404. Three HTML releases passed live ingestion. One linked 2017 PDF yielded text. The first run takes three entries. Use dated backfill for older material. |
| PRS Legislative Research | [Monthly Policy Review](https://prsindia.org/policy/monthly-policy-review). The [review disclaimer](https://prsindia.org/policy/monthly-policy-review/november-2026) permits noncommercial redistribution with attribution. A live smoke test read one review. The parser checks for this notice and takes up to 40 paragraphs. Robots specifies a ten-second crawl delay. Set PRS_NONCOMMERCIAL=true only for eligible use, restart the API and worker, then PATCH the source with enabled true. Preserve attribution to PRS Legislative Research. The review supplied an update time but no reliable publication timestamp. It is excluded from publication-date filters. |
| PIB | The [feed directory](https://www.pib.gov.in/ViewRss.aspx?reg=3&lang=1) and Hindi listing exposed release feeds. [Terms](https://www.pib.gov.in/content/138_2_TermsofUse.aspx) and [copyright](https://www.pib.gov.in/content/137_2_CopyrightPolicy.aspx) require review. The downloaded feeds returned matching Hindi items even for the English parameter. Offline extraction from downloaded pages worked. Robots returned HTML and the live worker encountered HTTP 403. Disabled. Only consider PIB_APPROVED after resolving access and reuse. The worker still refuses invalid robots responses or denied requests. |
| Drishti IAS | Hindi RSS linked and inspected. [Terms](https://www.drishtiias.com/drishti-policies/terms-and-conditions-1) restrict reuse and storage. Disabled. |
| Vision IAS | Robots returned 503. Permission unresolved. |
| Insights IAS | Reuse terms unresolved. |
| Indian Express | Reuse and paywall scope unresolved. |
| RBI | Robots returned 418. |
| MEA | Press listing uses dynamic loading. Policy review inconclusive. |
| NITI Aayog | [Copyright](https://www.niti.gov.in/copyright-policy) requests permission. |
| Ministry of Environment | Homepage request failed. |
| Sansad TV | Candidate host inaccessible. Official feed unverified. |
| Ministry of Finance | Host and robots requests failed. |
| MoSPI | Publication permissions unresolved. |
| Budget and Economic Survey | [Policy](https://www.indiabudget.gov.in/website-policies.php) requires permission. |

No source relies on a browser challenge workaround. New adapters need a verified listing, extraction fixtures, rights review, allowlisted URLs and a live smoke test. Preserve original URLs and credit when presenting results. Review third-party rights separately.

## Examination data

The [2026 CSE notice](https://upsc.gov.in/uploads/2026/05/Civil-Services-Preliminary-Examination-2026-Notice-E.pdf) supplies 69 entries covering Prelims Paper I, GS1 through GS4, Essay and the interview description. Statements are extracted with whitespace normalization. Exam labels, subjects, topic snippets, subtopic codes, keywords and mappings are application metadata. To reproduce the extraction for this exact notice, run `pdftotext -layout -f 31 -l 38 notice.pdf notice.txt` then `pnpm exec tsx scripts/syllabus.ts notice.txt`. Review changes before seeding. The line ranges depend on this edition.

The [2026 GS2 question paper, page 2](https://www.upsc.gov.in/uploads/2026/09/QP-CSM-26-010926-GENERAL-STUDIES-PAPER-II-1.pdf#page=2) was checked visually for the English text and marks of questions 1–3. These three questions are the entire initial PYQ corpus. No answer key was inferred. Verify redistribution rights before external distribution. Add further papers only after source and question verification.
