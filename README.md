# BeSafe 2026

**A Chrome extension that makes Instagram safer in the moment.** BeSafe spots harmful text in posts, comments and DMs, warns the user, and suggests a kinder way to respond. An admin dashboard lets the team tune the safety rules and see what is being flagged.

> QueenB Hackathon · Team 8 · 4 weeks · Demo day: **23 December 2026**

---

## The idea

Harmful content on social media reaches users before anyone can step in. Platform moderation acts after the fact, and only on what gets reported. BeSafe acts at the moment it matters, on both sides of the conversation:

| | What BeSafe does |
| --- | --- |
| **Incoming** | Harmful posts, comments and messages get a warning badge and a short explanation. High-severity text is blurred until the user chooses to reveal it. |
| **Outgoing** | Before the user sends a DM, BeSafe flags risky wording and offers safer alternatives. |
| **Oversight** | Every flag becomes an anonymized report, so admins can spot trends and improve the rules. |

The user always stays in control: BeSafe warns and suggests, it never blocks or reports on its own.

## How it works

```mermaid
flowchart TB
    subgraph IG["1 · Instagram (instagram.com)"]
        direction LR
        P["Post descriptions"]
        C["Comments"]
        DH["DM history"]
        DI["DM input box<br/>(before sending)"]
    end

    subgraph EXT["2 · Frontend: Chrome extension"]
        R["DOM reader<br/>collects text only while BeSafe is on"]
        W["Warning UI<br/>badge + reason · blur for high severity<br/>safer alternatives for outgoing DMs"]
    end

    subgraph BE["3 · Backend"]
        API["Scan API<br/>POST /api/scan"]
        N["Normalize text<br/>lowercase · collapse repeated letters · 0 → o"]
        RX["Regex rule engine<br/>match rules → category + severity"]
        AI["AI check<br/>optional · stretch"]
        H{"Harmful?"}
        NONE["Nothing shown<br/>flagged: false"]
        RED["Redact personal details<br/>names · usernames · phones · emails"]
        DB[("Database<br/>rules · anonymized reports")]
        ADMAPI["Admin API<br/>/api/rules · /api/reports · /api/stats"]
    end

    subgraph ADM["4 · Frontend: Admin dashboard"]
        direction LR
        RU["Rules<br/>add · edit · test patterns"]
        RE["Reports<br/>newest first · filters"]
        ST["Stats<br/>over time · top rules · severity"]
    end

    P & C & DH & DI --> R
    R -->|"text + source"| API
    API --> N --> RX
    RX --> H
    RX -.->|"weak match only"| AI
    AI -.-> H
    H -->|"no"| NONE
    H -->|"yes:<br/>warning +<br/>alternatives"| W
    H -->|"yes"| RED
    RED --> DB
    DB -.->|"active rules"| RX
    DB -->|"reports & rules"| ADMAPI
    ADMAPI --> RE & ST
    RU -->|"rule changes"| ADMAPI
```

1. The extension reads text as it appears on Instagram and sends it to the backend.
2. The backend normalizes the text and checks it against **regex and keyword rules**. Each rule has a category, a severity, a reason and pre-written safer alternatives.
3. If the text is harmful, the extension shows a warning badge; the backend saves a **redacted** report (no usernames, no personal details).
4. Admins manage rules and review reports and stats in the dashboard.

An **optional AI layer** (stretch goal) can double-check "weak" regex matches that depend on context and rewrite outgoing messages. BeSafe works fully without it.

## Repository structure

> Baseline structure. It may change after Tech Design, but every change is agreed with the team.

```
besafe-2026/
├── extension/        # Chrome extension (Manifest V3): Instagram DOM reader
│   └── ui/           # Warning badge, popover, extension popup
├── backend/          # Scan API, regex rule engine, database
├── admin-ui/         # Admin dashboard: Rules, Reports, Stats
└── docs/             # Product spec, Tech Design, API contract, mock JSON, QA & compliance
```

## Git workflow

```mermaid
%%{init: {'theme': 'base', 'gitGraph': {'rotateCommitLabel': false, 'showCommitLabel': true, 'mainBranchName': 'main'}, 'themeVariables': {'fontFamily': 'arial', 'git0': '#1f6feb', 'git1': '#8957e5', 'git2': '#2da44e', 'git3': '#d4a72c', 'gitBranchLabel0': '#ffffff', 'gitBranchLabel1': '#ffffff', 'gitBranchLabel2': '#ffffff', 'gitBranchLabel3': '#ffffff', 'commitLabelColor': '#24292f', 'commitLabelBackground': '#f6f8fa', 'commitLabelFontSize': '12px', 'tagLabelColor': '#ffffff', 'tagLabelBackground': '#1f6feb', 'tagLabelBorder': '#1f6feb', 'tagLabelFontSize': '12px'}}}%%
gitGraph
    commit id: "start"
    branch development
    checkout development
    commit id: "skeleton"
    branch feature/M6-extension
    checkout development
    branch feature/M8-backend
    checkout feature/M6-extension
    commit id: "posts"
    commit id: "DMs"
    checkout feature/M8-backend
    commit id: "API"
    commit id: "rules"
    checkout development
    merge feature/M6-extension id: "PR #1"
    merge feature/M8-backend id: "PR #2"
    checkout main
    merge development id: "week 2" tag: "v0.1"
```

- **`main`**: stable code only. Updated at milestones and tagged (`v0.1`, `v0.2`, `v1.0`).
- **`development`**: the integration branch. All work merges here first.
- **Feature branches**: one per task, branched from `development`, named after the Notion task: `feature/M6-dom-reader`, `fix/badge-position`.
- **Pull requests** go into `development`, link to the Notion task, and need **one approving review** before merging.
- Never push directly to `main` or `development`.

### Definition of Done

A task is done when:

- [ ] The code is on its own branch and the PR links to its Notion task
- [ ] At least one teammate reviewed and approved it
- [ ] It runs locally following this README
- [ ] It matches the API contract in `docs/`
- [ ] No API keys, passwords or personal data in the code or logs
- [ ] The Notion status and the relevant docs are updated

## Getting started

> Setup instructions will be added with the project skeleton, after Tech Design.

```bash
git clone <repo-url>
cd besafe-2026
git checkout development
```

## Team

| Role | Member |
| --- | --- |
| Product Manager | Eden Edri |
| UI / UX | Maayan Shani |
| Lead Dev | Noa Agassi, Devory Fishman |
| Storytelling + Product | Chani |
| QA + Compliance | Shira Ashual |

## Links

- **Notion workspace (tasks & status):** [Hackathon Team Workspace — BeSafe 2026](https://app.notion.com/p/Hackathon-Team-Workspace-4-Weeks-BeSafe-2026-51955cde6d1282e98ac081edb95ab39a)
- **Product spec:** `docs/` (coming soon)
- **Figma:** _TBD_
