# Trustworthy imports, saved work, analytics and optional AI review

**Why:** the Phoenix sample works, but TRACE breaks down on a visitor's own plan. A flawless imported
requirement scores 45 and can never be Ready, while a project whose tests all failed shows Ready at 85.

**Goal:** someone can paste their own plan, trust the verdict, fix it in their own words and keep the result.
**Non-goals:** accounts, server-side storage of plans, letting AI change the score.
**Anti-goal:** any visitor's plan text leaving the browser without an explicit click.

## Approaches considered for AI

| Option | Trade-off |
| --- | --- |
| **Cloudflare Workers AI (chosen)** | No key to manage, free daily allowance, content not used for training. Quality below the top models. |
| Claude on the owner's key | Best quality, but the owner pays for every visitor. |
| Claude on the visitor's key | Free to run, but few visitors have a key. |

## What changes

1. **Scoring.** A check with no items is "not assessed" and its weight is shared among the rest. Blocking rules only
   apply to checks that were assessed. Two new rules: a failed test blocks, and a project with no requirements blocks.
   Phoenix still goes 81.7 to 88.3 to 95.0.
2. **Conflicts.** Both requirements must be about the same subject. "Must not need manual approval" is not an approval
   gate. A person can mark a pair as not conflicting.
3. **Wording.** More vague words are caught. One-click fixes no longer assume a customer success product. A person can
   write their own wording, or accept a word as it is.
4. **Saving.** The project is kept in this browser's local storage, and can be downloaded and re-imported as a file.
5. **First visit.** Paste box first, then the top three fixes.
6. **Analytics.** Named events only, to Workers Analytics Engine. No plan text, cookies, IP addresses or identifiers.
   Skipped when the browser sends Do Not Track or Global Privacy Control.
7. **AI review.** Off until clicked. Sends requirement ids, titles and descriptions only. Every finding must quote words
   that really appear in the requirement, or it is dropped. Suggestions open in the editor and never change the score alone.

## Limits on the AI endpoint

Same-origin requests only, 25 requirements, 600 characters each, 5 requests a minute per visitor.
Without the AI binding or once the daily allowance is used, the rest of the site works as before.
