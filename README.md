# TRACE

**Live demo:** https://tracesystems.sanvidvaidya.workers.dev

TRACE finds the gaps in a product plan before anyone writes code. It joins requirements, infrastructure files and tests into one graph, then answers three questions I kept hearing before launches:

1. Is the spec clear enough to build and test?
2. If one piece fails, what else fails with it?
3. Are we actually ready, and how do you know?

I'm Sanvid. I work in product marketing and I'm moving into product management. I built TRACE with AI coding tools. My part was deciding what it should check, how it should score, and how to prove each claim. It is a working prototype and I'm still changing it.

---

## Try it in three minutes

The site opens on a sample called **Project Phoenix**: a made-up plan to warn customer success managers when an account looks likely to cancel. It has 3 requirements, 2 components, 3 data sources and 1 test.

| Step | Where | What you should see |
| --- | --- | --- |
| 1 | Plan | The sample is already marked up: "real-time" is highlighted, and a red line joins REQ-002 to REQ-003. The Launch page shows score **81.7**, status **Not ready yet**. Two reasons: only 1 of 3 requirements has a test that passed, and REQ-002 conflicts with REQ-003. |
| 2 | Plan, in the margin | REQ-002 asks for fully automatic outreach. REQ-003 says a person must approve first. Pick "Human-in-the-loop" and REQ-002 is rewritten to match. Your changes show as struck-out and underlined words, and the conflict blocker goes away. |
| 3 | Plan, in the margin | REQ-002 still says "real-time". Pick "Within 24 hours". The score moves to **88.3**. |
| 4 | Impact | Pick the customer risk checker. The trouble spreads in 3 steps to the result the plan is for, and the score drops by 20 points. |
| 5 | Launch → Tests | Write a first version of the tests for REQ-002 and REQ-003. Nothing changes yet, because a test nobody ran proves nothing. Record both as passed: the score reaches **95.0** and the status turns **Ready to launch**. |
| 6 | Launch → How the score is made | The score as one bar, with gaps where points are missing. Below it, the eight checks as everyday questions, such as "Has everything been tried out?", each with an example and what is still missing. Open "See the sums behind the score" for every number. |

Every one of those numbers is checked by a test in [`frontend/src/lib/engine.test.ts`](frontend/src/lib/engine.test.ts).

**Then try your own plan.** Paste requirements, bullet lists or user stories with **Paste your own plan** and TRACE marks it up. **Import a file** also reads OpenAPI, Docker Compose, Kubernetes and Terraform files. You can edit any requirement in your own words. Your work is saved in your browser, and you can download it as a file and import it again.

**Or drop anything.** The box at the top of the Home page takes a photo, a PDF, a Word file, a recording, a chat or pasted words. It turns them into text you can correct, suggests the tool that fits, and you choose. A recording is read up to five minutes for one person. Telling several people apart is a trial, up to four minutes: in tests with two computer voices, the same call once came back as two people and once as one. A scanned PDF has no words in it, so TRACE asks for a photo.

