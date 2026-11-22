# 🧭 TRACE: Deterministic Systems Reasoning & Traceability Engine

> **The Core Mission:**  
> *Bridge the catastrophic communication chasm between ambiguous executive intent, system architecture, and production code execution — before millions are wasted on rework.*

[![Streamlit App](https://static.streamlit.io/badges/streamlit_badge_black_white.svg)](https://trace-systems.streamlit.app/)
[![Python](https://img.shields.io/badge/Python-3.10+-blue.svg)](https://www.python.org)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![CI / Architecture Drift](https://img.shields.io/badge/CI-Drift%20Verified-emerald.svg)](.github/workflows/ci.yml)

---

## 💡 Explain It To Me Like I'm Five: How I Created This & What It Does

Have you ever seen an executive or product manager ask for something like this?
> *"We need a smart AI system to monitor customer churn in real-time and automatically intervene before renewal!"*

Everyone in the room nods, high-fives, and hands that one sentence to software engineers. Then, complete chaos happens:
- **What does "real-time" mean?** Does the system check every millisecond, every hour, or once a week?
- **What does "automatically" mean?** Can the computer email a client on its own, or does a human manager have to review it so the company doesn't accidentally send an offensive email?
- **Where is the data?** Is it in Salesforce, Snowflake, or an Excel sheet on someone's desktop?
- **How do we know it works?** Nobody wrote down any test criteria.

Six months and $500,000 later, the project is delivered, but it doesn't work, crashes under load, and the executive says: *"This isn't what I asked for."*

### How I Built TRACE to Fix This
**TRACE is the lie detector and architectural blueprint engine for business software.**

1. **The Ingestion:** You feed it raw meeting notes, product briefs, OpenAPI specs, Terraform cloud files, or Kubernetes configs.
2. **The Graph:** TRACE breaks the input down into strategic **Goals**, **Functional Requirements**, **Data Sources**, and **System Components**, linking them together into an interactive dependency network.
3. **The Ambiguity Detector:** It highlights vague buzzwords ("seamless", "real-time", "smart") and flags direct contradictions (e.g. "must be fully automated" vs. "requires human compliance sign-off") in red.
4. **The Blast Radius Simulator:** It lets you click on a database or server and say *"What if this crashes?"* TRACE instantly shows you every business goal and software feature that goes dark downstream.
5. **Continuous Drift Verification:** It connects to GitHub pull requests and refuses to let developers merge code that drifts away from the approved architectural design.

---

## 💼 The Real Business Reason Why This Exists

Software development failure is rarely a coding problem — it is almost always a **requirements and systems alignment problem**:

1. **The 30x–100x Cost of Late Rework:** Discovering a missing architectural requirement or security policy during production deployment costs **30x to 100x more** to fix than catching it during the design phase. TRACE eliminates ambiguous requirements before developers write a single line of code.
2. **Preventing Outages & Hidden Cascades:** In complex microservices and cloud infrastructures, engineers often modify an API without realizing that an essential downstream reporting service depends on it. TRACE provides continuous **Blast Radius Simulation** and **Empirical Latency Modeling** so teams know the exact blast radius of every change.
3. **Halting Architectural Drift in CI/CD:** Over quarters of rapid shipping, real-world code silently drifts away from design documentation. TRACE runs as an automated GitHub Actions CI gate (`trace_drift.py`) that halts pull requests introducing unmapped, untested code.
4. **Bridging Whiteboards to Live Cloud Reality:** Systems designs usually rot in Confluence. By stitching static models together with **OpenTelemetry trace spans** and **eBPF network flow logs**, TRACE discovers "shadow dependencies" that bypass approved architectures.

---

## 🌟 What's New: The Groundbreaking Expansion

We've evolved TRACE from a conceptual modeling interface into an end-to-end systems governance platform:

| Feature Engine | Implementation / Spec | What It Solves |
| :--- | :--- | :--- |
| **Continuous Architecture Drift CI** | `trace_drift.py` + GitHub Actions | Automated CI gate with profile isolation (`phoenix` vs. `trace_engine`) that audits changed files on every pull request, flagging unmapped code or untested changes. |
| **Multi-Project SQLite Persistence** | `trace_engine/persistence.py` | Enterprise-grade local relational storage supporting isolated project graphs, snapshot versioning (`v1`, `v2`), and zero cross-project collision. |
| **OpenAPI 3.x Ingestion Engine** | `trace_engine/ingestion.py` | Automatically ingests Swagger/OpenAPI schemas, mapping endpoints to `SYSTEM_COMPONENT` nodes and security schemes to verified requirements. |
| **Terraform & Cloud State Ingestion** | Plan / State JSON parser | Parses Terraform cloud infrastructure, categorizes layers (Compute, Storage, Ingress), and maps real cloud dependencies into the system graph. |
| **Container & Kubernetes Ingestion** | Docker Compose & K8s YAML | Maps multi-container deployments and Kubernetes label selectors into live service topology. |
| **Live OpenTelemetry & eBPF Stitching** | `trace_engine/runtime_stitcher.py` | Correlates static architecture models with live distributed trace spans and eBPF network telemetry, revealing unmapped shadow dependencies and calculating empirical blast radius. |

---

## 🏗️ Technical Architecture

```text
  ┌─────────────────────────────────────────────────────────────────────────────┐
  │                           SYSTEM ARTIFACT INGESTION                         │
  │   - Text Briefs / PRDs                 - OpenAPI 3.x REST Specs             │
  │   - Terraform Cloud State JSON         - Docker Compose & Kubernetes YAML   │
  └──────────────────────────────────────┬──────────────────────────────────────┘
                                         │
                                         ▼
  ┌─────────────────────────────────────────────────────────────────────────────┐
  │                           TRACE ENGINE RUNTIME                              │
  │                                                                             │
  │   ┌───────────────────────────┐         ┌───────────────────────────────┐   │
  │   │ NetworkX Directed Graph   │◀───────▶│ SQLite Multi-Project Store    │   │
  │   │ - Goals & Requirements    │         │ - Isolated Project Trees      │   │
  │   │ - Data Sources & Comps    │         │ - Immutable Point-in-Time     │   │
  │   └─────────────┬─────────────┘         │   Snapshots (v1, v2)          │   │
  │                 │                       └───────────────────────────────┘   │
  │                 ▼                                                           │
  │   ┌───────────────────────────┐         ┌───────────────────────────────┐   │
  │   │ Ambiguity & Conflict Core │         │ Blast Radius & Outage Sim     │   │
  │   │ - Buzzword / Latency Lint │         │ - Upstream Dependency Trace   │   │
  │   │ - Contradiction Matrix    │         │ - Downstream Failure Cascade  │   │
  │   └───────────────────────────┘         └───────────────────────────────┘   │
  └──────────────────────────────────────┬──────────────────────────────────────┘
                                         │
                                         ▼
  ┌─────────────────────────────────────────────────────────────────────────────┐
  │                       GOVERNANCE & REAL-TIME ALIGNMENT                      │
  │                                                                             │
  │   ┌───────────────────────────────────┐  ┌──────────────────────────────┐   │
  │   │ Continuous CI Drift Gate          │  │ OpenTelemetry & eBPF         │   │
  │   │ - Pull Request File Audit         │  │ Runtime Stitching            │   │
  │   │ - Untested Drift Enforcement      │  │ - Shadow Dependency Catch    │   │
  │   └───────────────────────────────────┘  └──────────────────────────────┘   │
  └─────────────────────────────────────────────────────────────────────────────┘
```

---

## 🚀 Quick Start

### 1. Run the TRACE Web Application
```bash
# Clone the repository
git clone https://github.com/sanvidvaidya/TRACE.git
cd TRACE

# Create and activate virtual environment
python -m venv .venv
source .venv/bin/activate  # On Windows: .venv\Scriptsctivate

# Install dependencies
pip install -r requirements.txt

# Run the interactive Streamlit application
streamlit run app.py
```
Open `http://localhost:8501` to explore the interactive canvas and Project Phoenix demo.

### 2. Verify Architecture Drift Locally
```bash
# Verify changes against the TRACE engine profile
python trace_drift.py --git-diff origin/main...HEAD --profile trace_engine

# Verify the Project Phoenix case study
python trace_drift.py --git-diff origin/main...HEAD --profile phoenix
```

---

## 🏢 Built-in Case Study: Project Phoenix

TRACE includes a complete enterprise case study modeling a B2B SaaS Renewal Intelligence System. It walks through:
- Customer churn risk trapped across Salesforce, Snowflake, and Zendesk.
- Conflicting team mandates (sales wanting automated outreach vs. customer success requiring human approval).
- Simulated outages showing the exact impact on renewal SLAs when third-party CRM APIs fail.

---

## 📄 License

Distributed under the MIT License. See [LICENSE](LICENSE) for details.
