# TRACE

Hi, I am Sanvid and I built TRACE to solve an expensive problem in software development: business leaders write vague requirements, developers build what they thought was intended, and teams waste months of work and hundreds of thousands of dollars on rework.

---

## The Simple Explanation: What This Is and How I Built It

Consider a familiar scenario in a tech company:
An executive says in a meeting: *"We need a smart system to track customer activity and automatically take action before an account cancels."*

Everyone nods, and engineers start writing code. Soon, problems appear:
- What does "automatically" mean? Can software email the customer directly, or does an account manager have to approve the message first?
- What counts as "activity"? Daily logins, support tickets, or payment history?
- Where does the data live? Is it in Salesforce, a warehouse like Snowflake, or an unindexed production database?
- How do we know it works? Nobody defined measurable success criteria.

Six months later, the project ships. It crashes under production traffic or sends awkward automated emails to the wrong customers, and leadership says: *"This is not what we asked for."*

### How I built TRACE to fix that
I designed TRACE as a blueprint and verification engine for software systems:

1. **Ingests real project documents:** You can feed TRACE meeting notes, written product briefs, OpenAPI schemas, Terraform infrastructure files, and Kubernetes configurations.
2. **Builds a connected dependency graph:** TRACE organizes the information into Goals, Functional Requirements, Data Sources, and System Components. It connects them so you can trace any technical component straight back to the business goal that justifies its existence.
3. **Catches ambiguities and conflicts:** The parser flags vague buzzwords like "real-time" or "smart" and marks conflicting requirements in red. For example, if one document says "system must run with no human intervention" and another says "all customer outreach requires compliance review," TRACE flags the contradiction immediately.
4. **Simulates failure blast radius:** You can click on any service or database in the graph and ask: *"What happens if this server fails?"* TRACE traces the graph downstream and lists every business goal and software feature that will go down with it.
5. **Checks code drift in CI:** TRACE runs in GitHub Actions. If a developer submits a pull request with new code files or modified services that do not match the approved architecture model, the pull request fails until the design is updated.
6. **Connects diagrams to live servers:** Static system diagrams often rot in documentation wikis. TRACE ingests OpenTelemetry distributed trace spans and eBPF network telemetry captures (JSON) to discover unmapped shadow services and check if observed traffic matches the design blueprint.

---

## The Business Problem: Why This Matters

Software project failures are rarely caused by poor coding alone. They usually happen because teams do not catch misunderstandings early:

- **Late rework is expensive:** Finding a missing architectural requirement or compliance policy during production deployment costs dozens of times more than catching it during the initial design review.
- **Hidden dependencies cause outages:** In modern cloud systems with dozens of microservices, an engineer can change an API endpoint without realizing that an essential reporting job depends on it. TRACE calculates the blast radius before code changes reach production.
- **Documentation drifts from reality:** Over time, code evolves while architecture documents stay static. Automated drift checks in CI ensure that system documentation and production code stay synchronized.

---

## What We Added in the Latest Version

Here are the main capabilities in this release:

- **Automated Architecture Drift Checks in CI:** A GitHub Actions test runner (`trace_drift.py`) with profile isolation (`phoenix` and `trace_engine`) that audits changed files on every pull request.
- **Multi-Project SQLite Storage:** Local relational storage that keeps graphs, nodes, and versioned snapshots organized across separate projects.
- **OpenAPI 3.x Ingestion:** Ingests Swagger and OpenAPI specifications to automatically map API endpoints to system components and verify security schemes.
- **Terraform Cloud Ingestion:** Parses Terraform plan and state files, categorizes cloud infrastructure layers (Compute, Storage, Ingress), and maps real cloud dependencies into the system graph.
- **Docker Compose and Kubernetes Parsers:** Ingests container manifests and Kubernetes service selectors directly into the architecture topology.
- **Runtime Telemetry Stitching:** Ingests OpenTelemetry distributed traces and eBPF network log dumps to reconstruct runtime dependencies and uncover shadow services missing from static documentation.

---

## Quick Start

### 1. Clone the repository
```bash
git clone https://github.com/sanvidvaidya/TRACE.git
cd TRACE
```

### 2. Set up the Python environment
```bash
python -m venv .venv
source .venv/bin/activate  # On Windows: .venv\Scripts\activate
pip install -r requirements.txt
```

### 3. Run the automated tests and drift verification
```bash
pytest
python trace_drift.py --profile phoenix
```

### 4. Launch the application
```bash
streamlit run app.py
```

---

## License

Distributed under the MIT License. See [LICENSE](LICENSE) for details.