**Then try a meeting.** The Notes page takes a transcript (Zoom's `.vtt`, an `.srt` file, or plain text with a name before each line), asks who was on the call, and shows who understood each decision and who heard something different. A made-up meeting opens with one press and uses no AI. Decisions you accept go into the plan, where they are checked like any other requirement. A short recording can be turned into words first, on the Home page.

**Then see who wants what.** On the same page, "Who wants what" takes several meetings, chats or emails and shows where requests collide: different people wanting different things from one person on one day, two versions of the same thing, and requests nobody explained. It writes the question to send back, and never picks a winner. A made-up week opens with one press and uses no AI.

**Then chase what is loose.** The same page lists requests nobody answered and days that moved, with who may still have the old one. It shows what a person already has before you ask for one more thing. "Say it back" makes a link where somebody writes what they understood in their own words. "Who decided that?" searches the plan for a decision and shows the exact words behind it.

**Then try something that is not work.** "In plain words" takes any text, such as a hospital letter, a lease or your own notes, or a photo of one, and says it simply in one of 63 languages, from Afrikaans to Vietnamese. With a photo, you compare the words TRACE read with the paper before it explains them. The original stays beside every line. A made-up letter opens in three languages without AI. Below the lines, TRACE lists the dates it found, each with a calendar file to save, and "Did you get it right?" lets the reader write back what they have to do and shows the numbers and days they left out.

**Bills and contracts.** TRACE sorts the sentences into what you pay, what you promise, what they promise you, how to get out and what to watch out for. Fixed rules in [`deal.ts`](frontend/src/lib/deal.ts) pick out the real sentences, so no amount is made up. They read English only, take the reader for the one who pays, rents or works, and can miss a promise. A made-up rental contract opens without AI.

**Prescriptions.** TRACE explains short codes such as BD or PC from a fixed list, keeps a smudged dose as [unreadable], and marks any number the prescription does not give. It does not know if a dose is right, and says to check with a pharmacist.

**Then follow a message.** "Who changed it?" takes the same message as told by two to eight people, such as surgeon, nurse, daughter, and shows at which step a number, a day, a "not" or a word like "may" changed. It writes the note that puts it right. Fixed rules do this in the browser, with no AI.

**Then check one before you send it.** "Before you send" marks words two people can read in two ways, such as "next Friday", "ASAP" or 03/04, and offers the exact ones. It can then put the message into the reader's language and translate it back, so the writer can check a language they cannot read. TRACE marks a line that lost a number, day or "not" on the way there and back.

A photo is made smaller in your browser, which also drops the place where it was taken, and is sent to the same service when you press **Read the photo**. TRACE does not store it. The same goes for a file or a recording you choose to read: of a video, only the sound is sent.

Your plan stays in your browser unless you press **Review with AI**, which sends the requirement text to Cloudflare's AI service. A transcript stays there too, until you tick the consent box and press **Read this meeting**, **Find the clashes**, **Make it plain** or **Translate it**, which sends the names and words to the same service.

---

## How it works

**The graph.** Every requirement, component, data source, test, goal and assumption is a node. Links have a type and a direction, for example `REQ-001 IMPLEMENTED_BY COMP-001`.

**Vague wording.** Each requirement is checked against fixed patterns: speed words with no number ("real-time"), quality words that can't be tested ("seamless"), unbounded capacity ("unlimited"), unexplained mechanisms ("smart"), and vague actors ("every user"), unmeasured qualities ("scalable") and open lists ("etc."). It also needs an owner and an acceptance criterion a tester could run: "Given x, when y, then z" does not count. Some flags come with one-click rewrites. Where swapping words would break the sentence, TRACE opens a draft for you to finish instead. You can always write your own, or accept the word as clear enough.

**Conflicts.** TRACE looks for five kinds: automatic action vs. a human approval gate, data deleted before it may be deleted, two different time limits for the same thing, no account needed vs. an account required, and one requirement forbidding what another asks for. Where a rewrite is safe, you pick the answer and TRACE applies it. Otherwise you edit one yourself. You can also say they don't conflict.

**Outages.** A failure only travels to things that depend on the broken item. `A DEPENDS_ON B` means if B fails, A is affected. `A VALIDATED_BY B` means if A fails, its test B is affected. TRACE runs a breadth-first search, so each item is reached once, at its shortest distance.

**Readiness score.** Eight checks, each a share of items that pass, multiplied by a weight. Weights add up to 100%. If a project has nothing for a check to look at, that check is marked "not assessed" and its weight is shared among the others:

| Check | Weight | Why |
| --- | --- | --- |
| Requirement precision | 20% | A vague requirement becomes vague code, and fixing it after launch costs the most. |
| Problem clarity | 15% | If the problem is fuzzy, every later decision is a guess. |
| Data readiness | 15% | Data that turns out to be unreachable is a common cause of delay. |
| Stakeholders, workflow, architecture, test coverage, personal-data handling | 10% each | |

Rates stay as exact fractions until the end and are rounded once. That is why the sample scores 81.7, not 81.8.

**Hard blocking rules.** A weighted average can hide one bad gap behind several good ones, so seven rules block launch whatever the score: requirement precision under 60%, data readiness under 60%, any requirement without a test recorded as passed, any unresolved conflict, a simulated outage that reaches a requirement, any failed test, or no requirements at all.

**AI review (optional).** A second opinion from Llama 3.3 70B on Cloudflare Workers AI. Every finding must quote words that are really in the requirement, or it is dropped. It never changes the score. Each visitor gets a share of the day's reviews, and the site stops before Cloudflare's free allowance runs out. To count this, a scrambled form of the visitor's IP address is kept until midnight UTC.

**Meetings.** The same model reads a transcript and reports decisions, and who agreed, asked, or heard something else. TRACE then checks each entry: the quote must be in the transcript, spoken by that person, after the decision, or it is dropped. People with no matching answer show as "never answered", never as agreeing. You can correct any person or wording. A meeting can be about an hour of talk, and shares the daily limit with AI review. [`meeting.ts`](frontend/src/lib/meeting.ts) holds the rules.

**Clashes.** The model only reads: who for, what, and the words used for the day. The asker comes from the transcript, and each quote is checked against it. Dates and collisions are worked out by plain rules in [`clashes.ts`](frontend/src/lib/clashes.ts). In a test on ten made-up weeks written with known answers, it found all 25 requests and all 11 clashes with no false ones, after two fixes made using five of those weeks. Real conversations are messier, so expect mistakes: every name and day can be corrected.

**Following up.** Silence, moved days, free days, say-it-back and the decision search use plain rules and no AI: [`followUps.ts`](frontend/src/lib/followUps.ts), [`sayBack.ts`](frontend/src/lib/sayBack.ts) and [`remember.ts`](frontend/src/lib/remember.ts). A say-it-back link holds its words after the `#`, which browsers do not send to a server. Anyone with the link can read them, and TRACE does not check who wrote them.

**Plain words.** TRACE numbers the sentences, and the model says which ones each simple line stands for. So the original shown is exact, and a sentence nobody covered is listed. Plain rules in [`plain.ts`](frontend/src/lib/plain.ts) then compare numbers, days, months and "not". The model is Gemma 4 on Workers AI. In a made-up tenancy letter it had not seen before, read in all 28 languages, no sentence was skipped and no number or "not" was lost. Punjabi kept two month names in English, and TRACE marked both. That says nothing about wording: I cannot read most of these languages, and "by the 1st" became "before the 1st" in some. A made-up letter with instructions hidden in it was explained, not obeyed. In photo tests, four of five made-up pages were copied exactly. When a line ran off the paper, TRACE marked it only some of the time, which is why you compare the words with the photo first.

**Analytics.** The site can count a fixed list of anonymous events, such as "a plan was imported". No plan text, cookies or IP addresses are stored. That counting is switched off right now. The full list is in [`events.ts`](frontend/src/lib/events.ts), and [docs/ANALYTICS.md](docs/ANALYTICS.md) shows how to read the numbers.

**Drift checks in CI.** On each pull request and each push to main, a small Python script, [`trace_drift.py`](trace_drift.py), compares the changed files with an approved architecture profile. It fails the build when an important file changes without a change to its tests. It is not part of the website.

---

## What it does not do

- The score does not use AI. Its rules are keyword patterns, so they can miss vague phrasing and contradictions they were not written for. The optional AI review can catch more, but it can be wrong.
- The meeting reader finds what an AI noticed. The checks prove a quote was said, not that the AI understood it, and a decision it missed is not shown.
- The clash finder does not know how long work takes. Two requests on one day may be easy, so it asks which comes first and does not call it impossible. Days it suggests are marked as suggestions.
- "Nobody answered" means the person said nothing afterwards in that conversation. They may have answered elsewhere, and speaking is not the same as agreeing.
- Say it back points out missing days and numbers. It cannot judge whether two sentences mean the same thing.
- The decision search matches words, not meaning, and only covers what was put in the plan.
- Plain words can be wrong. The checks see numbers, dates and a missing "not", and cannot judge meaning. Days, months and "not" are only checked when the original is in English. Some translations read awkwardly, and no native speakers have checked them yet.
- Following a message only works in English, and only sees numbers, units, days, "not" and a list of small words. "No change found" does not mean nothing changed.
- "Before you send" reads English only and knows a fixed list of unclear words.
- A translation that reads well when translated back can still be wrong. Languages the AI got wrong in testing are not offered: Sanskrit, Konkani, Dogri, Guarani, Quechua, Yoruba, Irish, Scottish Gaelic and Welsh. In Bhojpuri, Maithili, Hausa, Somali and Pashto some wording was off, so TRACE says so beside the result.
- It checks how a plan is written, not whether the idea makes sense. A silly but precise plan can still be Ready.
- It does not run your tests. On the site you record test results by hand.
- It does not watch live traffic.
- The weights are my judgement, not an industry standard. Each one has a written reason so you can disagree with it.
- When requirements and infrastructure come from separate files, links between them are guessed from matching names. They are drawn dashed and need a person to confirm them.

---

## Check it yourself

| Claim | Where |
| --- | --- |
| Score, blockers, vague-wording rules, outage search | [`frontend/src/lib/readinessEngine.ts`](frontend/src/lib/readinessEngine.ts) |
| Browser importers | [`frontend/src/lib/parsers.ts`](frontend/src/lib/parsers.ts) |
| Tests for imported plans, conflicts and saving | [`frontend/src/lib/imports.test.ts`](frontend/src/lib/imports.test.ts) |
| AI review and event counting (the only server code) | [`frontend/src/worker/index.ts`](frontend/src/worker/index.ts) |
| Tests that pin the sample numbers | [`frontend/src/lib/engine.test.ts`](frontend/src/lib/engine.test.ts) |
| Sample project data | [`frontend/src/data/phoenixData.json`](frontend/src/data/phoenixData.json) |
| Drift check in CI | [`.github/workflows/trace-drift-check.yml`](.github/workflows/trace-drift-check.yml) |
| Website tests and build in CI | [`.github/workflows/web-app.yml`](.github/workflows/web-app.yml) |

---

## Run it locally

Website (Node 22):

```bash
git clone https://github.com/sanvidvaidya/TRACE.git
cd TRACE
npm install          # also installs frontend/
npm --prefix frontend test
npm --prefix frontend run dev
```

Drift check (Python):

```bash
python -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
pytest
python trace_drift.py --git-diff HEAD~1...HEAD
```

The website is the only interface. An older Streamlit version and a Python copy of the engine were removed, so there is one engine.

---

## License

MIT. See [LICENSE](LICENSE).
